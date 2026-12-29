import { randomUUID } from 'node:crypto';
import {
  distance,
  type Infraction,
  type InfractionKind,
  type Leave,
  type QuotaState,
  type Settings,
  type Shift,
  type StaffFeedback,
  type TeamMember,
  type TeamPage,
  type feedbackInputSchema,
} from '@hardpvp/shared';
import type { z } from 'zod';
import type { InfractionDoc, LeaveDoc, PlayerDoc, ShiftDoc, Store } from '../db/store.ts';
import type { PlayerRef, Snapshot, SnapshotPlayer } from '../erlc/client.ts';
import type { StaffAccess } from './access.ts';
import type { Desk } from './desk.ts';
import { UserError } from './errors.ts';
import type { People } from './people.ts';

const MINUTE = 60_000;
const DAY = 86_400_000;
/** ER:LC rounds positions a little, and a parked car rolls. */
const STILL = 4;

export interface TeamDeps {
  now: () => number;
  store: Store;
  people: People;
  access: StaffAccess;
  settings: () => Settings;
  desk: Desk;
  inServer: (robloxId: string) => boolean;
  tell: (player: PlayerRef, text: string) => void;
  notify: (playerId: string, title: string) => void;
}

/** How long somebody worked in a Shift, without the breaks. */
export function workedMs({ startedAt, endedAt, breaks }: Pick<ShiftDoc, 'startedAt' | 'endedAt' | 'breaks'>, now: number): number {
  const end = endedAt ?? now;
  return Math.max(0, end - startedAt - breaks.reduce((sum, b) => sum + Math.max(0, (b.until ?? end) - b.from), 0));
}
/** The Wave that was `back` before the one of now. */
export function waveOf(now: number, { waveFrom, waveDays }: Pick<Settings, 'waveFrom' | 'waveDays'>, back = 0): { from: number; until: number } {
  const length = waveDays * DAY;
  const from = waveFrom + (Math.floor((now - waveFrom) / length) - back) * length;
  return { from, until: from + length };
}
const minutes = (ms: number): string => String(Math.round(ms / MINUTE));

/** The Staff Team: Shifts and quotas, who is away, Infractions, Staff Promotions and what Players think of them. */
export class Team {
  readonly #d: TeamDeps;
  /** Shifts that go on, by Player. */
  readonly #open = new Map<string, ShiftDoc>();
  /** When somebody on Shift was last in the Game Server. */
  readonly #seen = new Map<string, number>();
  /** Where somebody on Shift has been since when, and how often that was said. */
  readonly #still = new Map<string, { x: number; z: number; since: number; said: 0 | 1 | 2 }>();
  #leaves: LeaveDoc[] = [];

  constructor(deps: TeamDeps) {
    this.#d = deps;
  }

  async open(): Promise<void> {
    for (const doc of await this.#d.store.shifts.find({ endedAt: null }).toArray()) this.#open.set(doc.playerId, doc);
    await this.#loadLeaves();
  }
  async #loadLeaves(): Promise<void> {
    this.#leaves = await this.#d.store.leaves.find({ state: 'approved', until: { $gt: this.#d.now() } }).toArray();
  }

  #name(doc: PlayerDoc): { id: string; name: string } {
    return { id: doc._id, name: this.#d.people.card(doc).name };
  }

  // ------------------------------------------------------------ Staff Ranks

  /** Their place in the Staff Ranks, where 0 is the lowest. -1 without one. */
  rankOf(discordId: string): number {
    const roles = this.#d.access.rolesOf(discordId) ?? [];
    return this.#d.settings().staffRanks.findLastIndex((id) => roles.includes(id));
  }
  #rankName(index: number): string | null {
    const id = this.#d.settings().staffRanks[index];
    return id === undefined ? null : this.#d.access.roleName(id);
  }
  /** Owners decide about everybody. The others only about those below them, or two of them could raise each other. */
  #mustOutrank(actor: PlayerDoc, rank: number): void {
    if (this.#d.access.isOwner(actor.discord.id)) return;
    if (this.rankOf(actor.discord.id) <= rank) throw new UserError('staff_target', 'You can only do that to Staff Ranks below your own.', 403);
  }

  // ------------------------------------------------------------ Shifts

  #shown(doc: ShiftDoc): Shift {
    return {
      id: doc._id,
      startedAt: doc.startedAt,
      endedAt: doc.endedAt,
      workedMs: workedMs(doc, this.#d.now()),
      onBreak: doc.breaks.at(-1)?.until === null,
      afk: (this.#still.get(doc.playerId)?.said ?? 0) > 0,
    };
  }
  shiftOf(playerId: string): Shift | null {
    const doc = this.#open.get(playerId);
    return doc ? this.#shown(doc) : null;
  }

  async start(player: PlayerDoc): Promise<void> {
    const { now, settings, access, store, desk, inServer } = this.#d;
    if (access.of(player.discord.id).length === 0) throw new UserError('not_allowed', 'Only staff have Shifts.', 403);
    if (this.#open.has(player._id)) throw new UserError('on_shift', 'You are already on Shift.', 409);
    if (settings().shiftInGame && !(player.roblox && inServer(player.roblox.id))) {
      throw new UserError('not_in_server', 'Join the game server first. Your Shift counts from there.');
    }
    const doc: ShiftDoc = { _id: randomUUID(), playerId: player._id, startedAt: now(), endedAt: null, breaks: [] };
    // Taken before the database answers, so that two quick presses do not start two.
    this.#open.set(player._id, doc);
    this.#seen.set(player._id, now());
    try {
      await store.shifts.insertOne(doc);
    } catch (error) {
      this.#open.delete(player._id);
      throw error;
    }
    desk.post('shift', 'shiftStart', { who: this.#name(player).name });
  }
  #must(playerId: string): ShiftDoc {
    const doc = this.#open.get(playerId);
    if (!doc) throw new UserError('no_shift', 'There is no Shift going on.', 404);
    return doc;
  }
  /** Starts a break or comes back from one. Returns whether they are on a break now. */
  async pause(player: PlayerDoc): Promise<boolean> {
    const doc = this.#must(player._id);
    const last = doc.breaks.at(-1);
    const back = last?.until === null;
    if (back) last.until = this.#d.now();
    else doc.breaks.push({ from: this.#d.now(), until: null });
    this.#still.delete(player._id);
    await this.#d.store.shifts.updateOne({ _id: doc._id }, { $set: { breaks: doc.breaks } });
    this.#d.desk.post('shift', back ? 'shiftBack' : 'shiftBreak', { who: this.#name(player).name });
    return !back;
  }
  async end(player: PlayerDoc, at: number = this.#d.now()): Promise<Shift> {
    const doc = this.#must(player._id);
    this.#open.delete(player._id);
    this.#still.delete(player._id);
    this.#seen.delete(player._id);
    doc.endedAt = Math.max(at, doc.startedAt);
    for (const b of doc.breaks) if (b.until === null || b.until > doc.endedAt) b.until = Math.max(b.from, doc.endedAt);
    await this.#d.store.shifts.updateOne({ _id: doc._id }, { $set: { endedAt: doc.endedAt, breaks: doc.breaks } });
    const shift = this.#shown(doc);
    this.#d.desk.post('shift', 'shiftEnd', { who: this.#name(player).name, minutes: minutes(shift.workedMs) });
    return shift;
  }

  /** Looks for staff on Shift who do not move or who left. Nobody is punished for either. */
  async onSnapshot({ players }: Snapshot): Promise<void> {
    if (this.#open.size === 0) return;
    const { people, settings, now } = this.#d;
    const here = new Map(players.map((p) => [p.id, p]));
    for (const doc of [...this.#open.values()]) {
      const player = await people.must(doc.playerId);
      const row = player.roblox && here.get(player.roblox.id);
      if (row) {
        this.#seen.set(doc.playerId, now());
        if (doc.breaks.at(-1)?.until !== null) this.#watchStill(doc.playerId, row);
        continue;
      }
      this.#still.delete(doc.playerId);
      const seen = this.#seen.get(doc.playerId);
      if (seen === undefined) this.#seen.set(doc.playerId, now());
      else if (settings().shiftInGame && now() - seen >= settings().shiftAwayMinutes * MINUTE && this.#open.has(doc.playerId)) {
        await this.end(player, seen);
        this.#d.notify(doc.playerId, 'Your Shift ended because you left the game server.');
      }
    }
  }
  #watchStill(playerId: string, row: SnapshotPlayer): void {
    const { now, settings, desk, tell } = this.#d;
    if (!row.location) return;
    const { x, z } = row.location;
    const last = this.#still.get(playerId);
    if (!last || distance(last, { x, z }) > STILL) {
      if (last && last.said > 0) desk.post('afk', 'afkBack', { who: row.name });
      this.#still.set(playerId, { x, z, since: now(), said: 0 });
      return;
    }
    const still = now() - last.since;
    const { afkMinutes, afkAgainMinutes } = settings();
    if (last.said === 0 && still >= afkMinutes * MINUTE) {
      last.said = 1;
      tell(row, 'You are on Shift and have not moved for a while. Move, or take a break with ;break.');
      desk.post('afk', 'afk', { who: row.name, minutes: minutes(still) });
    } else if (last.said === 1 && still >= (afkMinutes + afkAgainMinutes) * MINUTE) {
      last.said = 2;
      desk.post('afk', 'afkStill', { who: row.name, minutes: minutes(still) });
    }
  }

  // ------------------------------------------------------------ being away

  onLeave(playerId: string): LeaveDoc | null {
    const now = this.#d.now();
    return this.#leaves.find((l) => l.player.id === playerId && l.from <= now && l.until > now) ?? null;
  }
  async askLeave(player: PlayerDoc, from: number, until: number, reason: string): Promise<void> {
    const { store, now, settings, desk, access } = this.#d;
    if (access.of(player.discord.id).length === 0) throw new UserError('not_allowed', 'Only staff can ask for a Leave.', 403);
    const start = Math.max(from, now());
    if (until <= start) throw new UserError('bad_dates', 'The Leave has to end after it starts.');
    if (until - start > settings().leaveDays * DAY) throw new UserError('long_leave', `A Leave can be ${settings().leaveDays} days at most.`);
    const other = await store.leaves.findOne({ 'player.id': player._id, state: { $in: ['pending', 'approved'] }, until: { $gt: now() } });
    if (other) throw new UserError('has_leave', 'You already have a Leave. End that one first.', 409);
    await store.leaves.insertOne({ _id: randomUUID(), player: this.#name(player), from: start, until, reason, state: 'pending', by: null });
    desk.post('leave', 'leaveAsk', { who: this.#name(player).name, reason, from: String(start), until: String(until) });
  }
  async decideLeave(id: string, by: PlayerDoc, accepted: boolean): Promise<string> {
    const waiting = await this.#d.store.leaves.findOne({ _id: id });
    if (waiting?.player.id === by._id && !this.#d.access.isOwner(by.discord.id)) throw new UserError('own_leave', 'Somebody else has to decide about your own Leave.', 403);
    const doc = await this.#d.store.leaves.findOneAndUpdate(
      { _id: id, state: 'pending' },
      { $set: { state: accepted ? 'approved' : 'denied', by: this.#name(by).name } },
    );
    if (!doc) throw new UserError('gone', 'Somebody already decided about that Leave.', 409);
    await this.#loadLeaves();
    this.#d.notify(doc.player.id, accepted ? 'Your Leave was approved.' : 'Your Leave was not approved.');
    this.#d.desk.post('leave', accepted ? 'leaveApproved' : 'leaveDenied', { who: doc.player.name, by: this.#name(by).name });
    return doc.player.name;
  }
  /** Their own, or somebody else's with the right to decide. */
  async endLeave(id: string, by: PlayerDoc): Promise<string> {
    const { store, now, people, desk } = this.#d;
    const doc = await store.leaves.findOne({ _id: id, state: { $in: ['pending', 'approved'] } });
    if (!doc) throw new UserError('gone', 'That Leave is over.', 404);
    if (doc.player.id !== by._id && !people.can(by, 'decideLeave')) throw new UserError('not_allowed', 'Your Staff Access does not allow that.', 403);
    await store.leaves.updateOne({ _id: id }, { $set: { state: 'ended', until: Math.min(doc.until, Math.max(now(), doc.from)) } });
    await this.#loadLeaves();
    desk.post('leave', 'leaveEnded', { who: doc.player.name });
    return doc.player.name;
  }

  // ------------------------------------------------------------ Infractions and Staff Promotions

  #counts({ voided, until }: InfractionDoc): boolean {
    return !voided && (until === null || until > this.#d.now());
  }
  async infract(playerId: string, by: PlayerDoc, kind: InfractionKind, reason: string, evidence: string[]): Promise<string> {
    const { people, store, now, settings, desk, notify } = this.#d;
    const player = await people.must(playerId);
    if (player._id === by._id) throw new UserError('staff_self', 'You cannot do that to yourself.', 403);
    const rank = this.rankOf(player.discord.id);
    const isStaff = this.#d.access.of(player.discord.id).length > 0;
    if (rank < 0 && !isStaff) throw new UserError('not_staff', 'They are not on the Staff Team.');
    if (this.#d.access.isOwner(player.discord.id)) throw new UserError('staff_target', 'Nobody can do that to an owner.', 403);
    this.#mustOutrank(by, rank);
    if (kind === 'demotion' && rank < 0) throw new UserError('no_rank', 'They have no Staff Rank to lose.');
    const about = this.#name(player);
    await store.infractions.insertOne({
      _id: randomUUID(), player: about, kind, at: now(), by: this.#name(by).name, reason, evidence, voided: null,
      until: kind === 'termination' ? null : now() + settings().infractionDays * DAY,
    });
    if (kind === 'demotion' || kind === 'termination') {
      const { staffRanks } = settings();
      const held = (this.#d.access.rolesOf(player.discord.id) ?? []).filter((id) => staffRanks.includes(id));
      const next = kind === 'demotion' && rank > 0 ? staffRanks[rank - 1]! : null;
      desk.move(player.discord.id, next, held.filter((id) => id !== next));
      if (kind === 'termination' && this.#open.has(player._id)) await this.end(player);
    }
    desk.post('infraction', 'infraction', { who: about.name, by: this.#name(by).name, kind, reason, evidence: evidence.join('\n') });
    notify(player._id, `You got a staff ${kind}: ${reason}`);
    return about.name;
  }
  /** A Staff Rank that was lost with it does not come back by itself. */
  async voidInfraction(id: string, by: PlayerDoc): Promise<string> {
    const doc = await this.#d.store.infractions.findOne({ _id: id, voided: null });
    if (!doc) throw new UserError('gone', 'That was already taken back.', 409);
    const player = await this.#d.people.must(doc.player.id);
    if (player._id === by._id) throw new UserError('staff_self', 'You cannot do that to yourself.', 403);
    this.#mustOutrank(by, this.rankOf(player.discord.id));
    await this.#d.store.infractions.updateOne({ _id: id }, { $set: { voided: { at: this.#d.now(), by: this.#name(by).name } } });
    this.#d.desk.post('infraction', 'infractionVoid', { who: doc.player.name, by: this.#name(by).name, kind: doc.kind });
    return doc.player.name;
  }

  async promote(playerId: string, by: PlayerDoc, to: string, reason: string): Promise<string> {
    const { people, store, settings, now, desk, access, notify } = this.#d;
    const { staffRanks, promotionDays } = settings();
    const player = await people.must(playerId);
    const [rank, next] = [this.rankOf(player.discord.id), staffRanks.indexOf(to)];
    if (next < 0) throw new UserError('no_rank', 'That is not one of the Staff Ranks.', 404);
    // Without the bot nobody knows their Staff Rank, and everybody would look like a new member.
    if (!access.connected) throw new UserError('no_bot', 'RockHard Bot does not answer, so Staff Ranks cannot be changed right now.', 503);
    if (player._id === by._id) throw new UserError('staff_self', 'You cannot do that to yourself.', 403);
    if (next <= rank) throw new UserError('low_rank', 'They already have that Staff Rank or a higher one.');
    this.#mustOutrank(by, next);
    if (!access.isOwner(by.discord.id)) {
      const last = await store.staffPromotions.find({ 'player.id': playerId }).sort({ at: -1 }).limit(1).next();
      if (last && now() - last.at < promotionDays * DAY) throw new UserError('too_soon', 'Their last Staff Promotion was too recent.');
      const bad = await store.infractions.find({ 'player.id': playerId, voided: null, kind: { $nin: ['notice'] } }).toArray();
      if (bad.some((doc) => this.#counts(doc))) throw new UserError('has_infraction', 'They have an Infraction that still counts.');
    }
    const about = this.#name(player);
    const [from, name] = [this.#rankName(rank), this.#rankName(next)!];
    await store.staffPromotions.insertOne({ _id: randomUUID(), player: about, at: now(), by: this.#name(by).name, from, to: name, reason });
    desk.move(player.discord.id, to, (access.rolesOf(player.discord.id) ?? []).filter((id) => id !== to && staffRanks.includes(id)));
    desk.post('promotion', 'promotion', { who: about.name, by: this.#name(by).name, from: from ?? '', to: name, reason });
    notify(playerId, `You were promoted to ${name}.`);
    return `${about.name}: ${name}`;
  }
  async recommend(playerId: string, by: PlayerDoc, reason: string): Promise<string> {
    const about = this.#name(await this.#d.people.must(playerId));
    if (about.id === by._id) throw new UserError('staff_self', 'You cannot do that to yourself.', 403);
    if (!this.#d.settings().posts.promotion) throw new UserError('no_channel', 'No channel is set for Staff Promotions, so nobody would read it.');
    this.#d.desk.post('promotion', 'recommend', { who: about.name, by: this.#name(by).name, reason });
    return about.name;
  }

  // ------------------------------------------------------------ Staff Feedback

  async rate(from: PlayerDoc, { playerId, stars, text }: z.output<typeof feedbackInputSchema>): Promise<void> {
    const { people, store, now, access, desk } = this.#d;
    const about = await people.must(playerId);
    if (about._id === from._id) throw new UserError('staff_self', 'You cannot do that to yourself.', 403);
    if (access.of(about.discord.id).length === 0) throw new UserError('not_staff', 'They are not on the Staff Team.');
    // The day is in the id, so two quick presses are still one.
    const _id = `${from._id}:${about._id}:${Math.floor(now() / DAY)}`;
    const result = await store.staffFeedback.updateOne(
      { _id },
      { $setOnInsert: { about: this.#name(about), from: this.#name(from), at: now(), stars, text } },
      { upsert: true },
    );
    if (result.upsertedCount === 0) throw new UserError('rated', 'You already rated them today.', 409);
    desk.post('feedback', 'feedback', { who: this.#name(about).name, by: this.#name(from).name, stars: String(stars), text });
  }
  async deleteFeedback(id: string, by: PlayerDoc): Promise<string> {
    const doc = await this.#d.store.staffFeedback.findOne({ _id: id });
    if (!doc) throw new UserError('gone', 'That is not there any more.', 404);
    if (doc.about.id === by._id && !this.#d.access.isOwner(by.discord.id)) throw new UserError('staff_self', 'You cannot do that to yourself.', 403);
    await this.#d.store.staffFeedback.deleteOne({ _id: id });
    return doc.about.name;
  }

  // ------------------------------------------------------------ the page, and who has which role

  /** Writes down who joined and who left the Staff Team. Only when RockHard Bot speaks, or everybody would seem gone. */
  async keepRoster(): Promise<void> {
    const { access, store, now } = this.#d;
    if (!access.connected) return;
    const docs = await store.players.find({ 'discord.id': { $in: access.everyone } }).toArray();
    const known = new Map((await store.staffMembers.find({ leftAt: null }).toArray()).map((m) => [m._id, m]));
    for (const doc of docs) {
      const { id, name } = this.#name(doc);
      const old = known.get(id);
      known.delete(id);
      if (old?.name === name) continue;
      await store.staffMembers.updateOne({ _id: id }, { $set: { name, leftAt: null, ...(old ? {} : { since: now() }) } }, { upsert: true });
    }
    if (known.size > 0) await store.staffMembers.updateMany({ _id: { $in: [...known.keys()] } }, { $set: { leftAt: now() } });
    for (const id of known.keys()) if (this.#open.has(id)) await this.end(await this.#d.people.must(id));
  }

  /** `manage` also shows who wrote the Feedback. Without it somebody sees only their own Infractions. */
  async page(viewer: PlayerDoc, back: number): Promise<TeamPage> {
    const { store, access, people, now, settings } = this.#d;
    const set = settings();
    const wave = waveOf(now(), set, back);
    const everything = people.can(viewer, 'infract');
    const [docs, shifts, leaves, infractions, promotions, feedback, stars, members] = await Promise.all([
      store.players.find({ 'discord.id': { $in: access.everyone }, roblox: { $ne: null } }).toArray(),
      store.shifts.find({ startedAt: { $gte: wave.from, $lt: wave.until } }).toArray(),
      store.leaves.find({ until: { $gt: wave.from } }).sort({ from: -1 }).limit(100).toArray(),
      store.infractions.find(everything ? {} : { 'player.id': viewer._id }).sort({ at: -1 }).limit(100).toArray(),
      store.staffPromotions.find().sort({ at: -1 }).limit(50).toArray(),
      store.staffFeedback.find().sort({ at: -1 }).limit(50).toArray(),
      store.staffFeedback.aggregate<{ _id: string; stars: number; ratings: number }>([{ $group: { _id: '$about.id', stars: { $avg: '$stars' }, ratings: { $sum: 1 } } }]).toArray(),
      store.staffMembers.find().sort({ leftAt: -1 }).limit(300).toArray(),
    ]);
    const live = await store.infractions.find({ voided: null }).toArray();
    const rows = docs.map((doc): TeamMember => {
      const card = people.card(doc);
      const roles = access.rolesOf(doc.discord.id) ?? [];
      const mine = shifts.filter((s) => s.playerId === doc._id && (s.endedAt === null || workedMs(s, now()) >= set.shiftMinutes * MINUTE));
      const worked = mine.reduce((sum, s) => sum + workedMs(s, now()), 0);
      const own = roles.flatMap((id) => (Object.hasOwn(set.quotas, id) ? [set.quotas[id]!] : []));
      const quotaMinutes = own.length > 0 ? Math.max(...own) : set.quotaMinutes;
      const away = leaves.some((l) => l.player.id === doc._id && l.state !== 'pending' && l.state !== 'denied' && l.from < wave.until && l.until > wave.from);
      const quota: QuotaState = quotaMinutes === 0 ? 'free' : worked >= quotaMinutes * MINUTE ? 'met' : away ? 'leave' : worked > 0 ? 'progress' : 'none';
      const rating = stars.find((s) => s._id === doc._id);
      const rankIndex = this.rankOf(doc.discord.id);
      return {
        player: card,
        rank: this.#rankName(rankIndex),
        rankIndex,
        since: members.find((m) => m._id === doc._id)?.since ?? now(),
        shift: this.shiftOf(doc._id),
        onLeaveUntil: this.onLeave(doc._id)?.until ?? null,
        workedMs: worked,
        shifts: mine.length,
        quotaMinutes,
        quota,
        infractions: everything || doc._id === viewer._id ? live.filter((i) => i.player.id === doc._id && this.#counts(i)).length : 0,
        stars: rating ? Math.round(rating.stars * 10) / 10 : null,
        ratings: rating?.ratings ?? 0,
      };
    });
    const mayDelete = people.can(viewer, 'deleteFeedback');
    return {
      wave: { ...wave, back },
      me: { id: viewer._id, shift: this.shiftOf(viewer._id) },
      members: rows.sort((a, b) => b.workedMs - a.workedMs || b.rankIndex - a.rankIndex || a.player.name.localeCompare(b.player.name)),
      leaves: leaves.map(({ _id, ...l }): Leave => ({ id: _id, ...l, state: l.state === 'approved' && l.until <= now() ? 'ended' : l.state })),
      infractions: infractions.map(({ _id, ...i }): Infraction => ({ id: _id, ...i, counts: this.#counts({ _id, ...i }) })),
      promotions: promotions.map(({ _id, ...p }) => ({ id: _id, ...p })),
      feedback: feedback.map(({ _id, from, ...f }): StaffFeedback => ({ id: mayDelete ? _id : String(f.at), ...f, from: mayDelete ? from : null })),
      ranks: set.staffRanks.map((id) => ({ id, name: access.roleName(id) })),
      former: members.flatMap(({ _id, name, since, leftAt }) => (leftAt === null ? [] : [{ player: { id: _id, name }, since, leftAt }])),
    };
  }

  /** The Discord accounts that should have the roles an owner picked for it. */
  async given(playersHere: readonly string[]): Promise<Record<string, string[]>> {
    const { givenRoles } = this.#d.settings();
    const shifts = [...this.#open.values()];
    const docs = await this.#d.people.many([...shifts.map((s) => s.playerId), ...this.#leaves.map((l) => l.player.id)]);
    const accounts = (ids: readonly string[]) => ids.flatMap((id) => docs.get(id)?.discord.id ?? []);
    const lists = {
      inServer: playersHere,
      onShift: accounts(shifts.filter((s) => s.breaks.at(-1)?.until !== null).map((s) => s.playerId)),
      onBreak: accounts(shifts.filter((s) => s.breaks.at(-1)?.until === null).map((s) => s.playerId)),
      onLeave: accounts(this.#leaves.filter((l) => this.onLeave(l.player.id)).map((l) => l.player.id)),
    };
    const roles: Record<string, string[]> = {};
    // Two of them can be the same role.
    for (const [key, role] of Object.entries(givenRoles)) roles[role] = [...new Set([...(roles[role] ?? []), ...lists[key as keyof typeof lists]])];
    return roles;
  }
}

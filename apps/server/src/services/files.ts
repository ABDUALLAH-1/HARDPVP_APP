import { randomUUID } from 'node:crypto';
import { rules } from '@hardpvp/shared';
import type {
  Appeal,
  BanRecord,
  LogKind,
  OwnRecord,
  PlayerFile,
  PresenceState,
  Report,
  ReportMatch,
  ServerLogRow,
  Settings,
  StaffActivityRow,
  StaffName,
  Warning,
  reportInputSchema,
} from '@hardpvp/shared';
import type { Filter } from 'mongodb';
import type { z } from 'zod';
import type { MatchDoc, PlayerDoc, ServerLogDoc, Store, WarningDoc } from '../db/store.ts';
import { UserError } from './errors.ts';
import type { People } from './people.ts';

const DAY = 86_400_000;

export interface FilesDeps {
  now: () => number;
  store: Store;
  people: People;
  settings: () => Settings;
  presence: (playerId: string) => PresenceState;
  /** Something is waiting for staff. */
  onWaiting: (text: string, matchId: string | null) => void;
}

const withId = <T extends { _id: string }>({ _id, ...rest }: T): Omit<T, '_id'> & { id: string } => ({ id: _id, ...rest });

const VIDEO_SITES = ['youtube.com', 'youtu.be', 'medal.tv', 'streamable.com', 'discord.com', 'discordapp.com', 'discordapp.net'];
/** The link when it leads to a site with recordings that staff can open safely, and otherwise null. */
export function videoLink(text: string): string | null {
  if (!URL.canParse(text)) return null;
  const { protocol, hostname, username, port, href } = new URL(text);
  const known = VIDEO_SITES.some((site) => hostname === site || hostname.endsWith(`.${site}`));
  return protocol === 'https:' && !username && !port && known ? href : null;
}

/** The file staff keep on every Player: Warnings, notes, Game Bans, Reports, Appeals and what they did in the Game Server. */
export class Files {
  readonly #d: FilesDeps;
  waiting = { reports: 0, appeals: 0 };

  constructor(deps: FilesDeps) {
    this.#d = deps;
  }

  async open(): Promise<void> {
    await this.#count();
  }
  async #count(): Promise<void> {
    const { reports, appeals } = this.#d.store;
    const [r, a] = await Promise.all([reports.countDocuments({ closed: null }), appeals.countDocuments({ closed: null })]);
    this.waiting = { reports: r, appeals: a };
  }

  name(doc: PlayerDoc): StaffName {
    return { id: doc._id, name: this.#d.people.card(doc).name };
  }

  // ------------------------------------------------------------ Warnings, notes and Game Bans

  #counts(doc: WarningDoc): boolean {
    return this.#stateOf(doc) === 'counts';
  }
  #stateOf(doc: WarningDoc): Warning['state'] {
    if (doc.removed) return 'removed';
    if (doc.paid) return 'paid';
    return this.#d.now() - doc.at > this.#d.settings().warningDays * DAY ? 'expired' : 'counts';
  }
  async #warnings(playerId: string): Promise<{ list: Warning[]; points: number }> {
    const docs = await this.#d.store.warnings.find({ playerId }).sort({ at: -1 }).limit(100).toArray();
    const points = docs.filter((d) => this.#counts(d)).reduce((sum, d) => sum + d.points, 0);
    const list = docs.map((doc) => ({
      id: doc._id, at: doc.at, by: doc.by, reason: doc.reason, points: doc.points, state: this.#stateOf(doc),
      ...(doc.evidence?.length ? { evidence: doc.evidence } : {}), ...(doc.removedWhy ? { removedWhy: doc.removedWhy } : {}),
    }));
    return { list, points };
  }

  /** Returns the points that count now. When they reach the limit, the Warnings are used up and `banHours` is set. */
  async warn(playerId: string, by: PlayerDoc, reason: string, points: number, evidence: string[] = []): Promise<{ points: number; banHours: number | null }> {
    const { store, now, settings } = this.#d;
    await store.warnings.insertOne({
      _id: randomUUID(), playerId, at: now(), by: this.name(by), reason, points, evidence, removed: false, paid: false,
    });
    const { list, points: total } = await this.#warnings(playerId);
    const { warningLimit, warningBanHours } = settings();
    if (total < warningLimit) return { points: total, banHours: null };
    const used = list.filter((w) => w.state === 'counts').map((w) => w.id);
    await store.warnings.updateMany({ _id: { $in: used } }, { $set: { paid: true } });
    return { points: total, banHours: warningBanHours };
  }
  async removeWarning(id: string, why: string): Promise<{ playerId: string; reason: string }> {
    const doc = await this.#d.store.warnings.findOneAndUpdate({ _id: id, removed: false }, { $set: { removed: true, ...(why ? { removedWhy: why } : {}) } });
    if (!doc) throw new UserError('gone', 'That warning is not there any more.', 404);
    return doc;
  }

  async note(playerId: string, by: PlayerDoc, text: string): Promise<void> {
    await this.#d.store.notes.insertOne({ _id: randomUUID(), playerId, at: this.#d.now(), by: this.name(by), text });
  }
  async deleteNote(id: string, mayDelete: (writtenBy: string) => boolean): Promise<string> {
    const doc = await this.#d.store.notes.findOne({ _id: id });
    if (!doc) throw new UserError('gone', 'That note is not there any more.', 404);
    if (!mayDelete(doc.by.id)) throw new UserError('not_allowed', 'You can only delete notes you wrote yourself.', 403);
    await this.#d.store.notes.deleteOne({ _id: id });
    return doc.playerId;
  }

  /** Written next to the ban on the Player, which only knows the current one. */
  async banned(playerId: string, ban: NonNullable<PlayerDoc['ban']>, byId: string | null, evidence: string[]): Promise<void> {
    await this.unbanned(playerId, ban.by);
    await this.#d.store.bans.insertOne({ _id: randomUUID(), playerId, ...ban, evidence, ...(byId ? { byId } : {}), lifted: null });
  }
  async unbanned(playerId: string, by: string, reason = ''): Promise<void> {
    const now = this.#d.now();
    await this.#d.store.bans.updateMany(
      { playerId, lifted: null, $or: [{ until: null }, { until: { $gt: now } }] },
      { $set: { lifted: { at: now, by, ...(reason ? { reason } : {}) } } },
    );
  }

  // ------------------------------------------------------------ Reports

  async report(from: PlayerDoc, input: z.output<typeof reportInputSchema>, source: 'app' | 'game'): Promise<void> {
    const { store, people, now } = this.#d;
    if (input.playerId === from._id) throw new UserError('report_self', 'You cannot report yourself.');
    const about = await people.must(input.playerId);
    const mine = { 'from.id': from._id };
    const [today, open] = await Promise.all([
      store.reports.countDocuments({ ...mine, at: { $gt: now() - DAY } }),
      store.reports.findOne({ ...mine, 'about.id': about._id, closed: null, 'match.id': input.matchId ?? { $exists: false } }),
    ]);
    if (open) throw new UserError('report_open', 'You already reported them. Staff will look at it.', 409);
    if (today >= rules.reportsPerDay) throw new UserError('slow_down', 'You have sent many reports today. Try again tomorrow.', 429);
    const video = input.video && videoLink(input.video);
    if (input.video && !video) throw new UserError('bad_video', 'That video link does not work here. Use YouTube, Medal, Streamable or Discord.');
    const banner = input.kind === 'banner' ? people.banner(about) : null;
    if (input.kind === 'banner' && !(banner && 'url' in banner)) throw new UserError('no_banner', 'They do not show a picture of their own.');
    let match: ReportMatch | null = null;
    if (input.matchId) {
      const doc = await store.matches.findOne({ _id: input.matchId, 'players.id': { $all: [from._id, about._id] } });
      if (!doc) throw new UserError('no_match', 'You were not in that match together.', 404);
      match = matchOf(doc);
    }
    await this.#open({
      source, kind: input.kind, text: input.text, from: this.name(from), about: [this.name(about)], match, video,
      ...(banner && 'url' in banner ? { banner: banner.url } : {}),
    });
  }

  /** HARDPVP noticed something by itself. The same thing is only reported once, even after staff closed it. */
  /** Staff have or had this Report before them, so whatever they decided about it stands. */
  async known(key: string): Promise<boolean> {
    return (await this.#d.store.reports.countDocuments({ _id: key }, { limit: 1 })) > 0;
  }
  async suspect(key: string, kind: Report['kind'], text: string, about: StaffName[], matchId: string | null): Promise<void> {
    const doc = matchId ? await this.#d.store.matches.findOne({ _id: matchId }) : null;
    await this.#open({ source: 'watch', kind, text, from: null, about, match: doc && matchOf(doc) }, key);
  }

  async #open(report: Omit<Report, 'id' | 'at' | 'closed'>, key: string = randomUUID()): Promise<void> {
    const result = await this.#d.store.reports.updateOne(
      { _id: key },
      { $setOnInsert: { ...report, at: this.#d.now(), closed: null } },
      { upsert: true },
    );
    if (result.upsertedCount === 0) return;
    this.waiting.reports += 1;
    const names = report.about.map((a) => a.name).join(' and ');
    this.#d.onWaiting(report.from ? `${report.from.name} reported ${names}` : `${names}: ${report.text}`, report.match?.id ?? null);
  }

  async closeReport(id: string, by: PlayerDoc, outcome: 'acted' | 'nothing', answer: string): Promise<Report> {
    const doc = await this.#d.store.reports.findOneAndUpdate(
      { _id: id, closed: null },
      { $set: { closed: { at: this.#d.now(), by: this.name(by), outcome, answer } } },
      { returnDocument: 'after' },
    );
    if (!doc) throw new UserError('gone', 'Someone already closed that report.', 409);
    await this.#count();
    return withId(doc);
  }
  async reports(open: boolean): Promise<Report[]> {
    const filter = open ? { closed: null } : { closed: { $ne: null } };
    return (await this.#d.store.reports.find(filter).sort({ at: -1 }).limit(100).toArray()).map(withId);
  }

  // ------------------------------------------------------------ Appeals

  async appeal(player: PlayerDoc, text: string): Promise<void> {
    const { store, people, now } = this.#d;
    if (!people.isBanned(player)) throw new UserError('not_banned', 'You are not banned.');
    const { reason, until, at } = player.ban!;
    // One per ban. A second try after a no would only move the argument, not change it.
    const result = await store.appeals.updateOne(
      { _id: `${player._id}:${at}` },
      { $setOnInsert: { at: now(), player: this.name(player), text, ban: { reason, until, at }, closed: null } },
      { upsert: true },
    );
    if (result.upsertedCount === 0) throw new UserError('appeal_sent', 'You already sent an appeal for this ban.', 409);
    this.waiting.appeals += 1;
    this.#d.onWaiting(`${people.card(player).name} asks to be unbanned`, null);
  }
  async closeAppeal(id: string, by: PlayerDoc, accepted: boolean, answer: string): Promise<Appeal> {
    const doc = await this.#d.store.appeals.findOneAndUpdate(
      { _id: id, closed: null },
      { $set: { closed: { at: this.#d.now(), by: this.name(by).name, accepted, answer } } },
      { returnDocument: 'after' },
    );
    if (!doc) throw new UserError('gone', 'Someone already answered that appeal.', 409);
    await this.#count();
    return withId(doc);
  }
  async appeals(open: boolean): Promise<Appeal[]> {
    const filter = open ? { closed: null } : { closed: { $ne: null } };
    return (await this.#d.store.appeals.find(filter).sort({ at: -1 }).limit(100).toArray()).map(withId);
  }

  // ------------------------------------------------------------ reading

  async own(player: PlayerDoc): Promise<OwnRecord> {
    const { store, people, settings } = this.#d;
    const { list, points } = await this.#warnings(player._id);
    const appeal = people.isBanned(player) ? await store.appeals.findOne({ _id: `${player._id}:${player.ban!.at}` }) : null;
    return {
      warnings: list.filter((w) => w.state !== 'removed').map(({ by: _, ...rest }) => rest),
      points,
      limit: settings().warningLimit,
      appeal: appeal && withId(appeal),
    };
  }

  async read(doc: PlayerDoc, viewer: PlayerDoc): Promise<Omit<PlayerFile, 'stars' | 'cosmetics' | 'punishments'>> {
    const { store, people, now, settings } = this.#d;
    const { _id } = doc;
    const [profile, warnings, notes, bans, reports, appeals, matches, log] = await Promise.all([
      people.profile(doc, viewer, this.#d.presence(_id)),
      this.#warnings(_id),
      store.notes.find({ playerId: _id }).sort({ at: -1 }).limit(100).toArray(),
      store.bans.find({ playerId: _id }).sort({ at: -1 }).limit(50).toArray(),
      store.reports.find({ $or: [{ 'about.id': _id }, { 'from.id': _id }] }).sort({ at: -1 }).limit(50).toArray(),
      store.appeals.find({ 'player.id': _id }).sort({ at: -1 }).limit(20).toArray(),
      people.history(_id, null),
      doc.roblox && people.can(viewer, 'log') ? this.log({ robloxId: doc.roblox.id }) : [],
    ]);
    return {
      profile,
      robloxId: doc.roblox?.id ?? null,
      lastSeenAt: doc.lastSeenAt,
      ban: people.isBanned(doc) ? doc.ban : null,
      cooldownUntil: doc.penalty.until > now() ? doc.penalty.until : null,
      points: warnings.points,
      limit: settings().warningLimit,
      warnings: warnings.list,
      notes: notes.map(({ playerId: _p, ...n }) => withId(n)),
      bans: bans.map(({ playerId: _p, ...b }): BanRecord => withId(b)),
      reports: reports.map(withId),
      appeals: appeals.map(withId),
      matches,
      skill: { solo: doc.ladders.solo.skill ?? null, team: doc.ladders.team.skill ?? null },
      log,
    };
  }

  /** ER:LC's own logs, newest first. */
  async log(filter: { kind?: LogKind | undefined; robloxId?: string | undefined; before?: number | undefined }): Promise<ServerLogRow[]> {
    const { store } = this.#d;
    const query: Filter<ServerLogDoc> = {
      ...(filter.kind ? { kind: filter.kind } : {}),
      ...(filter.robloxId ? { robloxId: filter.robloxId } : {}),
      ...(filter.before ? { at: { $lt: new Date(filter.before) } } : {}),
    };
    const rows = await store.serverLog.find(query).sort({ at: -1 }).limit(100).toArray();
    const known = await store.players
      .find({ 'roblox.id': { $in: [...new Set(rows.map((r) => r.robloxId))] } })
      .project<{ _id: string; number: number; roblox: { id: string } }>({ number: 1, 'roblox.id': 1 })
      .toArray();
    const byRoblox = new Map(known.map((p) => [p.roblox.id, p]));
    return rows.map((r) => {
      const player = byRoblox.get(r.robloxId);
      return {
        id: r._id, at: r.at.getTime(), kind: r.kind, text: r.text,
        player: { robloxId: r.robloxId, name: r.name, playerId: player?._id ?? null, number: player?.number ?? null },
      };
    });
  }

  /** What each member of staff did in the last 30 days. */
  /** `staff` are Discord accounts, highest first. */
  async activity(staff: readonly string[]): Promise<StaffActivityRow[]> {
    const { store, people, now } = this.#d;
    const since = now() - 30 * DAY;
    const docs = await store.players
      .find({ 'discord.id': { $in: [...staff] }, roblox: { $ne: null } })
      .toArray();
    type Count = { _id: string; n: number };
    const tally = (rows: Count[]) => new Map(rows.map((r) => [r._id, r.n]));
    const [actions, reports, warnings, commands] = await Promise.all([
      store.audit.aggregate<Count>([{ $match: { at: { $gt: new Date(since) } } }, { $group: { _id: '$actorId', n: { $sum: 1 } } }]).toArray(),
      store.reports.aggregate<Count>([{ $match: { 'closed.at': { $gt: since } } }, { $group: { _id: '$closed.by.id', n: { $sum: 1 } } }]).toArray(),
      store.warnings.aggregate<Count>([{ $match: { at: { $gt: since } } }, { $group: { _id: '$by.id', n: { $sum: 1 } } }]).toArray(),
      store.serverLog.aggregate<Count>([{ $match: { kind: 'command' } }, { $group: { _id: '$robloxId', n: { $sum: 1 } } }]).toArray(),
    ]);
    const [a, r, w, c] = [tally(actions), tally(reports), tally(warnings), tally(commands)];
    const place = new Map(staff.map((id, i) => [id, i]));
    return docs
      .sort((x, y) => place.get(x.discord.id)! - place.get(y.discord.id)!)
      .map((doc) => ({
        player: people.card(doc),
        staffRole: people.staffRole(doc),
        presence: this.#d.presence(doc._id),
        lastSeenAt: doc.lastSeenAt,
        actions: a.get(doc._id) ?? 0,
        reports: r.get(doc._id) ?? 0,
        warnings: w.get(doc._id) ?? 0,
        commands: c.get(doc.roblox?.id ?? '') ?? 0,
      }));
  }
}

function matchOf(doc: MatchDoc): ReportMatch {
  const { _id, mode, ranked, arenaName, endedAt, score, winner, players } = doc;
  return {
    id: _id, mode, ranked, arenaName, endedAt, score, winner,
    players: players.map(({ id, name, team, kills, deaths }) => ({ id, name, team, kills, deaths })),
  };
}

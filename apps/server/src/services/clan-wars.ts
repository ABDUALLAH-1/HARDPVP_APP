import type { Desk } from './desk.ts';
import type { MatchPurpose } from '../engine/match.ts';
import { randomUUID } from 'node:crypto';
import {
  CLAN_WAR_AHEAD_DAYS,
  otherTeam,
  rules,
  teamSize,
  type ClanWarInput,
  type ClanWarView,
  type TeamIndex,
} from '@hardpvp/shared';
import type { ClanDoc, ClanWarDoc, Store } from '../db/store.ts';
import type { Arranged } from '../engine/director.ts';
import { UserError, whyDropped } from './errors.ts';
import type { Clans } from './clans.ts';
import type { People } from './people.ts';

export interface ClanWarsDeps {
  log: Desk['post'];
  now: () => number;
  store: Store;
  people: People;
  clans: Clans;
  /** Throws unless all of them could play right now. */
  check: (playerIds: string[], askerId: string) => void;
  arrange: (match: Arranged) => void;
  notify: (playerIds: string[], title: string, body?: string) => void;
  onChange: (playerIds: string[]) => void;
  onError: (error: unknown) => void;
}

const DAY = 86_400_000;
/** How long a war that is over stays on the Clan page. */
const SHOWN_MS = 7 * DAY;
const WAITING = 'waiting';
const SIDES = [0, 1] as const;

/** One Clan against another on a date, over three or five Matches. It never changes a Rank. */
export class ClanWars {
  readonly #d: ClanWarsDeps;
  /** Every war that is open or was over a short while ago. */
  readonly #wars = new Map<string, ClanWarDoc>();
  /** Changes happen one after another, or both leaders could start the same Match. */
  #line: Promise<unknown> = Promise.resolve();

  constructor(deps: ClanWarsDeps) {
    this.#d = deps;
  }

  /**
   * After a restart: what the Matches that go on were arranged for, by Match.
   * Any other one that was being played is open again.
   */
  async open(running: ReadonlySet<string>): Promise<[string, MatchPurpose][]> {
    const recent = { endedAt: { $gt: this.#d.now() - SHOWN_MS } };
    const found: [string, MatchPurpose][] = [];
    for (const war of await this.#d.store.clanWars.find({ $or: [{ endedAt: null }, recent] }).toArray()) {
      this.#wars.set(war._id, war);
      if (war.playing && running.has(war.playing)) found.push([war.playing, { kind: 'war', warId: war._id }]);
      else if (war.playing) await this.#save(war, { playing: null, lineups: [[], []] });
    }
    return found;
  }

  view(clanId: string, viewerId: string): ClanWarView[] {
    const order = (w: ClanWarDoc) => (w.endedAt === null ? w.startsAt : Number.MAX_SAFE_INTEGER - w.endedAt);
    return [...this.#wars.values()]
      .filter((w) => w.clans.some((c) => c.id === clanId))
      .sort((a, b) => order(a) - order(b))
      .map((w) => {
        const yourSide: TeamIndex = w.clans[0].id === clanId ? 0 : 1;
        const side = (i: TeamIndex) => {
          const ids = w.lineups[i];
          // Who the other Clan sends is only seen once both have chosen.
          const seen = i === yourSide || w.playing !== null;
          const cards = seen ? ids.flatMap((id) => this.#card(id) ?? []) : [];
          return { clan: w.clans[i], ready: ids.length > 0, lineup: cards };
        };
        return {
          id: w._id,
          state: w.state,
          mode: w.mode,
          matches: w.matches,
          startsAt: w.startsAt,
          endsAt: this.#endsAt(w),
          sides: [side(0), side(1)],
          yourSide,
          youLead: this.#d.clans.get(clanId)?.leaderId === viewerId,
          score: w.score,
          winner: w.winner,
          matchId: w.playing === WAITING ? null : w.playing,
          points: w.points,
        };
      });
  }
  #card(playerId: string) {
    const doc = this.#d.people.cached(playerId);
    return doc?.roblox ? this.#d.people.card(doc) : null;
  }
  #endsAt(war: ClanWarDoc): number {
    return war.startsAt + rules.clanWarHours * 3_600_000;
  }

  // ------------------------------------------------------------ what leaders do

  ask(playerId: string, input: ClanWarInput): Promise<void> {
    return this.#next(async () => {
      const { clans, now } = this.#d;
      const own = clans.led(playerId);
      const other = clans.must(input.clanId);
      if (own._id === other._id) throw new UserError('war_self', 'You cannot challenge your own gang.');
      if (input.startsAt <= now()) throw new UserError('war_past', 'Choose a time that is still to come.');
      if (input.startsAt > now() + CLAN_WAR_AHEAD_DAYS * DAY) {
        throw new UserError('war_far', `A gang war can be at most ${CLAN_WAR_AHEAD_DAYS} days away.`);
      }
      const size = teamSize(input.mode);
      for (const clan of [own, other]) {
        if (clan.members.length < size) throw new UserError('war_small', `${clan.name} does not have ${size} players.`);
        const open = this.#open(clan._id);
        if (open.length >= rules.clanWarsOpen) throw new UserError('war_many', `${clan.name} already has ${open.length} gang wars open.`);
      }
      if (this.#open(own._id).some((w) => w.clans.some((c) => c.id === other._id))) {
        throw new UserError('war_open', `You already have a gang war with ${other.name}.`, 409);
      }
      const named = ({ _id: id, name, tag }: Readonly<ClanDoc>) => ({ id, name, tag });
      const war: ClanWarDoc = {
        _id: randomUUID().slice(0, 13),
        state: 'asked',
        mode: input.mode,
        matches: input.matches,
        startsAt: input.startsAt,
        clans: [named(own), named(other)],
        lineups: [[], []],
        score: [0, 0],
        winner: null,
        playing: null,
        announced: false,
        points: 0,
        endedAt: null,
      };
      await this.#d.store.clanWars.insertOne(war);
      this.#wars.set(war._id, war);
      this.#changed(war);
      this.#d.notify([other.leaderId], `${own.name} wants a gang war`, 'Answer on the Gangs page.');
    });
  }

  accept(playerId: string, warId: string): Promise<void> {
    return this.#next(async () => {
      const war = this.#must(warId);
      if (this.#side(war, playerId) !== 1 || war.state !== 'asked') throw this.#closed();
      if (this.#d.now() >= war.startsAt) throw this.#closed();
      await this.#save(war, { state: 'agreed' });
      this.#d.notify(this.#members(war), `Gang war: ${war.clans[0].tag} against ${war.clans[1].tag}`, 'Both leaders agreed. The date is on the Gangs page.');
    });
  }

  /** Takes back or turns down a question. An agreed war can be called off until it starts. */
  off(playerId: string, warId: string): Promise<void> {
    return this.#next(async () => {
      const war = this.#must(warId);
      const side = this.#side(war, playerId);
      if (war.endedAt !== null) throw this.#closed();
      if (war.state === 'agreed' && this.#d.now() >= war.startsAt) {
        throw new UserError('war_started', 'The gang war has already started.');
      }
      const asked = war.state === 'asked';
      await this.#save(war, { state: 'off', endedAt: this.#d.now() });
      const other = this.#d.clans.get(war.clans[otherTeam(side)].id);
      if (!other) return;
      const { name } = war.clans[side];
      if (!asked) this.#d.notify(other.members.slice(), `${name} called off the gang war`);
      else if (side === 1) this.#d.notify([other.leaderId], `${name} does not want a gang war`);
    });
  }

  /** Who plays the next Match. It starts as soon as both leaders have chosen. */
  lineup(playerId: string, warId: string, playerIds: string[]): Promise<void> {
    return this.#next(async () => {
      const war = this.#must(warId);
      const side = this.#side(war, playerId);
      if (war.state !== 'agreed') throw this.#closed();
      if (this.#d.now() < war.startsAt) throw new UserError('war_early', 'The gang war has not started yet.');
      if (war.playing) throw new UserError('playing', 'That match is already being played.');
      const members = this.#d.clans.must(war.clans[side].id).members;
      const ids = [...new Set(playerIds)];
      if (ids.length !== teamSize(war.mode)) throw new UserError('team_size', `Choose ${teamSize(war.mode)} players.`);
      if (!ids.every((id) => members.includes(id))) throw new UserError('clan_member', 'They are not in your gang.');
      this.#d.check(ids, playerId);
      const lineups: ClanWarDoc['lineups'] = [...war.lineups];
      lineups[side] = ids;
      const other = otherTeam(side);
      if (lineups[other].length > 0) {
        try {
          this.#d.check(lineups[other], '');
        } catch (error) {
          lineups[other] = [];
          const { leaderId } = this.#d.clans.must(war.clans[other].id);
          this.#d.notify([leaderId], 'Choose your players again', (error as Error).message);
        }
      }
      const both = lineups.every((l) => l.length > 0);
      await this.#save(war, { lineups, playing: both ? WAITING : null });
      if (both) this.#start(war._id, war.mode, lineups);
      else {
        const { leaderId } = this.#d.clans.must(war.clans[other].id);
        this.#d.notify([leaderId], `${war.clans[side].name} is ready`, 'Choose your players on the Gangs page.');
      }
    });
  }

  #start(id: string, mode: ClanWarDoc['mode'], teams: [string[], string[]]): void {
    this.#d.arrange({
      mode,
      friendly: false,
      teams,
      purpose: { kind: 'war', warId: id },
      onStart: (match) => this.#background(async () => {
        const war = this.#wars.get(id);
        if (war?.playing === WAITING) await this.#save(war, { playing: match.id });
      }),
      onDropped: (declined) => this.#background(async () => {
        const war = this.#wars.get(id);
        if (!war || war.endedAt !== null) return;
        await this.#save(war, { playing: null, lineups: [[], []] });
        const names = declined.flatMap((playerId) => this.#card(playerId)?.name ?? []);
        this.#d.notify(this.#leaders(war), 'The gang war match did not start', whyDropped(names));
      }),
    });
  }

  // ------------------------------------------------------------ results

  finished(matchId: string, warId: string, winner: TeamIndex): Promise<void> {
    return this.#next(async () => {
      const war = this.#wars.get(warId);
      if (war?.playing !== matchId) return;
      const score: [number, number] = [...war.score];
      score[winner] += 1;
      const next = await this.#save(war, { score, playing: null, lineups: [[], []] });
      if (score[winner] * 2 > war.matches) {
        await this.#end(next, winner);
        const names = war.clans.map((clan) => clan.name);
        this.#d.log('clan', 'clanWar', { winners: names[winner]!, losers: names[winner === 0 ? 1 : 0]!, score: `${score[winner]}:${score[winner === 0 ? 1 : 0]}` });
      }
      else this.#d.notify(this.#leaders(war), `Gang war ${score[0]}:${score[1]}`, 'Choose your players for the next match.');
    });
  }
  /** A Match that ended without a winner is played again. */
  gone(matchId: string, warId: string): void {
    this.#background(async () => {
      const war = this.#wars.get(warId);
      if (war?.playing === matchId) await this.#save(war, { playing: null, lineups: [[], []] });
    });
  }

  async #end(war: ClanWarDoc, winner: TeamIndex | null): Promise<void> {
    const { store, clans, now } = this.#d;
    let points = 0;
    // Winning because nobody came gives nothing, and neither does beating the same Clan again and again.
    if (winner !== null && war.score[winner] > 0) {
      const ids = war.clans.map((c) => c.id);
      const since = now() - rules.clanWarAgainDays * DAY;
      const again = await store.clanWars.countDocuments(
        { 'clans.0.id': { $in: ids }, 'clans.1.id': { $in: ids }, points: { $gt: 0 }, endedAt: { $gt: since } },
        { limit: 1 },
      );
      if (again === 0) points = rules.clanWarWin;
    }
    await this.#save(war, { state: 'done', winner, points, endedAt: now(), lineups: [[], []], playing: null });
    if (winner !== null && points > 0) await clans.addPoints(war.clans[winner].id, points);
    const [a, b] = war.clans;
    const title = winner === null ? 'The gang war has no winner' : `${war.clans[winner].name} won the gang war`;
    this.#d.notify(this.#members(war), title, `${a.tag} against ${b.tag}, ${war.score[0]}:${war.score[1]}`);
  }

  tick(): void {
    const now = this.#d.now();
    const due = [...this.#wars.values()].filter((w) =>
      w.endedAt !== null
        ? now - w.endedAt > SHOWN_MS
        : !w.playing &&
          (w.clans.some((c) => !this.#d.clans.get(c.id)) ||
            now >= this.#endsAt(w) ||
            (now >= w.startsAt && (w.state === 'asked' || !w.announced))),
    );
    if (due.length > 0) this.#background(async () => {
      for (const { _id } of due) await this.#settle(_id);
    });
  }
  async #settle(id: string): Promise<void> {
    const war = this.#wars.get(id);
    const now = this.#d.now();
    if (!war || war.playing) return;
    if (war.endedAt !== null) {
      if (now - war.endedAt > SHOWN_MS) this.#wars.delete(id);
    } else if (war.clans.some((c) => !this.#d.clans.get(c.id)) || (war.state === 'asked' && now >= war.startsAt)) {
      await this.#save(war, { state: 'off', endedAt: now });
    } else if (now >= this.#endsAt(war)) {
      // The Clan that was ready while the other was not has earned it, whatever the score.
      const [a, b] = war.lineups.map((l) => l.length > 0) as [boolean, boolean];
      const ahead = war.score[0] === war.score[1] ? null : war.score[0] > war.score[1] ? 0 : 1;
      await this.#end(war, a !== b ? (a ? 0 : 1) : ahead);
    } else if (now >= war.startsAt && !war.announced) {
      await this.#save(war, { announced: true });
      this.#d.notify(this.#members(war), `Gang war: ${war.clans[0].tag} against ${war.clans[1].tag}`, 'It starts now. Join the server and keep the app open.');
    }
  }

  // ------------------------------------------------------------ small things

  #open(clanId: string): ClanWarDoc[] {
    return [...this.#wars.values()].filter((w) => w.endedAt === null && w.clans.some((c) => c.id === clanId));
  }
  #must(id: string): ClanWarDoc {
    const war = this.#wars.get(id);
    if (!war) throw this.#closed();
    return war;
  }
  #closed(): UserError {
    return new UserError('war_gone', 'That gang war is no longer open.', 404);
  }
  /** The side this Player leads. */
  #side(war: ClanWarDoc, playerId: string): TeamIndex {
    const { _id } = this.#d.clans.led(playerId);
    const side = SIDES.find((i) => war.clans[i].id === _id);
    if (side === undefined) throw this.#closed();
    return side;
  }
  #members(war: ClanWarDoc): string[] {
    return war.clans.flatMap((c) => this.#d.clans.get(c.id)?.members ?? []);
  }
  #leaders(war: ClanWarDoc): string[] {
    return war.clans.flatMap((c) => this.#d.clans.get(c.id)?.leaderId ?? []);
  }
  async #save(war: ClanWarDoc, change: Partial<ClanWarDoc>): Promise<ClanWarDoc> {
    await this.#d.store.clanWars.updateOne({ _id: war._id }, { $set: change });
    const next = { ...war, ...change };
    this.#wars.set(war._id, next);
    this.#changed(next);
    return next;
  }
  #changed(war: ClanWarDoc): void {
    this.#d.onChange(this.#members(war));
  }
  #next<T>(work: () => Promise<T>): Promise<T> {
    const next = this.#line.then(work, work);
    this.#line = next.catch(() => null);
    return next;
  }
  #background(work: () => Promise<void>): void {
    this.#next(work).catch(this.#d.onError);
  }
}

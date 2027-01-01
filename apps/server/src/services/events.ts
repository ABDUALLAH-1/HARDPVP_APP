import type { Desk } from './desk.ts';
import type { MatchPurpose } from '../engine/match.ts';
import { randomUUID } from 'node:crypto';
import {
  champion,
  LEVELS,
  LEVEL_LABEL,
  ladderOf,
  makeBracket,
  settleBracket,
  teamSize,
  type CommunityEvent,
  type EventInput,
  type EventTeam,
  type TeamIndex,
} from '@hardpvp/shared';
import type { EventPlayDoc, PlayerDoc, Store } from '../db/store.ts';
import type { Arranged } from '../engine/director.ts';
import { UserError, whyDropped } from './errors.ts';
import type { People } from './people.ts';
import type { StarBook } from './stars.ts';

export interface EventsDeps {
  log: Desk['post'];
  now: () => number;
  store: Store;
  people: People;
  stars: StarBook;
  /** Throws unless all of them could play right now. */
  check: (playerIds: string[]) => void;
  /** Throws when this account may not sign up, saying why. */
  account: (doc: PlayerDoc | undefined) => void;
  arrange: (match: Arranged) => void;
  notify: (playerIds: string[], title: string, body?: string) => void;
  alert: (text: string) => void;
}

/** What Events from before 0.1.10 lack. */
const BEFORE_SIGN_UPS = { signUp: false, maxTeams: 16, prize: '', prizeStars: 0 };
/** What Events from before 0.1.15 lack. */
const BEFORE_LOOKS = { importance: 'normal', imageUrl: '', color: '', minRank: null, maxRank: null } as const;
const WAITING = 'waiting';
const slot = (round: number, index: number) => `${round}:${index}`;
type EventMatch = Extract<MatchPurpose, { kind: 'event' }>;
const nothing = (id: string): EventPlayDoc => ({ _id: id, teams: [], bracket: null, playing: {} });

/** Events: sign-ups, the bracket and the Matches in it. */
export class Events {
  readonly #d: EventsDeps;
  /** Changes to one Event happen one after another, or two Teams could take the last place. */
  readonly #line = new Map<string, Promise<unknown>>();

  constructor(deps: EventsDeps) {
    this.#d = deps;
  }

  /**
   * After a restart: what the Matches that go on were arranged for, by Match.
   * Any other one that was being played is open again.
   */
  async open(running: ReadonlySet<string>): Promise<[string, MatchPurpose][]> {
    const { eventPlay } = this.#d.store;
    const found: [string, MatchPurpose][] = [];
    for (const { _id: eventId, playing } of await eventPlay.find({ playing: { $ne: {} } }).toArray()) {
      const still = Object.entries(playing).filter(([, matchId]) => running.has(matchId));
      for (const [at, matchId] of still) {
        const [round, index] = at.split(':').map(Number) as [number, number];
        found.push([matchId, { kind: 'event', eventId, round, index }]);
      }
      if (still.length < Object.keys(playing).length) await eventPlay.updateOne({ _id: eventId }, { $set: { playing: Object.fromEntries(still) } });
    }
    return found;
  }

  async list(includeDrafts: boolean): Promise<CommunityEvent[]> {
    const { store, now } = this.#d;
    const docs = await store.events
      .find(includeDrafts ? {} : { published: true, startsAt: { $gt: now() - 7 * 86_400_000 } })
      .sort({ startsAt: -1 })
      .limit(50)
      .toArray();
    const plays = new Map((await store.eventPlay.find({ _id: { $in: docs.map((d) => d._id) } }).toArray()).map((p) => [p._id, p]));
    const events = docs.reverse().map(({ _id, ...input }): CommunityEvent => {
      const { teams, bracket, playing } = plays.get(_id) ?? nothing(_id);
      return { ...BEFORE_SIGN_UPS, ...BEFORE_LOOKS, ...input, id: _id, teams, bracket, playing };
    });
    // Featured is pinned.
    const pinned = (e: CommunityEvent) => Number(e.importance === 'featured');
    return events.sort((a, b) => pinned(b) - pinned(a));
  }

  #change<T>(id: string, work: (event: EventInput, play: EventPlayDoc) => Promise<T> | T): Promise<T> {
    const { store } = this.#d;
    const run = async (): Promise<T> => {
      const [event, stored] = await Promise.all([store.events.findOne({ _id: id }), store.eventPlay.findOne({ _id: id })]);
      if (!event) throw new UserError('no_event', 'That event does not exist any more.', 404);
      const play = stored ?? nothing(id);
      const result = await work(event, play);
      const { _id, ...rest } = play;
      await store.eventPlay.replaceOne({ _id }, rest, { upsert: true });
      return result;
    };
    const next = (this.#line.get(id) ?? Promise.resolve()).then(run, run);
    this.#line.set(id, next);
    const done = () => void (this.#line.get(id) === next && this.#line.delete(id));
    next.then(done, done);
    return next;
  }

  // ------------------------------------------------------------ what players do

  /** `playerIds` is the leader's whole party, leader first. */
  join(id: string, playerIds: string[]): Promise<void> {
    return this.#change(id, async (event, play) => {
      if (!event.published || !event.signUp) throw new UserError('no_sign_up', 'You cannot sign up for this event.');
      if (play.bracket) throw new UserError('event_started', 'This event has already started.');
      const size = teamSize(event.mode);
      if (playerIds.length !== size) {
        throw new UserError('team_size', size === 1 ? 'This event is 1v1. Leave your party first.' : `A team needs ${size} players. Make a party of ${size} first.`);
      }
      const docs = await this.#d.people.many(playerIds);
      const players = playerIds.map((playerId) => {
        const doc = docs.get(playerId);
        const name = doc ? this.#d.people.card(doc).name : 'Someone';
        this.#d.account(doc);
        if (play.teams.some((t) => t.players.some((p) => p.id === playerId))) {
          throw new UserError('signed_up', `${name} is already signed up.`, 409);
        }
        this.#checkRank(event, doc!, name);
        return { id: playerId, name, avatarUrl: doc!.discord.avatarUrl };
      });
      if (play.teams.length >= event.maxTeams) throw new UserError('event_full', 'This event is full.');
      play.teams.push({ id: randomUUID().slice(0, 8), name: players[0]!.name, players });
      this.#d.log('event', 'eventJoin', { who: players.map((p) => p.name).join(', '), event: event.title });
    });
  }
  /** With a limit, somebody without a Rank cannot show that they are inside it. */
  #checkRank({ mode, minRank, maxRank }: EventInput, doc: PlayerDoc, name: string): void {
    if (!minRank && !maxRank) return;
    const { level } = this.#d.people.rank(doc, ladderOf(mode));
    if (!level) throw new UserError('event_rank', `${name} needs a rank for this event. Play the placement matches first.`);
    const at = LEVELS.indexOf(level);
    if (minRank && at < LEVELS.indexOf(minRank)) throw new UserError('event_rank', `${name} is below ${LEVEL_LABEL[minRank]}.`);
    if (maxRank && at > LEVELS.indexOf(maxRank)) throw new UserError('event_rank', `${name} is above ${LEVEL_LABEL[maxRank]}.`);
  }
  leave(id: string, playerId: string): Promise<void> {
    return this.#change(id, (_event, play) => {
      if (play.bracket) throw new UserError('event_started', 'This event has already started.');
      play.teams = play.teams.filter((t) => !t.players.some((p) => p.id === playerId));
    });
  }

  // ------------------------------------------------------------ what staff do

  async save(id: string | null, event: EventInput): Promise<string> {
    const { store } = this.#d;
    const _id = id ?? randomUUID();
    const [before, play] = id ? await Promise.all([store.events.findOne({ _id }), store.eventPlay.findOne({ _id })]) : [null, null];
    if (before && before.mode !== event.mode && play && play.teams.length > 0) {
      throw new UserError('event_mode', 'Teams have already signed up, so the mode cannot change.');
    }
    await store.events.replaceOne({ _id }, event, { upsert: true });
    return _id;
  }
  async remove(id: string): Promise<string> {
    const { store } = this.#d;
    const event = await store.events.findOneAndDelete({ _id: id });
    await store.eventPlay.deleteOne({ _id: id });
    return event?.title ?? id;
  }
  removeTeam(id: string, teamId: string): Promise<string> {
    return this.#change(id, (event, play) => {
      if (play.bracket) throw new UserError('event_started', 'The event has started. Decide their match instead.');
      const team = this.#team(play, teamId);
      play.teams = play.teams.filter((t) => t !== team);
      return `${team.name} from ${event.title}`;
    });
  }
  /** The strongest Teams are kept apart until late. */
  start(id: string): Promise<string> {
    return this.#change(id, async (event, play) => {
      if (play.bracket) throw new UserError('event_started', 'This event has already started.');
      if (play.teams.length < 2) throw new UserError('few_teams', 'An event needs at least two teams.');
      const docs = await this.#d.people.many(play.teams.flatMap((t) => t.players.map((p) => p.id)));
      const ladder = ladderOf(event.mode);
      const strength = (team: EventTeam) =>
        team.players.reduce((sum, p) => sum + (docs.get(p.id)?.ladders[ladder].bars ?? 0), 0) / team.players.length;
      const order = [...play.teams].sort((a, b) => strength(b) - strength(a));
      play.bracket = makeBracket(order.map((t) => t.id));
      this.#d.notify(play.teams.flatMap((t) => t.players.map((p) => p.id)), event.title, 'The event has started. Join the server and keep the app open.');
      return event.title;
    });
  }
  play(id: string, round: number, index: number): Promise<string> {
    return this.#change(id, (event, play) => {
      const place = play.bracket?.[round]?.[index];
      const [a, b] = place?.teams ?? [null, null];
      if (!place || !a || !b) throw new UserError('no_teams', 'Both teams have to be known first.');
      if (place.winner) throw new UserError('decided', 'That match is already decided.');
      const at = slot(round, index);
      if (play.playing[at]) throw new UserError('playing', 'That match is already being played.');
      const teams = [this.#team(play, a), this.#team(play, b)] as const;
      const ids = teams.map((t) => t.players.map((p) => p.id)) as [string[], string[]];
      this.#d.check(ids.flat());
      play.playing[at] = WAITING;
      this.#d.arrange({
        mode: event.mode,
        friendly: false,
        teams: ids,
        purpose: { kind: 'event', eventId: id, round, index },
        onStart: (match) => {
          this.#background(this.#change(id, (_e, p) => void (p.playing[at] = match.id)));
        },
        onDropped: (declined) => {
          const names = teams.flatMap((t) => t.players).filter((p) => declined.includes(p.id)).map((p) => p.name);
          this.#d.alert(`${event.title}: ${teams[0].name} against ${teams[1].name} did not start. ${whyDropped(names)}`);
          this.#clear(id, at);
        },
      });
      return `${event.title}: ${teams[0].name} against ${teams[1].name}`;
    });
  }
  decide(id: string, round: number, index: number, teamId: string): Promise<string> {
    return this.#change(id, async (event, play) => {
      const place = play.bracket?.[round]?.[index];
      if (!place?.teams.includes(teamId)) throw new UserError('no_teams', 'That team does not play there.');
      if (play.playing[slot(round, index)]) throw new UserError('playing', 'That match is being played. End it first.');
      const after = slot(round + 1, Math.floor(index / 2));
      if (play.bracket![round + 1]?.[Math.floor(index / 2)]?.winner || play.playing[after]) {
        throw new UserError('decided', 'The next match was already played with that result.');
      }
      await this.#settle(event, play, round, index, teamId, null);
      return `${event.title}: ${this.#team(play, teamId).name}`;
    });
  }

  // ------------------------------------------------------------ results

  /** A Match in a bracket ended with a winner. */
  async finished({ eventId, round, index }: EventMatch, winner: TeamIndex, score: [number, number]): Promise<void> {
    await this.#change(eventId, async (event, play) => {
      delete play.playing[slot(round, index)];
      const teamId = play.bracket?.[round]?.[index]?.teams[winner];
      if (teamId) await this.#settle(event, play, round, index, teamId, score);
    });
  }
  /** A Match that ended without a winner can be played again. Staff can delete the Event while its last Match is still closing. */
  gone(matchId: string, { eventId, round, index }: EventMatch): void {
    this.#background(this.#change(eventId, (_event, play) => {
      if (play.playing[slot(round, index)] === matchId) delete play.playing[slot(round, index)];
    }));
  }

  async #settle(event: EventInput, play: EventPlayDoc, round: number, index: number, teamId: string, score: [number, number] | null): Promise<void> {
    const before = champion(play.bracket!);
    play.bracket = settleBracket(play.bracket!, round, index, teamId, score);
    const now = champion(play.bracket);
    if (!now || now === before) return;
    const title = (id: string, amount: number) =>
      Promise.all(
        this.#team(play, id).players.map((p) => this.#d.people.update(p.id, { $inc: { titles: amount } }).catch(() => null)),
      );
    if (before) await title(before, -1);
    await title(now, 1);
    const winner = this.#team(play, now);
    const pay = ({ teamId: id, amount }: NonNullable<EventPlayDoc['paid']>, sign: 1 | -1) =>
      Promise.all(
        this.#team(play, id).players.map((p) => this.#d.stars.change(p.id, sign * amount, 'event', event.title).catch(() => null)),
      );
    // What was paid is written down, because the prize can be changed after the Event.
    if (play.paid) await pay(play.paid, -1);
    play.paid = event.prizeStars > 0 ? { teamId: now, amount: event.prizeStars } : null;
    if (play.paid) await pay(play.paid, 1);
    this.#d.notify(winner.players.map((p) => p.id), `You won ${event.title}`, event.prize || undefined);
  }

  #team(play: EventPlayDoc, id: string): EventTeam {
    const team = play.teams.find((t) => t.id === id);
    if (!team) throw new UserError('no_team', 'That team is not in this event.', 404);
    return team;
  }
  #clear(id: string, at: string): void {
    this.#background(this.#change(id, (_event, play) => void delete play.playing[at]));
  }
  #background(work: Promise<unknown>): void {
    work.catch((error: unknown) => {
      // Somebody deleted the Event while its Match was starting.
      if (!(error instanceof UserError)) this.#d.alert(`An event could not be saved: ${(error as Error).message}`);
    });
  }
}

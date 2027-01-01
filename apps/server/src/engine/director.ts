import { rules, teamSize, type Arena, type Mode, type Settings, type TeamIndex } from '@hardpvp/shared';
import type { KillLog, Snapshot } from '../erlc/client.ts';
import { PRIORITY, type CommandQueue } from '../erlc/command-queue.ts';
import { Match, type Fighter, type FighterInput, type FinishReason, type MatchDeps, type MatchPurpose, type SavedMatch } from './match.ts';
import { Matchmaker, type Pairing, type QueueEntry } from './matchmaker.ts';

export interface DirectorDeps {
  now: () => number;
  random: () => number;
  newId: () => string;
  commands: CommandQueue;
  settings: () => Settings;
  arenas: () => Arena[];
  /** False while ER:LC cannot be reached, so no new Match starts. */
  canPlay: () => boolean;
  fighter: (playerId: string, team: TeamIndex) => FighterInput | null;
  onQueueChange: (playerIds: string[]) => void;
  onMatchChange: (match: Match) => void;
  onMatchGone: (match: Match) => void;
  onFinish: (match: Match, winner: TeamIndex | null, reason: FinishReason) => void;
  onDeclined: (playerIds: string[]) => void;
  onForfeit: (match: Match, fighter: Fighter) => void;
  onStreetKill: (kill: KillLog) => void;
  onMatchKill: (kill: KillLog, match: Match) => void;
  onAlert: (text: string, match: Match | null) => void;
  /** Practice ended because another Match needed the room. */
  onGaveWay: (match: Match) => void;
}

/** A Match somebody asked for, instead of one the Queue found. */
export interface Arranged {
  mode: Mode;
  friendly: boolean;
  practice?: boolean;
  /** Only this Arena will do, so nobody votes. */
  arenaId?: string;
  /** Instead of the number in the settings. */
  roundsToWin?: number;
  /** Who runs it, for a Private Match. */
  hostId?: string;
  /** Player ids. */
  teams: [string[], string[]];
  purpose?: MatchPurpose;
  onStart?: (match: Match) => void;
  /** It never started: there was no room, or these players did not accept. */
  onDropped?: (declined: string[]) => void;
}
/** How long an arranged Match waits for a free Arena. */

/**
 * Two Matches always fit: rounds then start about 12 to 15 seconds apart. More only start while the command
 * line would still have room, because every extra one makes all of them wait longer between rounds.
 */
const ALWAYS_FIT = 2;
const FULL = 0.8;
const LOAD_WINDOW_MS = 120_000;
/** A new Match starts only if its first Round would not be stuck in line for longer than this. */
const LONGEST_START_MS = 26_000;
/** With no word from ER:LC for this long, kills are being missed and the result means nothing. */
const LOST_CONTACT_MS = 90_000;

/** Runs the queues and every Match in the Game Server. */
export class Director {
  readonly queue = new Matchmaker();
  readonly matches = new Map<string, Match>();
  readonly #deps: DirectorDeps;
  readonly #entries = new Map<string, QueueEntry[]>();
  readonly #arranged: { match: Arranged; until: number }[] = [];
  readonly #arrangedBy = new Map<string, Arranged>();
  #lastContact: number;

  constructor(deps: DirectorDeps) {
    this.#deps = deps;
    this.#lastContact = deps.now();
  }

  matchOf(playerId: string): Match | null {
    for (const match of this.matches.values()) {
      const fighter = match.fighter(playerId);
      if (fighter && !match.done && !match.closedBy.has(playerId) && !(fighter.forfeited && !match.over)) return match;
    }
    return null;
  }

  /** A Match the player still has to finish, which keeps them out of the queue. */
  busyWith(playerId: string): Match | null {
    const match = this.matchOf(playerId);
    return match && !match.over ? match : null;
  }

  get liveMatches(): Match[] {
    return [...this.matches.values()].filter((m) => !m.over);
  }

  /** Starts as soon as there is an Arena for it, before anything from the Queue. */
  arrange(match: Arranged): void {
    this.#arranged.push({ match, until: this.#deps.now() + rules.arrangedSeconds * 1000 });
  }
  /** Takes back a Match that has not started yet. Nobody is told. */
  callOff(match: Arranged): void {
    const at = this.#arranged.findIndex((waiting) => waiting.match === match);
    if (at >= 0) this.#arranged.splice(at, 1);
  }
  /** Whether a Match was arranged for this player and has not started yet. */
  awaits(playerId: string): boolean {
    return this.#arranged.some(({ match }) => match.teams.flat().includes(playerId));
  }
  #startArranged(now: number): void {
    for (const waiting of [...this.#arranged]) {
      const { match, until } = waiting;
      const drop = () => this.#arranged.splice(this.#arranged.indexOf(waiting), 1);
      if (now > until || match.teams.flat().some((id) => this.busyWith(id))) {
        drop();
        match.onDropped?.([]);
      } else if (match.practice ? !this.queue.entries.some((e) => e.holding) && this.#canHost(match.mode) : this.#makeRoom(match.mode, match.arenaId)) {
        drop();
        const left = match.teams.flat().flatMap((id) => this.queue.leave(id)?.playerIds ?? []);
        if (left.length > 0) this.#deps.onQueueChange(left);
        const started = this.#create({ mode: match.mode, ranked: false }, match.teams, match);
        if (!started) match.onDropped?.([]);
        else {
          this.#arrangedBy.set(started.id, match);
          match.onStart?.(started);
        }
      }
    }
  }

  #freeArenas(mode: Mode, without: Match[] = [], only?: string): Arena[] {
    const held = new Set(this.liveMatches.filter((m) => !without.includes(m)).flatMap((m) => m.heldArenas));
    return this.#deps
      .arenas()
      .filter((a) => a.enabled && a.modes.includes(mode) && !held.has(a.id) && (only === undefined || a.id === only))
      .filter((a) => a.spawns[0].length > 0 && a.spawns[1].length > 0);
  }

  /** `without` are Matches that would be ended for it, and `only` the one Arena that will do. */
  #canHost(mode: Mode, without: Match[] = [], only?: string): boolean {
    const { commands, settings, canPlay } = this.#deps;
    const staying = this.liveMatches.filter((m) => !without.includes(m));
    const active = staying.length;
    if (!canPlay() || active >= settings().maxMatches || this.#freeArenas(mode, without, only).length === 0) return false;
    if (active === 0) return true;
    const load = (commands.sentInLast(LOAD_WINDOW_MS) * commands.spacing) / LOAD_WINDOW_MS;
    const loadWithOneMore = (load * (active + 1)) / (active + without.length);
    // Matches still being accepted or voted on will want their commands soon too.
    const soon = staying
      .filter((m) => m.phase === 'accept' || m.phase === 'vote')
      .reduce((sum, m) => sum + this.#startCost(m.mode), 0);
    const started = commands.estimate(PRIORITY.round, this.#startCost(mode)) + soon * commands.spacing;
    if (started - this.#deps.now() > LONGEST_START_MS) return false;
    return active < ALWAYS_FIT || loadWithOneMore <= FULL;
  }

  get #practices(): Match[] {
    return this.liveMatches.filter((m) => m.practice);
  }
  /** Practice gives way to every other Match. Ends as little of it as possible and returns true once there is room. */
  #makeRoom(mode: Mode, only?: string): boolean {
    if (this.#canHost(mode, [], only)) return true;
    const practices = this.#practices;
    if (practices.length === 0 || !this.#canHost(mode, practices, only)) return false;
    const enough = practices.find((m) => this.#canHost(mode, [m], only));
    for (const match of enough ? [enough] : practices) {
      match.void();
      this.#deps.onGaveWay(match);
    }
    return true;
  }

  /** Commands a first Round needs: a refresh and a move per Team, or per Player without group commands. */
  #startCost(mode: Mode): number {
    return this.#deps.settings().multiTarget === true ? 3 : teamSize(mode) * 4;
  }

  tick(): void {
    const now = this.#deps.now();
    this.#startArranged(now);
    if (this.#deps.settings().queueOpen && this.#deps.settings().serverOpen) {
      const holding = new Map(this.queue.entries.map((e) => [e, e.holding]));
      for (let pairing = this.#next(now); pairing; pairing = this.#next(now)) this.#start(pairing);
      const changed = this.queue.entries.filter((e) => holding.get(e) !== e.holding);
      if (changed.length > 0) this.#deps.onQueueChange(changed.flatMap((e) => e.playerIds));
    }
    if (now - this.#lastContact > LOST_CONTACT_MS && this.liveMatches.length > 0) {
      for (const match of this.liveMatches) match.void();
      this.#deps.onAlert('Lost contact with ER:LC. Running matches were cancelled without rank changes.', null);
    }
    for (const match of [...this.matches.values()]) {
      match.tick();
      if (!match.done) continue;
      this.matches.delete(match.id);
      this.#entries.delete(match.id);
      this.#arrangedBy.delete(match.id);
      this.#deps.onMatchGone(match);
    }
  }

  #next(now: number): Pairing | null {
    return this.queue.next(now, (mode) => this.#canHost(mode) || this.#canHost(mode, this.#practices));
  }

  #start(pairing: Pairing): void {
    const teams = pairing.teams.map((entries) => entries.flatMap((e) => e.playerIds)) as [string[], string[]];
    this.#deps.onQueueChange(teams.flat());
    this.#makeRoom(pairing.mode);
    const match = this.#create(pairing, teams);
    if (match) this.#entries.set(match.id, pairing.teams.flat());
  }

  #create({ mode, ranked }: Pick<Pairing, 'mode' | 'ranked'>, teams: [string[], string[]], { friendly = false, practice = false, arenaId, roundsToWin, hostId, purpose }: Omit<Partial<Arranged>, 'teams'> = {}): Match | null {
    const { random, newId } = this.#deps;
    const fighters: FighterInput[] = [];
    for (const team of [0, 1] as const) {
      for (const playerId of teams[team]) {
        const fighter = this.#deps.fighter(playerId, team);
        if (fighter) fighters.push(fighter);
      }
    }
    if (fighters.length !== teams.flat().length) return null;
    // Whoever still looks at the last result has a new Match now.
    for (const { playerId } of fighters) this.matchOf(playerId)?.close(playerId);

    const free = this.#freeArenas(mode, [], arenaId);
    for (let i = free.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [free[i], free[j]] = [free[j]!, free[i]!];
    }
    const id = newId();
    const match = new Match(
      { id, mode, ranked, friendly, practice, roundsToWin, hostId, fighters, arenas: free.slice(0, practice ? 1 : 3) },
      this.#matchDeps(),
    );
    match.purpose = purpose ?? null;
    this.matches.set(id, match);
    this.#deps.onMatchChange(match);
    return match;
  }

  #matchDeps(): MatchDeps {
    const { now, random, commands, settings, onMatchChange, onFinish, onForfeit, onAlert } = this.#deps;
    return {
      now, random, commands, settings, onFinish, onForfeit, onAlert,
      onChange: onMatchChange,
      onDeclined: (declined, playerIds) => this.#putBack(declined, playerIds),
    };
  }

  /** Goes on with a Match from before a restart. */
  restore(saved: SavedMatch): Match {
    const match = Match.restore(saved, this.#matchDeps());
    this.matches.set(match.id, match);
    return match;
  }

  /** Whoever was ready goes back to the front of the queue. */
  #putBack(match: Match, declined: string[]): void {
    const arranged = this.#arrangedBy.get(match.id);
    if (arranged) return arranged.onDropped?.(declined);
    const ready = (this.#entries.get(match.id) ?? []).filter((e) => !e.playerIds.some((id) => declined.includes(id)));
    for (const entry of ready) this.queue.join(entry);
    this.#deps.onDeclined(declined);
    this.#deps.onQueueChange(match.fighters.map((f) => f.playerId));
  }

  onSnapshot(snapshot: Snapshot, kills: KillLog[]): void {
    this.#lastContact = this.#deps.now();
    const live = this.liveMatches;
    for (const kill of kills) {
      const involved = live.filter((m) => m.byRoblox(kill.killer.id) || m.byRoblox(kill.victim.id));
      if (involved.length === 0) {
        this.#deps.onStreetKill(kill);
        continue;
      }
      for (const match of involved) if (match.applyKill(kill)) this.#deps.onMatchKill(kill, match);
    }
    for (const match of live) match.observe(snapshot);
  }
}

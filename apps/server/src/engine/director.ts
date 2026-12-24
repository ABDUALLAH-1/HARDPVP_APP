import { teamSize, type Arena, type Mode, type Settings, type TeamIndex } from '@hardpvp/shared';
import type { KillLog, Snapshot } from '../erlc/client.ts';
import { PRIORITY, type CommandQueue } from '../erlc/command-queue.ts';
import { Match, type Fighter, type FighterInput, type FinishReason } from './match.ts';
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
}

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

  #freeArenas(mode: Mode): Arena[] {
    const held = new Set(this.liveMatches.flatMap((m) => m.heldArenas));
    return this.#deps
      .arenas()
      .filter((a) => a.enabled && a.modes.includes(mode) && !held.has(a.id))
      .filter((a) => a.spawns[0].length > 0 && a.spawns[1].length > 0);
  }

  #canHost(mode: Mode): boolean {
    const { commands, settings, canPlay } = this.#deps;
    const active = this.liveMatches.length;
    if (!canPlay() || active >= settings().maxMatches || this.#freeArenas(mode).length === 0) return false;
    if (active === 0) return true;
    const load = (commands.sentInLast(LOAD_WINDOW_MS) * commands.spacing) / LOAD_WINDOW_MS;
    const loadWithOneMore = (load * (active + 1)) / active;
    // Matches still being accepted or voted on will want their commands soon too.
    const soon = this.liveMatches
      .filter((m) => m.phase === 'accept' || m.phase === 'vote')
      .reduce((sum, m) => sum + this.#startCost(m.mode), 0);
    const started = commands.estimate(PRIORITY.round, this.#startCost(mode)) + soon * commands.spacing;
    if (started - this.#deps.now() > LONGEST_START_MS) return false;
    return active < ALWAYS_FIT || loadWithOneMore <= FULL;
  }

  /** Commands a first Round needs: a heal and a move per Team, or per Player without group commands. */
  #startCost(mode: Mode): number {
    return this.#deps.settings().multiTarget === true ? 3 : teamSize(mode) * 4;
  }

  tick(): void {
    const now = this.#deps.now();
    if (this.#deps.settings().queueOpen) {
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
      this.#deps.onMatchGone(match);
    }
  }

  #next(now: number): Pairing | null {
    return this.queue.next(now, (mode) => this.#canHost(mode));
  }

  #start(pairing: Pairing): void {
    const { random, newId } = this.#deps;
    const fighters: FighterInput[] = [];
    for (const team of [0, 1] as const) {
      for (const playerId of pairing.teams[team].flatMap((e) => e.playerIds)) {
        const fighter = this.#deps.fighter(playerId, team);
        if (fighter) fighters.push(fighter);
      }
    }
    const expected = pairing.teams.flat().flatMap((e) => e.playerIds);
    this.#deps.onQueueChange(expected);
    if (fighters.length !== expected.length) return;

    const free = this.#freeArenas(pairing.mode);
    for (let i = free.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [free[i], free[j]] = [free[j]!, free[i]!];
    }
    const id = newId();
    const match = new Match(
      { id, mode: pairing.mode, ranked: pairing.ranked, fighters, arenas: free.slice(0, 3) },
      {
        now: this.#deps.now,
        random,
        commands: this.#deps.commands,
        settings: this.#deps.settings,
        onChange: this.#deps.onMatchChange,
        onFinish: this.#deps.onFinish,
        onForfeit: this.#deps.onForfeit,
        onDeclined: (declined, playerIds) => this.#putBack(declined, playerIds),
        onAlert: this.#deps.onAlert,
      },
    );
    this.matches.set(id, match);
    this.#entries.set(id, pairing.teams.flat());
    this.#deps.onMatchChange(match);
  }

  /** Whoever was ready goes back to the front of the queue. */
  #putBack(match: Match, declined: string[]): void {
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

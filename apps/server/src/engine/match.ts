import {
  boundaryOf,
  inside,
  toEdge,
  centre,
  distance,
  otherTeam,
  rules,
  sidesSwitched,
  toPoint,
  type Arena,
  type ArenaCard,
  type MatchPhase,
  type MatchResultView,
  type MatchView,
  type MatchKind,
  type Mode,
  type PlayerCard,
  type Point,
  type RoundView,
  type Settings,
  type TeamIndex,
} from '@hardpvp/shared';
import type { KillLog, Snapshot } from '../erlc/client.ts';
import { PRIORITY, type CommandJob, type CommandQueue } from '../erlc/command-queue.ts';
import { refresh, refreshPlan, teleportPlan } from '../erlc/commands.ts';

export interface FighterInput {
  playerId: string;
  robloxId: string;
  robloxName: string;
  card: PlayerCard;
  team: TeamIndex;
}

export interface Fighter extends FighterInput {
  slot: number;
  accepted: boolean;
  alive: boolean;
  /** In the Game Server, going by the last two snapshots. */
  inGame: boolean;
  /** The overlay is connected. */
  connected: boolean;
  returnBy: number | null;
  forfeited: boolean;
  kills: number;
  deaths: number;
  /** Epoch seconds of the death in this Round. */
  diedAt: number | null;
  missedSnapshots: number;
  teleportedAt: number | null;
  arrived: boolean;
  outsideSince: number | null;
  rescues: number;
}

export type FinishReason = MatchResultView['reason'];

export interface MatchDeps {
  now: () => number;
  random: () => number;
  commands: CommandQueue;
  settings: () => Settings;
  onChange: (match: Match) => void;
  /** Works out rank changes. Called once, before players see the result. */
  onFinish: (match: Match, winner: TeamIndex | null, reason: FinishReason) => void;
  /** The Match never started because these players did not accept. */
  onDeclined: (match: Match, playerIds: string[]) => void;
  onForfeit: (match: Match, fighter: Fighter) => void;
  onAlert: (text: string, match: Match) => void;
}

/** ER:LC's clock and ours may differ by a moment. */
const CLOCK_SLACK_MS = 2_000;
/** In reported units, which are two studs each. */
const EDGE_STRIP = 6;
/** On top of the known delay of positions, before a teleport counts as failed. */
const RESCUE_AFTER_MS = 4_000;
const MAX_RESCUES = 2;

/** A Match as it is kept in the database while it runs. The Round being played is not in it, so it is played again. */
export interface SavedMatch {
  id: string;
  mode: Mode;
  ranked: boolean;
  friendly: boolean;
  startedAt: number;
  options: Arena[];
  arena: Arena | null;
  score: [number, number];
  round: number;
  rounds: RoundView[];
  lastWinner: TeamIndex;
  /** Not in Matches saved before there were Private Matches. */
  roundsToWin?: number | null;
  hostId?: string | null;
  /** Not in Matches saved before a restart kept a pause. */
  paused?: boolean;
  fighters: (FighterInput & Pick<Fighter, 'slot' | 'kills' | 'deaths' | 'forfeited'>)[];
}
/** After a restart everybody has to open the app again, so this is longer than coming back after leaving. */
const REGROUP_MS = 120_000;

/** What a Match was arranged for, and so who is waiting for its result. */
export type MatchPurpose = { kind: 'event'; eventId: string; round: number; index: number } | { kind: 'war'; warId: string };

export class Match {
  /** Null for one the Queue found or Players arranged among themselves. */
  purpose: MatchPurpose | null = null;
  readonly id: string;
  readonly mode: Mode;
  readonly ranked: boolean;
  /** Players arranged it themselves, so it counts for nothing but the memory. */
  readonly friendly: boolean;
  /** Rounds without a score until either Player ends it. It leaves no trace. */
  readonly practice: boolean;
  /** Who runs a Private Match, which needs not be one of the Fighters. */
  hostId: string | null;
  readonly fighters: Fighter[];
  readonly options: Arena[];
  startedAt: number;
  readonly rounds: RoundView[] = [];
  readonly score: [number, number] = [0, 0];
  phase: MatchPhase = 'accept';
  arena: Arena | null = null;
  round = 1;
  endsAt: number | null;
  blackoutAt: number | null = null;
  liveSince: number | null = null;
  finishedAt: number | null = null;
  winner: TeamIndex | null = null;
  result: MatchResultView | null = null;
  readonly closedBy = new Set<string>();
  readonly #deps: MatchDeps;
  readonly #picks = new Map<string, string>();
  readonly #replayVotes = new Set<string>();
  readonly #rematchVotes = new Set<string>();
  #teamPicks: [string | null, string | null] = [null, null];
  #jobs: CommandJob[] = [];
  #teleports: { job: CommandJob; fighters: Fighter[] }[] = [];
  #kills: RoundView['kills'] = [];
  #lastEventAt = 0;
  #stallReported = false;
  #middle: Point = { x: 0, z: 0 };
  /** The drawn edge of the Arena, which counts instead of its radius. */
  #edge: Point[] | null = null;
  #lastWinner: TeamIndex = 0;
  #replaying = false;
  /** Kills and deaths when the current Round began. */
  #before = new Map<string, Pick<Fighter, 'kills' | 'deaths'>>();
  /** Set after a restart of the backend, until everybody is back. Nobody is punished for being away then. */
  #regroupBy: number | null = null;
  readonly #roundsToWin: number | null;
  #pausedUntil: number | null = null;

  constructor(
    input: {
      id: string;
      mode: Mode;
      ranked: boolean;
      friendly?: boolean;
      practice?: boolean;
      roundsToWin?: number | null | undefined;
      hostId?: string | null | undefined;
      fighters: FighterInput[];
      arenas: Arena[];
    },
    deps: MatchDeps,
  ) {
    this.id = input.id;
    this.mode = input.mode;
    this.ranked = input.ranked;
    this.friendly = input.friendly ?? false;
    this.practice = input.practice ?? false;
    this.#roundsToWin = input.roundsToWin ?? null;
    this.hostId = input.hostId ?? null;
    this.options = input.arenas;
    this.#deps = deps;
    this.startedAt = deps.now();
    this.endsAt = this.startedAt + deps.settings().acceptSeconds * 1000;
    const slots: [number, number] = [0, 0];
    this.fighters = input.fighters.map((fighter) => ({
      ...fighter,
      slot: slots[fighter.team]++,
      accepted: false,
      alive: true,
      inGame: true,
      connected: true,
      returnBy: null,
      forfeited: false,
      kills: 0,
      deaths: 0,
      diedAt: null,
      missedSnapshots: 0,
      teleportedAt: null,
      arrived: false,
      outsideSince: null,
      rescues: 0,
    }));
  }

  /** null when there is nothing to go on with: before everybody accepted, once it is over, and for Practice. */
  get kind(): MatchKind {
    if (this.ranked) return 'ranked';
    if (this.practice) return 'practice';
    if (this.hostId !== null) return 'private';
    if (this.friendly) return 'friendly';
    return this.purpose?.kind ?? 'casual';
  }

  save(): SavedMatch | null {
    if (this.over || this.phase === 'accept' || this.practice) return null;
    const { id, mode, ranked, friendly, startedAt, options, arena, score, round, rounds } = this;
    return {
      id, mode, ranked, friendly, startedAt, options, arena, score: [...score], round, rounds: [...rounds],
      lastWinner: this.#lastWinner,
      roundsToWin: this.#roundsToWin,
      hostId: this.hostId,
      paused: this.#pausedUntil !== null,
      fighters: this.fighters.map(({ playerId, robloxId, robloxName, card, team, slot, forfeited }) => ({
        playerId, robloxId, robloxName, card, team, slot, forfeited,
        ...(this.#before.get(playerId) ?? { kills: 0, deaths: 0 }),
      })),
    };
  }

  /** Goes on with a saved Match. It waits until everybody is back, then plays the interrupted Round again. */
  static restore(saved: SavedMatch, deps: MatchDeps): Match {
    const match = new Match({ ...saved, arenas: saved.options }, deps);
    match.startedAt = saved.startedAt;
    match.arena = saved.arena;
    match.score.splice(0, 2, ...saved.score);
    match.round = saved.round;
    match.rounds.push(...saved.rounds);
    match.#lastWinner = saved.lastWinner;
    match.#regroupBy = deps.now() + REGROUP_MS;
    match.phase = 'waiting';
    match.endsAt = null;
    if (saved.paused) match.#pausedUntil = match.#pauseEnds();
    for (const [i, fighter] of match.fighters.entries()) {
      const { slot, kills, deaths, forfeited } = saved.fighters[i]!;
      const away = { inGame: false, connected: false, returnBy: forfeited ? null : match.#regroupBy };
      Object.assign(fighter, { slot, kills, deaths, forfeited, accepted: true, alive: !forfeited, ...away });
      match.#before.set(fighter.playerId, { kills, deaths });
    }
    return match;
  }

  get roundsToWin(): number {
    return this.#roundsToWin ?? this.#deps.settings().roundsToWin;
  }
  get pausedUntil(): number | null {
    return this.over ? null : this.#pausedUntil;
  }
  get over(): boolean {
    return this.phase === 'finished' || this.phase === 'cancelled';
  }
  /** Players can be forgotten about once they closed the result or had time to read it. */
  get done(): boolean {
    if (this.phase === 'cancelled') return true;
    if (this.phase !== 'finished' || this.finishedAt === null) return false;
    const everyoneClosed = this.fighters.every((f) => this.closedBy.has(f.playerId) || !f.connected);
    return everyoneClosed || this.#deps.now() - this.finishedAt > rules.resultSeconds * 1000;
  }
  /** Arenas nobody else may be given yet. */
  get heldArenas(): string[] {
    if (this.over) return [];
    return this.arena ? [this.arena.id] : this.options.map((a) => a.id);
  }

  fighter(playerId: string): Fighter | undefined {
    return this.fighters.find((f) => f.playerId === playerId);
  }
  byRoblox(robloxId: string): Fighter | undefined {
    return this.fighters.find((f) => f.robloxId === robloxId);
  }
  team(team: TeamIndex): Fighter[] {
    return this.fighters.filter((f) => f.team === team);
  }
  #present(f: Fighter): boolean {
    return f.inGame && f.connected && !f.forfeited;
  }

  // -------------------------------------------------------------- player actions

  accept(playerId: string): void {
    const fighter = this.fighter(playerId);
    if (this.phase !== 'accept' || !fighter || fighter.accepted) return;
    fighter.accepted = true;
    if (this.fighters.every((f) => f.accepted)) {
      this.#startVote();
      // Anyone who accepted and then vanished gets the usual time to come back, counted from here.
      for (const f of this.fighters) this.#updateReturn(f);
    }
    this.#changed();
  }

  decline(playerId: string): void {
    if (this.phase === 'accept' && this.fighter(playerId)) this.#declined([playerId]);
  }

  vote(playerId: string, arenaId: string): void {
    if (this.phase !== 'vote' || !this.fighter(playerId)) return;
    if (!this.options.some((a) => a.id === arenaId)) return;
    // Deleting first keeps the map in voting order, which settles ties inside a team.
    this.#picks.delete(playerId);
    this.#picks.set(playerId, arenaId);
    if (this.fighters.every((f) => this.#picks.has(f.playerId))) {
      this.endsAt = Math.min(this.endsAt!, this.#deps.now() + 1_500);
    }
    this.#changed();
  }

  /** Replays the Round without points when most of each Team asks for it. */
  requestReplay(playerId: string): void {
    const fighter = this.fighter(playerId);
    if (this.phase !== 'live' || !fighter || fighter.forfeited) return;
    this.#replayVotes.add(playerId);
    const agreed = ([0, 1] as const).every((team) => {
      const voters = this.team(team).filter((f) => this.#present(f));
      return voters.filter((f) => this.#replayVotes.has(f.playerId)).length * 2 > voters.length;
    });
    if (agreed) this.replayRound();
    else this.#changed();
  }

  /** The player chose to give up. */
  surrender(playerId: string): void {
    const fighter = this.fighter(playerId);
    if (!fighter || fighter.forfeited || this.over || this.phase === 'accept') return;
    if (this.practice) this.#stop();
    else {
      this.#forfeit(fighter);
      this.#afterAbsence();
    }
    this.#changed();
  }

  close(playerId: string): void {
    if (!this.over || this.closedBy.has(playerId)) return;
    this.closedBy.add(playerId);
    // The others see at once that there is nobody left to play again.
    if (this.phase === 'finished') this.#changed();
  }

  /** The host of a Private Match starts the next one, so there is no vote for it. */
  get canRematch(): boolean {
    return this.hostId === null && this.phase === 'finished' && !this.done && this.closedBy.size === 0 && this.fighters.every((f) => this.#present(f));
  }
  /** Returns true once everyone wants to play the same Teams again. */
  voteRematch(playerId: string): boolean {
    if (!this.canRematch || !this.fighter(playerId) || this.#rematchVotes.has(playerId)) return false;
    this.#rematchVotes.add(playerId);
    this.#changed();
    return this.fighters.every((f) => this.#rematchVotes.has(f.playerId));
  }

  setConnected(playerId: string, connected: boolean): void {
    const fighter = this.fighter(playerId);
    if (!fighter || fighter.connected === connected) return;
    fighter.connected = connected;
    this.#updateReturn(fighter);
    this.#changed();
  }

  // -------------------------------------------------------------- the host of a Private Match

  giveTo(hostId: string): void {
    this.hostId = hostId;
    this.#changed();
  }

  /** Nothing in ER:LC can stop a fight, so a Round that is being fought ends first. */
  pause(): void {
    if (this.over || this.phase === 'accept' || this.phase === 'vote' || this.#pausedUntil !== null || this.#regroupBy !== null) return;
    this.#pausedUntil = this.#pauseEnds();
    if (this.phase === 'transition') {
      this.#deps.commands.cancel(this.id);
      this.#startTransition();
    }
    this.#changed();
  }
  resume(): void {
    if (this.#pausedUntil === null || this.over) return;
    this.#pausedUntil = null;
    // Leaving during the pause was free. From here on it counts again.
    for (const f of this.fighters) if (f.returnBy !== null) f.returnBy = this.#deps.now() + this.#deps.settings().returnSeconds * 1000;
    if (this.phase === 'waiting' && this.#bothTeamsHere()) this.#resume();
    this.#changed();
  }
  #pauseEnds(): number {
    return this.#deps.now() + this.#deps.settings().pauseMinutes * 60_000;
  }

  // -------------------------------------------------------------- staff actions, which the host has too

  replayRound(): void {
    if (this.phase !== 'live' && this.phase !== 'waiting') return;
    this.#replaying = true;
    this.#startTransition();
    this.#changed();
  }

  awardRound(team: TeamIndex): void {
    if (this.phase !== 'live') return;
    this.#endRound(team);
    this.#changed();
  }

  void(): void {
    if (this.over) return;
    if (this.phase === 'accept') this.#stop();
    else this.#finish(null, 'void');
    this.#changed();
  }

  decide(winner: TeamIndex): void {
    if (this.over || this.phase === 'accept') return;
    this.#finish(winner, 'admin');
    this.#changed();
  }

  // -------------------------------------------------------------- time

  tick(): void {
    const now = this.#deps.now();
    if (this.over) return;
    if (this.phase === 'accept') {
      if (now >= this.endsAt!) this.#declined(this.fighters.filter((f) => !f.accepted).map((f) => f.playerId));
      return;
    }
    if (this.phase === 'vote' && now >= this.endsAt!) {
      this.#drawArena();
      this.#startTransition();
      this.#changed();
      return;
    }
    // A paused Match has nothing to start once everybody is back, so only the pause counts from then on.
    if (this.#regroupBy !== null && this.#pausedUntil !== null && this.fighters.every((f) => f.forfeited || this.#present(f))) {
      this.#regroupBy = null;
      this.#changed();
    }
    if (this.#regroupBy !== null) {
      if (now >= this.#regroupBy) this.void();
      return;
    }
    const paused = this.#pausedUntil !== null && this.phase === 'waiting';
    if (paused) {
      if (now >= this.#pausedUntil!) this.resume();
      return;
    }
    const late = this.fighters.filter((f) => !f.forfeited && f.returnBy !== null && now >= f.returnBy);
    if (late.length > 0) {
      if (this.practice) this.#stop();
      else {
        for (const fighter of late) this.#forfeit(fighter);
        this.#afterAbsence();
      }
      this.#changed();
      if (this.over) return;
    }
    if (this.phase === 'transition') this.#runTransition(now);
    if (this.phase === 'live') {
      this.#settleRound();
      if (!this.practice && !this.#stallReported && now - this.#lastEventAt > rules.stallMinutes * 60_000) {
        this.#stallReported = true;
        this.#deps.onAlert(`No one has died for ${rules.stallMinutes} minutes. The round may be stuck.`, this);
      }
    }
  }

  // -------------------------------------------------------------- the game

  /** Returns true when the kill counted for this Match. */
  applyKill(kill: KillLog): boolean {
    const victim = this.byRoblox(kill.victim.id);
    if (this.phase !== 'live' || !victim || !victim.alive) return false;
    if (kill.timestamp * 1000 + 999 < this.liveSince! - CLOCK_SLACK_MS) return false;
    const killer = this.byRoblox(kill.killer.id);
    victim.alive = false;
    victim.diedAt = kill.timestamp;
    victim.deaths += 1;
    this.#lastEventAt = this.#deps.now();
    if (!killer) {
      this.#deps.onAlert(`${kill.killer.name} is not in this match but killed ${victim.robloxName}.`, this);
    }
    const counted = !!killer && killer.team !== victim.team;
    if (counted) {
      killer.kills += 1;
      this.#kills.push({ killerId: killer.playerId, victimId: victim.playerId });
    }
    this.#changed();
    return counted;
  }

  /** Called after the kills that came with the same snapshot were applied. */
  observe(snapshot: Snapshot): void {
    if (this.over) return;
    const listLooksBroken = snapshot.players.length === 0 && snapshot.currentPlayers > 0;
    if (listLooksBroken) return;
    let changed = this.phase === 'live' && this.#settleRound();
    for (const fighter of this.fighters) {
      if (fighter.forfeited) continue;
      const seen = snapshot.players.find((p) => p.id === fighter.robloxId);
      changed = this.#trackPresence(fighter, !!seen) || changed;
      if (this.phase === 'live' && seen?.location) {
        changed = this.#trackPosition(fighter, seen.location, snapshot.requestedAt) || changed;
      }
    }
    if (this.phase === 'live') this.#settleRound();
    if (this.phase === 'waiting' && this.#bothTeamsHere()) {
      this.#resume();
      changed = true;
    }
    if (changed) this.#changed();
  }

  #trackPresence(fighter: Fighter, seen: boolean): boolean {
    if (seen) {
      fighter.missedSnapshots = 0;
      if (fighter.inGame) return false;
      fighter.inGame = true;
      this.#updateReturn(fighter);
      return true;
    }
    fighter.missedSnapshots += 1;
    // One missing entry can be a glitch. Two in a row means the player left.
    if (!fighter.inGame || fighter.missedSnapshots < 2) return false;
    fighter.inGame = false;
    if (this.phase === 'live' && fighter.alive) this.#presumeDead(fighter);
    this.#updateReturn(fighter);
    return true;
  }

  #trackPosition(fighter: Fighter, at: Point, requestedAt: number): boolean {
    if (!fighter.alive || !this.arena) return false;
    // Positions are late, so ones requested right after a teleport may still show the old place.
    const settled = (fighter.teleportedAt ?? Number.POSITIVE_INFINITY) + this.#deps.settings().positionLagMs;
    if (requestedAt < settled) return false;
    // Reported places are late and not exact, so there is a strip around the edge that counts as neither.
    const [within, gone] = this.#edge
      ? [inside(at, this.#edge), !inside(at, this.#edge) && toEdge(at, this.#edge) > EDGE_STRIP]
      : [distance(at, this.#middle) <= this.arena.radius, distance(at, this.#middle) > this.arena.radius * 1.25];
    if (within) {
      const changed = fighter.outsideSince !== null;
      fighter.arrived = true;
      fighter.outsideSince = null;
      return changed;
    }
    if (!fighter.arrived) {
      // Moving someone who did arrive would be worse, so first see that positions are up to date at all.
      const othersArrived = this.fighters.some((f) => f !== fighter && f.arrived);
      if (othersArrived && requestedAt >= settled + RESCUE_AFTER_MS) this.#rescue(fighter);
      return false;
    }
    if (!gone) return false;
    if (fighter.outsideSince === null) {
      fighter.outsideSince = requestedAt;
      return true;
    }
    // ER:LC logs no kill for a fall. Someone who was here and is now far away has respawned.
    if (requestedAt - fighter.outsideSince >= rules.outsideSeconds * 1000) this.#presumeDead(fighter);
    return true;
  }

  /** The teleport did not take, usually because the player was still on the death screen. */
  #rescue(fighter: Fighter): void {
    if (fighter.rescues >= MAX_RESCUES) return;
    fighter.rescues += 1;
    if (fighter.rescues === MAX_RESCUES) {
      this.#deps.onAlert(`${fighter.robloxName} is not arriving in the arena.`, this);
    }
    fighter.teleportedAt = null;
    this.#teleport([fighter], `Bring ${fighter.robloxName} back to ${this.arena!.name}`);
    this.#trackTeleports();
  }

  #presumeDead(fighter: Fighter): void {
    fighter.alive = false;
    fighter.deaths += 1;
    fighter.diedAt = Math.floor(this.#deps.now() / 1000);
    this.#lastEventAt = this.#deps.now();
  }

  #updateReturn(fighter: Fighter): void {
    if (this.over || this.phase === 'accept' || fighter.forfeited) return;
    const here = fighter.inGame && fighter.connected;
    if (here) fighter.returnBy = null;
    else fighter.returnBy ??= this.#regroupBy ?? this.#deps.now() + this.#deps.settings().returnSeconds * 1000;
    if (here && this.phase === 'waiting' && this.#bothTeamsHere()) this.#resume();
  }

  #resume(): void {
    this.#regroupBy = null;
    if (this.arena) this.#startTransition();
    else this.#startVote();
  }

  #bothTeamsHere(): boolean {
    if (this.#pausedUntil !== null) return false;
    if (this.#regroupBy !== null && !this.fighters.every((f) => f.forfeited || this.#present(f))) return false;
    return ([0, 1] as const).every((team) => this.team(team).some((f) => this.#present(f)));
  }

  #settleRound(): boolean {
    this.#trackTeleports();
    const wipedAt = ([0, 1] as const).map((team) => {
      const members = this.team(team).filter((f) => !f.forfeited);
      return members.every((f) => !f.alive) ? Math.max(0, ...members.map((f) => f.diedAt ?? 0)) : null;
    });
    const [a, b] = [wipedAt[0]!, wipedAt[1]!];
    if (a === null && b === null) return false;
    // Both sides fell in the same second, which is as precise as the kill log gets.
    if (a === b) {
      this.#replaying = true;
      this.#startTransition();
    }
    // Otherwise the side that is still up wins, or the one that fell last.
    else if (a === null) this.#endRound(0);
    else if (b === null) this.#endRound(1);
    else this.#endRound(a < b ? 1 : 0);
    this.#changed();
    return true;
  }

  #endRound(winner: TeamIndex): void {
    const now = this.#deps.now();
    if (this.practice) {
      this.#lastWinner = winner;
      this.round += 1;
      this.#startTransition();
      return;
    }
    this.rounds.push({
      number: this.round,
      winner,
      durationMs: now - (this.liveSince ?? now),
      ...(this.#switched && { switched: true }),
      kills: this.#kills,
    });
    this.score[winner] += 1;
    this.#lastWinner = winner;
    if (this.score[winner] >= this.roundsToWin) {
      this.#finish(winner, 'score');
      return;
    }
    this.round += 1;
    this.#startTransition();
  }

  #afterAbsence(): void {
    if (this.over) return;
    const gone = ([0, 1] as const).filter((team) => this.team(team).every((f) => f.forfeited));
    if (gone.length === 2) this.#finish(null, 'void');
    else if (gone.length === 1) this.#finish(otherTeam(gone[0]!), 'forfeit');
    else if (this.phase === 'waiting' && this.#bothTeamsHere()) this.#resume();
  }

  #forfeit(fighter: Fighter): void {
    fighter.forfeited = true;
    fighter.alive = false;
    fighter.returnBy = null;
    fighter.diedAt ??= Math.floor(this.#deps.now() / 1000);
    this.#deps.onForfeit(this, fighter);
  }

  // -------------------------------------------------------------- phases

  #declined(playerIds: string[]): void {
    this.phase = 'cancelled';
    this.endsAt = null;
    this.#changed();
    this.#deps.onDeclined(this, playerIds);
  }

  #startVote(): void {
    if (this.options.length <= 1) {
      this.arena = this.options[0] ?? null;
      this.#startTransition();
      return;
    }
    this.phase = 'vote';
    this.endsAt = this.#deps.now() + this.#deps.settings().voteSeconds * 1000;
  }

  /** Each Team has one pick, and one of the two picks is drawn. */
  #drawArena(): void {
    const draw = <T>(list: readonly T[]): T => list[Math.floor(this.#deps.random() * list.length)]!;
    const pickOf = (team: TeamIndex): string => {
      const votes = [...this.#picks].filter(([id]) => this.fighter(id)!.team === team).map(([, arena]) => arena);
      if (votes.length === 0) return draw(this.options).id;
      const count = (arena: string) => votes.filter((v) => v === arena).length;
      return votes.reduce((best, arena) => (count(arena) > count(best) ? arena : best));
    };
    this.#teamPicks = [pickOf(0), pickOf(1)];
    const chosen = draw(this.#teamPicks);
    this.arena = this.options.find((a) => a.id === chosen) ?? null;
  }

  #startTransition(): void {
    if (!this.arena) return this.#finish(null, 'void');
    this.#before = new Map(this.fighters.map((f) => [f.playerId, { kills: f.kills, deaths: f.deaths }]));
    if (!this.#bothTeamsHere()) {
      // The pause is counted from when the fight really stopped.
      if (this.#pausedUntil !== null && this.phase === 'live') this.#pausedUntil = this.#pauseEnds();
      this.phase = 'waiting';
      this.endsAt = null;
      this.blackoutAt = null;
      this.liveSince = null;
      return;
    }
    const { settings, commands } = this.#deps;
    const { mapSize } = settings();
    commands.cancel(this.id);
    this.phase = 'transition';
    this.liveSince = null;
    this.#replayVotes.clear();
    this.#kills = [];
    this.#middle = centre(this.arena.spawns.flat().map((p) => toPoint(p, mapSize)));
    this.#edge = boundaryOf(this.arena, mapSize);

    const multi = settings().multiTarget === true;
    const here = this.fighters.filter((f) => this.#present(f));
    // The fallen come back at full health, so without group commands only survivors cost a refresh.
    const toRefresh = multi || this.round === 1 ? here : here.filter((f) => f.alive);
    this.#jobs = commands.add(
      ...refreshPlan(toRefresh.map((f) => f.robloxName), multi).map((command) => ({
        command,
        label: `Refresh for round ${this.round}`,
        priority: PRIORITY.round,
        owner: this.id,
        group: multi ? { kind: 'refresh', names: toRefresh.map((f) => f.robloxName), build: refresh } : null,
      })),
    );
    this.#teleports = [];
    for (const fighter of this.fighters) {
      Object.assign(fighter, {
        alive: true,
        diedAt: null,
        teleportedAt: null,
        arrived: false,
        outsideSince: null,
        rescues: 0,
      });
    }
    // The Team that just lost goes last, which leaves its players the most time to respawn.
    for (const team of [this.#lastWinner, otherTeam(this.#lastWinner)]) {
      const members = here.filter((f) => f.team === team);
      const label = `Round ${this.round}: team ${team + 1} to ${this.arena.name}`;
      if (multi && !this.arena.apart) this.#teleport(members, label);
      else for (const member of members) this.#teleport([member], label);
    }
    this.endsAt = null;
    this.#schedule(this.#deps.now());
  }

  get #switched(): boolean {
    return !!this.arena && sidesSwitched(this.arena, this.round);
  }

  #teleport(fighters: Fighter[], label: string): void {
    if (fighters.length === 0 || !this.arena) return;
    const travellers = fighters.map((f) => {
      const spots = this.arena!.spawns[this.#switched ? otherTeam(f.team) : f.team];
      return { name: f.robloxName, to: spots[f.slot] ?? spots[0]! };
    });
    const [command] = teleportPlan(travellers, true);
    const [job] = this.#deps.commands.add({ command: command!, label, priority: PRIORITY.round, owner: this.id });
    this.#jobs.push(job!);
    this.#teleports.push({ job: job!, fighters });
  }

  #trackTeleports(): void {
    for (const { job, fighters } of this.#teleports) {
      if (job.state !== 'sent') continue;
      for (const f of fighters) if (f.teleportedAt === null) f.teleportedAt = job.sentAt;
    }
  }

  /** Works out when the fight can start from where our commands are in the line. */
  #schedule(now: number): boolean {
    const { settings, commands } = this.#deps;
    const { countdownSeconds, settleSeconds } = settings();
    const last = Math.max(...this.#jobs.map((job) => commands.expectedAt(job)));
    const liveAt = Math.max(last + settleSeconds * 1000, this.endsAt === null ? now + countdownSeconds * 1000 : 0);
    const later = this.endsAt !== null && liveAt > this.endsAt + 200;
    // Other matches may need less than expected. Starting sooner is fine until the countdown is on screen.
    const sooner =
      this.endsAt !== null && liveAt < this.endsAt - 200 && liveAt - now > (countdownSeconds + 1) * 1000;
    if (this.endsAt === null || later || sooner) {
      this.endsAt = liveAt;
      const firstMove = Math.min(...this.#teleports.map(({ job }) => commands.expectedAt(job)));
      const wanted = Math.min(firstMove - 400, liveAt - countdownSeconds * 1000);
      this.blackoutAt = Math.max(now, this.blackoutAt !== null && this.blackoutAt <= now ? 0 : wanted);
      return true;
    }
    return false;
  }

  #runTransition(now: number): void {
    if (this.#jobs.some((job) => job.state === 'failed')) {
      const broken = this.#jobs.find((job) => job.state === 'failed')!;
      this.#deps.onAlert(`Match stopped: ER:LC did not accept "${broken.command}" (${broken.detail})`, this);
      this.#finish(null, 'void');
      this.#changed();
      return;
    }
    const waiting = this.#jobs.some((job) => job.state === 'waiting' || job.state === 'sending');
    if (this.#schedule(now)) this.#changed();
    if (waiting || now < this.endsAt!) return;
    if (!this.#bothTeamsHere()) {
      this.#startTransition();
      this.#changed();
      return;
    }
    this.phase = 'live';
    this.#replaying = false;
    this.liveSince = now;
    this.endsAt = null;
    this.blackoutAt = null;
    this.#lastEventAt = now;
    this.#stallReported = false;
    this.#trackTeleports();
    for (const fighter of this.fighters) {
      if (this.#present(fighter)) continue;
      fighter.alive = false;
      fighter.diedAt = Math.floor(now / 1000);
    }
    this.#changed();
  }

  /** Ends without a result. */
  #stop(): void {
    this.phase = 'cancelled';
    this.endsAt = null;
    this.blackoutAt = null;
    this.#deps.commands.cancel(this.id);
    this.#sendHome();
  }

  #finish(winner: TeamIndex | null, reason: FinishReason): void {
    if (this.practice) return this.#stop();
    this.phase = 'finished';
    this.finishedAt = this.#deps.now();
    this.endsAt = null;
    this.blackoutAt = null;
    this.winner = winner;
    this.#deps.commands.cancel(this.id);
    this.#deps.onFinish(this, winner, reason);
    this.#sendHome();
  }

  #sendHome(): void {
    const { hub, multiTarget } = this.#deps.settings();
    const here = this.fighters.filter((f) => this.#present(f) && f.inGame);
    if (!hub || here.length === 0 || !this.arena) return;
    const multi = multiTarget === true;
    const travellers = here.map((f) => ({ name: f.robloxName, to: hub }));
    this.#deps.commands.add(
      ...teleportPlan(travellers, multi).map((command) => ({
        command,
        label: 'Back to the hub after a match',
        priority: PRIORITY.match,
      })),
    );
  }

  #changed(): void {
    this.#deps.onChange(this);
  }

  view(yourTeam: TeamIndex): MatchView {
    const card = (a: Arena): ArenaCard => ({ id: a.id, name: a.name, imageUrl: a.imageUrl });
    const voting = this.phase === 'vote' || (this.phase === 'transition' && this.round === 1 && this.#picks.size > 0);
    return {
      id: this.id,
      mode: this.mode,
      kind: this.kind,
      ranked: this.ranked,
      phase: this.phase,
      yourTeam,
      roundsToWin: this.roundsToWin,
      round: this.round,
      score: [...this.score],
      players: this.fighters.map((f) => ({
        ...f.card,
        team: f.team,
        accepted: f.accepted,
        alive: f.alive,
        present: this.#present(f),
        forfeited: f.forfeited,
        outside: f.alive && f.outsideSince !== null,
        kills: f.kills,
        deaths: f.deaths,
        returnBy: f.returnBy,
      })),
      rounds: this.rounds,
      arena: this.arena ? card(this.arena) : null,
      vote: voting
        ? { options: this.options.map(card), picks: Object.fromEntries(this.#picks), teamPicks: this.#teamPicks }
        : null,
      endsAt: this.endsAt,
      blackoutAt: this.blackoutAt,
      liveSince: this.liveSince,
      countdownSeconds: this.#deps.settings().countdownSeconds,
      resuming: this.#regroupBy !== null && !this.over,
      replaying: this.#replaying,
      replayVotes: [...this.#replayVotes],
      rematchVotes: this.canRematch ? [...this.#rematchVotes] : null,
      friendly: this.friendly,
      practice: this.practice,
      hostId: this.hostId,
      pausedUntil: this.pausedUntil,
      result: this.result,
    };
  }
}

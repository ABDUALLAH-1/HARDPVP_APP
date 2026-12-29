import { randomInt } from 'node:crypto';
import { rules, teamSize, type Arena, type ArenaCard, type Mode, type PartyMember, type PlayerCard, type PrivateInvite, type PrivateMatchView, type TeamIndex } from '@hardpvp/shared';
import type { Match } from '../engine/match.ts';
import type { Arranged } from '../engine/director.ts';
import { UserError } from './errors.ts';

/** Without letters and digits that look alike, because people read a code out loud. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = (): string => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

export interface PrivateMatch {
  code: string;
  hostId: string;
  mode: Mode;
  arenaId: string | null;
  roundsToWin: number;
  /** null for somebody who has not chosen a Team, and so does not play. */
  members: Map<string, TeamIndex | null>;
  invites: Map<string, { from: string; at: number }>;
  /** They need an invite to come back. */
  removed: Set<string>;
  /** Asked for, and waiting for its Arena. */
  waiting: Arranged | null;
  running: Match | null;
}

interface Deps {
  now: () => number;
  /** Arenas that can be played in that Mode. */
  arenas: (mode: Mode) => Arena[];
  /** Whoever invited somebody who blocked them is not told. */
  blocks: (playerId: string, other: string) => boolean;
  member: (playerId: string) => PartyMember | null;
  /** Takes back a start that is still waiting. */
  callOff: (match: Arranged) => void;
  onChange: (playerIds: string[]) => void;
}

/**
 * The rooms where Players meet for a Private Match. The host chooses the Arena and runs the Match, and everybody
 * chooses their own Team. They live in memory: after a restart a running Match goes on, but its room is gone.
 */
export class PrivateMatches {
  readonly #rooms = new Map<string, PrivateMatch>();
  readonly #away = new Map<string, number>();
  readonly #d: Deps;

  constructor(deps: Deps) {
    this.#d = deps;
  }

  of(playerId: string): PrivateMatch | null {
    for (const room of this.#rooms.values()) if (room.members.has(playerId)) return room;
    return null;
  }

  view(playerId: string): PrivateMatchView | null {
    const room = this.of(playerId);
    if (!room) return null;
    const { code, hostId, mode, roundsToWin, waiting, running } = room;
    return {
      code, hostId, mode, roundsToWin,
      maxRounds: rules.privateRounds,
      arenaId: this.#arena(room)?.id ?? null,
      arenas: this.#d.arenas(mode).map(({ id, name, imageUrl }): ArenaCard => ({ id, name, imageUrl })),
      members: [...room.members].flatMap(([id, team]) => {
        const member = this.#d.member(id);
        return member ? [{ ...member, team }] : [];
      }),
      invited: [...room.invites.keys()].flatMap((id) => this.#d.member(id) ?? []),
      starting: waiting !== null,
      running: running && { phase: running.phase, round: running.round, score: [...running.score], pausedUntil: running.pausedUntil },
    };
  }

  invitesFor(playerId: string): PrivateInvite[] {
    return [...this.#rooms.values()].flatMap(({ code, mode, invites }) => {
      const invite = invites.get(playerId);
      const from: PlayerCard | null = invite && !this.#d.blocks(playerId, invite.from) ? this.#d.member(invite.from) : null;
      return invite && from ? [{ code, mode, from, at: invite.at }] : [];
    });
  }

  open(playerId: string, mode: Mode): void {
    this.leave(playerId);
    let code = newCode();
    while (this.#rooms.has(code)) code = newCode();
    this.#rooms.set(code, {
      code, mode,
      hostId: playerId,
      arenaId: null,
      roundsToWin: Math.min(rules.roundsToWin, rules.privateRounds),
      members: new Map([[playerId, null]]),
      invites: new Map(),
      removed: new Set(),
      waiting: null,
      running: null,
    });
    this.#d.onChange([playerId]);
  }

  /** With the code, or with an invite, which carries the code. */
  join(playerId: string, written: string): void {
    const room = this.#rooms.get(written.trim().toUpperCase());
    if (room?.members.has(playerId)) return;
    const invited = room?.invites.has(playerId);
    // Somebody the host blocked or removed learns no more than somebody with a wrong code.
    if (!room || this.#d.blocks(room.hostId, playerId) || (room.removed.has(playerId) && !invited)) {
      throw new UserError('private_gone', 'There is no private match with that code.');
    }
    if (room.members.size >= rules.privateSize) throw new UserError('private_full', 'That private match is full.');
    this.leave(playerId);
    room.invites.delete(playerId);
    room.removed.delete(playerId);
    room.members.set(playerId, null);
    this.#changed(room);
  }

  invite(from: string, to: string): void {
    if (from === to) throw new UserError('private_self', 'You cannot invite yourself.');
    const room = this.#mine(from);
    if (room.members.has(to)) throw new UserError('private_member', 'They are already in your private match.');
    if (room.removed.has(to) && from !== room.hostId) throw new UserError('private_host', 'Only the host can do that.');
    if (room.members.size + room.invites.size >= rules.privateSize) throw new UserError('private_full', 'That private match is full.');
    room.invites.set(to, { from, at: this.#d.now() });
    this.#changed(room, to);
  }

  decline(playerId: string, code: string): void {
    const room = this.#rooms.get(code);
    if (room?.invites.delete(playerId)) this.#changed(room, playerId);
  }

  leave(playerId: string): void {
    const room = this.of(playerId);
    if (!room) return;
    // Only somebody who was about to play stops the start.
    if (room.members.get(playerId) !== null) this.#callOff(room);
    room.members.delete(playerId);
    const [next] = room.members.keys();
    if (next === undefined) {
      this.#rooms.delete(room.code);
      this.#d.onChange([playerId, ...room.invites.keys()]);
      return;
    }
    if (room.hostId === playerId) {
      room.hostId = next;
      room.running?.giveTo(next);
    }
    this.#changed(room, playerId);
  }

  /** Removes a member or takes back an invite. */
  kick(hostId: string, playerId: string): void {
    const room = this.#hosted(hostId);
    if (playerId === hostId) return;
    if (room.invites.delete(playerId)) return this.#changed(room, playerId);
    if (!room.members.has(playerId)) return;
    room.removed.add(playerId);
    this.leave(playerId);
  }

  pick(playerId: string, team: TeamIndex | null): void {
    const room = this.#mine(playerId);
    if (room.members.get(playerId) === team) return;
    if (team !== null && this.#team(room, team).length >= teamSize(room.mode)) throw new UserError('private_team', 'That team is full.');
    this.#callOff(room);
    room.members.set(playerId, team);
    this.#changed(room);
  }

  set(hostId: string, change: { mode?: Mode | undefined; arenaId?: string | undefined; roundsToWin?: number | undefined }): void {
    const room = this.#hosted(hostId);
    const mode = change.mode ?? room.mode;
    if (change.arenaId !== undefined && !this.#d.arenas(mode).some((a) => a.id === change.arenaId)) {
      throw new UserError('private_arena', 'That map cannot be played right now.');
    }
    this.#callOff(room);
    room.mode = mode;
    room.arenaId = change.arenaId ?? room.arenaId;
    room.roundsToWin = Math.min(change.roundsToWin ?? room.roundsToWin, rules.privateRounds);
    // Whoever chose last loses the seat in a smaller Mode.
    for (const team of [0, 1] as const) for (const id of this.#team(room, team).slice(teamSize(mode))) room.members.set(id, null);
    this.#changed(room);
  }

  /** What the host wants to play now. Throws while something is missing. */
  ready(hostId: string): { room: PrivateMatch; arena: Arena; teams: [string[], string[]] } {
    const room = this.#hosted(hostId);
    if (room.waiting || room.running) throw new UserError('private_running', 'This private match has already started.');
    const arena = this.#arena(room);
    if (!arena) throw new UserError('no_arena', 'There is no map ready for that mode yet.');
    const teams: [string[], string[]] = [this.#team(room, 0), this.#team(room, 1)];
    if (teams.some((team) => team.length === 0)) throw new UserError('private_teams', 'Both teams need at least one player.');
    return { room, arena, teams };
  }

  starting(room: PrivateMatch, match: Arranged): void {
    room.waiting = match;
    this.#changed(room);
  }
  started(room: PrivateMatch, match: Match): void {
    room.waiting = null;
    room.running = match;
    // Hosting may have passed on while it waited.
    if (match.hostId !== room.hostId) match.giveTo(room.hostId);
    this.#changed(room);
  }
  dropped(room: PrivateMatch): void {
    room.waiting = null;
    room.running = null;
    this.#changed(room);
  }
  /** Something about a running Match changed. */
  heard(match: Match): void {
    for (const room of this.#rooms.values()) {
      if (room.running !== match) continue;
      if (match.over) room.running = null;
      this.#changed(room);
    }
  }

  setAway(playerId: string, away: boolean): void {
    if (away) this.#away.set(playerId, this.#d.now());
    else this.#away.delete(playerId);
  }

  tick(): void {
    const now = this.#d.now();
    for (const [playerId, since] of this.#away) {
      if (now - since < rules.awaySeconds * 1000) continue;
      this.#away.delete(playerId);
      this.leave(playerId);
    }
    for (const room of this.#rooms.values()) {
      for (const [playerId, { at }] of room.invites) {
        if (now - at < rules.inviteSeconds * 1000) continue;
        room.invites.delete(playerId);
        this.#changed(room, playerId);
      }
    }
  }

  #mine(playerId: string): PrivateMatch {
    const room = this.of(playerId);
    if (!room) throw new UserError('private_none', 'You are not in a private match.');
    return room;
  }
  #hosted(playerId: string): PrivateMatch {
    const room = this.#mine(playerId);
    if (room.hostId !== playerId) throw new UserError('private_host', 'Only the host can do that.');
    return room;
  }
  #team(room: PrivateMatch, team: TeamIndex): string[] {
    return [...room.members].filter(([, t]) => t === team).map(([id]) => id);
  }
  /** The chosen one, or the first when staff took that one away since. */
  #arena(room: PrivateMatch): Arena | null {
    const arenas = this.#d.arenas(room.mode);
    return arenas.find((a) => a.id === room.arenaId) ?? arenas[0] ?? null;
  }
  #callOff(room: PrivateMatch): void {
    if (!room.waiting) return;
    this.#d.callOff(room.waiting);
    room.waiting = null;
  }
  #changed(room: PrivateMatch, ...others: string[]): void {
    this.#d.onChange([...room.members.keys(), ...others]);
  }
}

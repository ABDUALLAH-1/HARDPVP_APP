import { rules } from '@hardpvp/shared';
import type { PlayerRef, Snapshot } from '../erlc/client.ts';

export interface MovesDeps {
  now: () => number;
  /** Somebody whose moves say nothing, such as staff and Players in a Match. */
  excused: (robloxId: string) => boolean;
  onImpossible: (player: PlayerRef, times: number, minutes: number) => void;
}
interface Spot {
  x: number;
  z: number;
}
interface Trail extends Spot {
  at: number;
  team: string;
  landed: (Spot & { at: number })[];
}

/** After a death, a new team or a command, somebody can be anywhere for a while. */
const QUIET_MS = 60_000;
/** Landings this close are the same place. Whoever falls off a roof again and again comes back at the same hospital. */
const SAME_PLACE = 150;
/** Commands that never move anybody. After any other one nobody is judged for a while, because its names can be short or "all". */
const HARMLESS = /^:?(pm|m|h|kick|ban|unban|mod|admin|helper|unmod|unadmin|log|logs|weather|time|prty|priority|pt|peacetimer|wanted|unwanted|view|heal)\b/i;

/** Notices teleporting and flying. Positions come late and falls are never reported, so one jump means nothing. */
export class Moves {
  readonly #d: MovesDeps;
  readonly #trails = new Map<string, Trail>();
  readonly #quiet = new Map<string, number>();
  #allQuiet = 0;

  constructor(deps: MovesDeps) {
    this.#d = deps;
  }

  commanded(command: string): void {
    if (!HARMLESS.test(command)) this.#allQuiet = this.#d.now() + QUIET_MS;
  }

  onSnapshot({ players, kills, commands, requestedAt: at }: Snapshot): void {
    for (const { timestamp, command } of commands) {
      if (!HARMLESS.test(command)) this.#allQuiet = Math.max(this.#allQuiet, timestamp * 1000 + QUIET_MS);
    }
    for (const { timestamp, victim } of kills) this.#quiet.set(victim.id, Math.max(this.#quiet.get(victim.id) ?? 0, timestamp * 1000 + QUIET_MS));
    const here = new Set(players.map((p) => p.id));
    for (const id of this.#trails.keys()) if (!here.has(id)) this.#trails.delete(id);
    for (const [id, until] of this.#quiet) if (until < at) this.#quiet.delete(id);

    for (const { id, name, team, location } of players) {
      const last = this.#trails.get(id);
      if (!location) {
        this.#trails.delete(id);
        continue;
      }
      const { x, z } = location;
      const since = at - rules.moveMinutes * 60_000;
      const next: Trail = { x, z, at, team, landed: last?.landed.filter((l) => l.at > since) ?? [] };
      this.#trails.set(id, next);
      if (!last || last.team !== team || this.#d.excused(id)) {
        this.#quiet.set(id, at + QUIET_MS);
        continue;
      }
      if (this.#allQuiet > at || (this.#quiet.get(id) ?? 0) > at) continue;
      const far = Math.hypot(x - last.x, z - last.z);
      // The older position can be older than we know.
      const seconds = (at - last.at + rules.positionLagMs) / 1000;
      if (far < rules.moveDistance || far / seconds < rules.moveSpeed) continue;
      if (next.landed.some((l) => Math.hypot(l.x - x, l.z - z) < SAME_PLACE)) continue;
      next.landed.push({ x, z, at });
      if (next.landed.length < rules.moveTimes) continue;
      this.#d.onImpossible({ id, name }, next.landed.length, rules.moveMinutes);
      next.landed = [];
    }
  }
}

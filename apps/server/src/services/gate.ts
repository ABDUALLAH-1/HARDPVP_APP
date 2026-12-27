import { rules, type Settings } from '@hardpvp/shared';
import type { Snapshot } from '../erlc/client.ts';
import { PRIORITY, type CommandQueue } from '../erlc/command-queue.ts';
import { kick, privateMessage } from '../erlc/commands.ts';

export interface GateDeps {
  now: () => number;
  commands: CommandQueue;
  settings: () => Settings;
  site: string;
  isStaff: (robloxId: string) => boolean;
  hasApp: (robloxId: string) => boolean;
  /** Which of these players are banned from HARDPVP. */
  findBanned: (robloxIds: string[]) => Promise<string[]>;
}

const warnAfterMs = () => rules.appWarnSeconds * 1000;
/** How long to wait for a kick to show before trying again. */
const REPEAT_MS = 60_000;

/** Keeps out players without the app and players who are banned. */
export class Gate {
  readonly #deps: GateDeps;
  readonly #withoutApp = new Map<string, { since: number; warned: boolean }>();
  readonly #kicked = new Map<string, number>();
  readonly #banned = new Set<string>();
  #known = new Set<string>();

  constructor(deps: GateDeps) {
    this.#deps = deps;
  }

  kickAt(robloxId: string): number | null {
    const entry = this.#withoutApp.get(robloxId);
    return entry ? entry.since + this.#deps.settings().requireAppSeconds * 1000 : null;
  }
  ban(robloxId: string): void {
    this.#banned.add(robloxId);
  }
  unban(robloxId: string): void {
    this.#banned.delete(robloxId);
  }

  onSnapshot(snapshot: Snapshot): void {
    const { now, settings, isStaff, hasApp } = this.#deps;
    const { requireApp, requireAppSeconds } = settings();
    const at = now();
    const here = new Set(snapshot.players.map((p) => p.id));

    const arrived = [...here].filter((id) => !this.#known.has(id));
    this.#known = here;
    if (arrived.length > 0) {
      this.#deps.findBanned(arrived).then(
        (ids) => ids.forEach((id) => this.#banned.add(id)),
        () => arrived.forEach((id) => this.#known.delete(id)),
      );
    }
    for (const id of this.#withoutApp.keys()) if (!here.has(id)) this.#withoutApp.delete(id);
    for (const id of this.#kicked.keys()) if (!here.has(id)) this.#kicked.delete(id);

    for (const player of snapshot.players) {
      if (isStaff(player.id)) {
        this.#withoutApp.delete(player.id);
        continue;
      }
      if (this.#banned.has(player.id)) {
        this.#kick(player, 'You are banned from HARDPVP.');
        continue;
      }
      if (!requireApp || hasApp(player.id)) {
        this.#withoutApp.delete(player.id);
        continue;
      }
      const entry = this.#withoutApp.get(player.id) ?? { since: at, warned: false };
      this.#withoutApp.set(player.id, entry);
      if (!entry.warned && at - entry.since >= warnAfterMs()) {
        entry.warned = true;
        this.#add(() =>
          privateMessage(player.name, `HARDPVP needs its app. Get it at ${this.#deps.site} and open it, or you will be removed.`),
          `Tell ${player.name} to open the app`,
          PRIORITY.notice,
        );
      }
      if (at - entry.since >= requireAppSeconds * 1000) {
        this.#kick(player, `Open the HARDPVP app to play here: ${this.#deps.site}`);
      }
    }
  }

  #kick(player: { id: string; name: string }, reason: string): void {
    const last = this.#kicked.get(player.id);
    if (last !== undefined && this.#deps.now() - last < REPEAT_MS) return;
    this.#kicked.set(player.id, this.#deps.now());
    this.#add(() => kick(player.name, reason), `Kick ${player.name}`, PRIORITY.kick);
  }

  #add(build: () => string, label: string, priority: number): void {
    try {
      this.#deps.commands.add({ command: build(), label, priority });
    } catch {
      // A name the game's commands cannot address. Nothing useful can be sent.
    }
  }
}

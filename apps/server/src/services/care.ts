import type { Settings } from '@hardpvp/shared';
import type { PlayerRef, Snapshot } from '../erlc/client.ts';
import { PRIORITY, type CommandQueue } from '../erlc/command-queue.ts';
import { CROWDS, hint, kick, privateMessage, time, weather } from '../erlc/commands.ts';

export interface CareDeps {
  now: () => number;
  commands: CommandQueue;
  settings: () => Settings;
  isStaff: (robloxId: string) => boolean;
  /** The Discord roles of a player, or null when nobody can say right now. */
  rolesOf: (robloxId: string) => readonly string[] | null;
  teamBan: (robloxId: string, team: string) => boolean;
}

/** How long to wait for a kick to show before trying again. */
const REPEAT_MS = 60_000;

/** Looks after the Game Server by itself: reminders, time and weather, and who may use which ER:LC team or vehicle. */
export class Care {
  readonly #d: CareDeps;
  /** Who was told to stop using something, and since when. */
  readonly #told = new Map<string, { what: string; at: number }>();
  readonly #kicked = new Map<string, number>();
  readonly #reminded = new Map<string, number>();
  #skyAt = 0;
  #sky = '';

  constructor(deps: CareDeps) {
    this.#d = deps;
  }

  onSnapshot({ players, vehicles }: Snapshot): void {
    const { now, settings, isStaff } = this.#d;
    const { nameFilter, limitSeconds } = settings();
    const here = new Set(players.map((p) => p.id));
    for (const map of [this.#told, this.#kicked]) for (const id of map.keys()) if (!here.has(id)) map.delete(id);
    const driven = new Map<string, string[]>();
    for (const { name, owner } of vehicles) driven.set(owner.toLowerCase(), [...(driven.get(owner.toLowerCase()) ?? []), name]);

    for (const player of players) {
      if (isStaff(player.id)) continue;
      if (nameFilter && CROWDS.has(player.name.toLowerCase())) {
        this.#kick(player, 'Your username cannot be used here, because game commands take it for everybody.');
        continue;
      }
      const what = this.#notFor(player, player.team, driven.get(player.name.toLowerCase()) ?? []);
      const told = this.#told.get(player.id);
      if (!what) {
        this.#told.delete(player.id);
      } else if (told?.what !== what) {
        this.#told.set(player.id, { what, at: now() });
        this.#add(() => privateMessage(player.name, `You cannot use ${what} here. Stop within ${limitSeconds} seconds or you will be removed.`), `Tell ${player.name} to leave ${what}`, PRIORITY.notice);
      } else if (now() - told.at >= limitSeconds * 1000) {
        this.#kick(player, `You cannot use ${what} here.`);
      }
    }
  }

  /** What they use although it is not for them. */
  #notFor({ id }: PlayerRef, team: string, vehicles: readonly string[]): string | null {
    if (this.#d.teamBan(id, team)) return team;
    const roles = this.#d.rolesOf(id);
    // While RockHard Bot is silent nobody knows who may use what, and nobody is removed for that.
    if (!roles) return null;
    const limit = this.#d.settings().limits.find(
      ({ kind, name, roles: needed }) =>
        (kind === 'team' ? team.toLowerCase() === name.toLowerCase() : vehicles.some((v) => v.toLowerCase().includes(name.toLowerCase()))) &&
        !needed.some((role) => roles.includes(role)),
    );
    return limit?.name ?? null;
  }

  /** Only while somebody is there to see it. */
  tick(playersInServer: number): void {
    if (playersInServer === 0) return;
    const { now, settings } = this.#d;
    const { reminders, gameTime, gameWeather, skyMinutes } = settings();
    for (const text of this.#reminded.keys()) if (!reminders.some((r) => r.text === text)) this.#reminded.delete(text);
    for (const { text, minutes } of reminders) {
      const last = this.#reminded.get(text);
      if (last !== undefined && now() - last < minutes * 60_000) continue;
      this.#reminded.set(text, now());
      // A new reminder starts counting now, or every restart would send all of them at once.
      if (last !== undefined) this.#add(() => hint(text), 'Reminder', PRIORITY.notice);
    }
    const sky = `${gameTime}:${gameWeather}`;
    if (sky === this.#sky && now() - this.#skyAt < skyMinutes * 60_000) return;
    this.#sky = sky;
    this.#skyAt = now();
    if (gameTime !== null) this.#add(() => time(gameTime), 'Set the time', PRIORITY.notice);
    if (gameWeather !== null) this.#add(() => weather(gameWeather), 'Set the weather', PRIORITY.notice);
  }

  #kick(player: PlayerRef, reason: string): void {
    const last = this.#kicked.get(player.id);
    if (last !== undefined && this.#d.now() - last < REPEAT_MS) return;
    this.#kicked.set(player.id, this.#d.now());
    this.#add(() => kick(player.name, reason), `Kick ${player.name}`, PRIORITY.kick);
  }
  #add(build: () => string, label: string, priority: number): void {
    try {
      this.#d.commands.add({ command: build(), label, priority });
    } catch {
      // A name the game's commands cannot address. Nothing useful can be sent.
    }
  }
}

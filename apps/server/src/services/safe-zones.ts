import { randomUUID } from 'node:crypto';
import { inside, type Point, type SafeZone, type SafeZoneInput, type Settings, type ZoneAction, type ZoneNotice } from '@hardpvp/shared';
import type { Store } from '../db/store.ts';
import type { KillLog, PlayerRef, Snapshot } from '../erlc/client.ts';
import type { Desk } from './desk.ts';
import { UserError } from './errors.ts';

const DAY = 86_400_000;

export interface SafeZonesDeps {
  now: () => number;
  store: Store;
  settings: () => Settings;
  desk: Desk;
  isStaff: (robloxId: string) => boolean;
  /** They are in a Match, where the Arena decides. */
  isBusy: (robloxId: string) => boolean;
  /** What the overlay shows, when they have one. */
  show: (robloxId: string, zone: ZoneNotice | null) => void;
  /** Tells them in the game too, because not everybody has the overlay. */
  tell: (player: PlayerRef, text: string) => void;
  punish: (player: PlayerRef, action: Exclude<ZoneAction, 'warn'>, reason: string) => void;
}

/** Places where nobody may kill. ER:LC reports kills and no shots, so a shot that kills nobody goes unseen. */
export class SafeZones {
  readonly #d: SafeZonesDeps;
  zones: SafeZone[] = [];
  /** In which Safe Zone everybody was when ER:LC last said. */
  #where = new Map<string, SafeZone>();
  /** When somebody killed in a Safe Zone in the last day. */
  readonly #kills = new Map<string, number[]>();

  constructor(deps: SafeZonesDeps) {
    this.#d = deps;
  }

  async open(): Promise<void> {
    const docs = await this.#d.store.safeZones.find().sort({ name: 1 }).toArray();
    this.zones = docs.map(({ _id, ...zone }) => ({ id: _id, ...zone }));
  }
  async save(id: string | null, zone: SafeZoneInput): Promise<string> {
    const _id = id ?? randomUUID();
    const result = await this.#d.store.safeZones.replaceOne({ _id }, zone, { upsert: id === null });
    if (result.matchedCount + result.upsertedCount === 0) throw new UserError('gone', 'That Safe Zone is not there any more.', 404);
    await this.open();
    return _id;
  }
  async remove(id: string): Promise<string> {
    const doc = await this.#d.store.safeZones.findOneAndDelete({ _id: id });
    if (!doc) throw new UserError('gone', 'That Safe Zone is not there any more.', 404);
    await this.open();
    return doc.name;
  }

  at(point: Point): SafeZone | null {
    return this.zones.find((zone) => zone.on && zone.areas.some((area) => inside(point, area))) ?? null;
  }

  of(robloxId: string): ZoneNotice | null {
    const zone = this.#where.get(robloxId);
    return zone ? { name: zone.name, inside: true, kill: null } : null;
  }

  onSnapshot({ players }: Snapshot): void {
    const before = this.#where;
    this.#where = new Map();
    for (const { id, location } of players) {
      const zone = this.#d.isBusy(id) ? null : location ? this.at(location) : (before.get(id) ?? null);
      if (zone) this.#where.set(id, zone);
      if (zone?.id !== before.get(id)?.id) this.#d.show(id, zone && { name: zone.name, inside: true, kill: null });
    }
  }

  /**
   * Has to hear of a kill before `onSnapshot`: by then the one who died is somewhere else already.
   * Returns whether it was in a Safe Zone, and so counts for nobody.
   */
  onKill({ killer, victim, timestamp }: KillLog): boolean {
    const zone = this.#where.get(killer.id) ?? this.#where.get(victim.id);
    if (!zone || killer.id === victim.id) return false;
    const { now, settings, desk, isStaff } = this.#d;
    const { zoneWarnings, zoneAction } = settings();
    const recent = [...(this.#kills.get(killer.id) ?? []).filter((at) => at > now() - DAY), now()];
    this.#kills.set(killer.id, recent);
    const left = zoneWarnings - recent.length;
    const names = { who: killer.name, victim: victim.name, zone: zone.name };
    // Staff are told like everybody else, and what follows is for owners to decide.
    const acts = left < 0 && zoneAction !== 'warn' && !isStaff(killer.id);
    this.#d.show(killer.id, { name: zone.name, inside: this.#where.has(killer.id), kill: { at: timestamp * 1000, left: acts ? -1 : Math.max(0, left), action: zoneAction } });
    if (!acts) {
      this.#d.tell(killer, `Do not kill in ${zone.name}. It is a Safe Zone.${zoneAction === 'warn' ? '' : ` Warnings left: ${Math.max(0, left)}.`}`);
      desk.post('zone', 'zoneKill', { ...names, left: zoneAction === 'warn' ? '' : String(Math.max(0, left)) });
      return true;
    }
    this.#kills.delete(killer.id);
    desk.post('zone', 'zoneAction', { ...names, action: zoneAction });
    this.#d.punish(killer, zoneAction, `Killed in a Safe Zone: ${zone.name}`);
    return true;
  }

  /** Once an hour is enough: it only keeps the list small. */
  forget(): void {
    for (const [id, kills] of this.#kills) if (kills.every((at) => at <= this.#d.now() - DAY)) this.#kills.delete(id);
  }
}

import type { PlayerRef } from '../erlc/client.ts';
import type { PlayerDoc, Store } from '../db/store.ts';
import type { Desk } from './desk.ts';
import type { Files } from './files.ts';
import type { People } from './people.ts';
import type { NewPunishment, Punishments } from './punishments.ts';

export interface SanctionsDeps {
  now: () => number;
  store: Store;
  people: People;
  files: Files;
  punishments: Punishments;
  desk: Desk;
  /** A line for whoever on the staff is online. */
  alert: (text: string) => void;
}

export interface NewBan {
  /** Null is for good. */
  hours: number | null;
  reason: string;
  by: string;
  byId: string | null;
  evidence: string[];
}

/**
 * What keeps somebody out of HARDPVP: a Game Ban of a Player, or a Bolo of a Roblox account.
 * Both are imposed and lifted here, and only this says whether one still holds.
 */
export class Sanctions {
  readonly #d: SanctionsDeps;
  /** Game Bans by Player, for those with a Roblox account. The Gate asks every few seconds, so the database cannot be asked. */
  readonly #bans = new Map<string, { robloxId: string; until: number | null }>();

  constructor(deps: SanctionsDeps) {
    this.#d = deps;
    deps.people.onWrite((doc) => this.#note(doc));
  }

  async open(): Promise<void> {
    for await (const doc of this.#d.store.players.find({ ban: { $ne: null } })) this.#note(doc);
  }
  #note({ _id, ban, roblox }: PlayerDoc): void {
    if (ban && roblox) this.#bans.set(_id, { robloxId: roblox.id, until: ban.until });
    else this.#bans.delete(_id);
  }

  /** Whether this Roblox account may not be in the Game Server now. */
  keepsOut(robloxId: string): boolean {
    const now = this.#d.now();
    for (const ban of this.#bans.values()) if (ban.robloxId === robloxId && (ban.until === null || ban.until > now)) return true;
    return this.#d.punishments.boloOf(robloxId) !== null;
  }

  async ban({ _id }: PlayerDoc, { hours, reason, by, byId, evidence }: NewBan): Promise<void> {
    const at = this.#d.now();
    const ban = { until: hours === null ? null : at + hours * 3_600_000, reason, by, at };
    const doc = await this.#d.people.update(_id, { $set: { ban } });
    await this.#d.files.banned(_id, ban, byId, evidence);
    this.#d.desk.post('punishment', 'ban', { who: this.#name(doc), by, reason, until: ban.until === null ? '' : String(ban.until), evidence: evidence.join('\n') });
  }

  /** Returns the Player as they are afterwards. */
  async unban(playerId: string, by: string, reason = ''): Promise<PlayerDoc> {
    const doc = await this.#d.people.update(playerId, { $set: { ban: null } });
    await this.#d.files.unbanned(playerId, by, reason);
    this.#d.desk.post('punishment', 'unban', { who: this.#name(doc), by, reason });
    return doc;
  }

  /** A Game Ban needs a HARDPVP account. Without one a Bolo does the same. */
  bolo(who: PlayerRef, hours: number | null, why: NewPunishment): Promise<void> {
    return this.#d.punishments.bolo(who, hours, why);
  }

  /** Somebody linked the account a Bolo is about, so it becomes a Game Ban that they can appeal. */
  async linked(doc: PlayerDoc): Promise<void> {
    const bolo = doc.roblox && this.#d.punishments.boloOf(doc.roblox.id);
    if (!bolo) return;
    await this.#d.punishments.undo(bolo.id, 'HARDPVP', 'It became a Game Ban');
    const hours = bolo.until === null ? null : (bolo.until - this.#d.now()) / 3_600_000;
    await this.ban(doc, { hours, reason: bolo.reason, by: bolo.by, byId: null, evidence: bolo.evidence });
  }

  /** These came into the Game Server. Staff hear of a Bolo the first time it finds somebody. */
  async arrived(robloxIds: readonly string[]): Promise<void> {
    for (const { id, name, reason } of robloxIds.flatMap((robloxId) => this.#d.punishments.boloOf(robloxId) ?? [])) {
      if (!(await this.#d.punishments.met(id))) continue;
      this.#d.alert(`${name} was found by a Bolo: ${reason}`);
      this.#d.desk.post('punishment', 'boloFound', { who: name, reason });
    }
  }

  #name(doc: PlayerDoc): string {
    return this.#d.people.card(doc).name;
  }
}

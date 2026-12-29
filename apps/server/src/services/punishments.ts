import { randomUUID } from 'node:crypto';
import type { GameTeam, Punishment, RollbackRow } from '@hardpvp/shared';
import type { PlayerDoc, PunishmentDoc, Store } from '../db/store.ts';
import type { PlayerRef } from '../erlc/client.ts';
import { undoOf } from '../erlc/commands.ts';
import { UserError } from './errors.ts';

export interface PunishmentsDeps {
  now: () => number;
  store: Store;
  playerId: (robloxId: string) => string | null;
}
export interface NewPunishment {
  reason: string;
  evidence?: string[];
  by: string;
}

const running = (now: number) => ({ undone: null, $or: [{ until: null }, { until: { $gt: now } }] });

/** Kicks, Team Bans and Bolos. Unlike a Game Ban they hold for a Roblox account, with or without a HARDPVP account. */
export class Punishments {
  readonly #d: PunishmentsDeps;
  /** Team Bans and Bolos that count, by Roblox account. ER:LC is watched every few seconds, so the database cannot be asked each time. */
  #active = new Map<string, PunishmentDoc[]>();

  constructor(deps: PunishmentsDeps) {
    this.#d = deps;
  }

  async open(): Promise<void> {
    const docs = await this.#d.store.punishments.find({ kind: { $in: ['teamBan', 'bolo'] }, ...running(this.#d.now()) }).toArray();
    this.#active = new Map();
    for (const doc of docs) this.#active.set(doc.robloxId, [...(this.#active.get(doc.robloxId) ?? []), doc]);
  }
  #running(robloxId: string): PunishmentDoc[] {
    return (this.#active.get(robloxId) ?? []).filter(({ until }) => until === null || until > this.#d.now());
  }

  async #add(who: PlayerRef, { by, reason, evidence = [] }: NewPunishment, rest: Pick<PunishmentDoc, 'kind' | 'until' | 'team'>): Promise<void> {
    await this.#d.store.punishments.insertOne({
      _id: randomUUID(), robloxId: who.id, name: who.name, playerId: this.#d.playerId(who.id),
      at: this.#d.now(), by, reason, evidence, metAt: null, undone: null, ...rest,
    });
    if (rest.kind !== 'kick') await this.open();
  }
  kicked(who: PlayerRef, why: NewPunishment): Promise<void> {
    return this.#add(who, why, { kind: 'kick', until: null, team: null });
  }
  async teamBan(who: PlayerRef, team: GameTeam, hours: number | null, why: NewPunishment): Promise<void> {
    if (this.isTeamBanned(who.id, team)) throw new UserError('already_banned', 'They are already kept off that team.', 409);
    await this.#add(who, why, { kind: 'teamBan', until: hours === null ? null : this.#d.now() + hours * 3_600_000, team });
  }
  async bolo(who: PlayerRef, hours: number | null, why: NewPunishment): Promise<void> {
    if (this.boloOf(who.id)) throw new UserError('already_banned', 'There is already a Bolo for that account.', 409);
    await this.#add(who, why, { kind: 'bolo', until: hours === null ? null : this.#d.now() + hours * 3_600_000, team: null });
  }

  isTeamBanned(robloxId: string, team: string): boolean {
    return this.#running(robloxId).some((p) => p.kind === 'teamBan' && p.team?.toLowerCase() === team.toLowerCase());
  }
  boloOf(robloxId: string): Punishment | null {
    const doc = this.#running(robloxId).find((p) => p.kind === 'bolo');
    return doc ? shown(doc) : null;
  }
  /** Returns whether this is the first time the Bolo found them. */
  async met(id: string): Promise<boolean> {
    const result = await this.#d.store.punishments.updateOne({ _id: id, metAt: null }, { $set: { metAt: this.#d.now() } });
    return result.modifiedCount > 0;
  }

  /** Ends a Team Ban or Bolo. A Kick is over, so this only says that it was wrong. */
  async undo(id: string, by: string, reason: string): Promise<Punishment> {
    const doc = await this.#d.store.punishments.findOneAndUpdate(
      { _id: id, undone: null },
      { $set: { undone: { at: this.#d.now(), by, reason } } },
      { returnDocument: 'after' },
    );
    if (!doc) throw new UserError('gone', 'That was already taken back.', 409);
    if (doc.kind !== 'kick') await this.open();
    return shown(doc);
  }
  async of(robloxId: string): Promise<Punishment[]> {
    return (await this.#d.store.punishments.find({ robloxId }).sort({ at: -1 }).limit(50).toArray()).map(shown);
  }
  async bolos(): Promise<Punishment[]> {
    return (await this.#d.store.punishments.find({ kind: 'bolo' }).sort({ at: -1 }).limit(100).toArray()).map(shown);
  }

  // ------------------------------------------------------------ Raid Rollback

  /** What one staff member did lately that can be taken back, newest first: game commands and Game Bans. */
  async raid(who: PlayerDoc | null, robloxId: string, minutes: number): Promise<RollbackRow[]> {
    const { store, now } = this.#d;
    const since = now() - minutes * 60_000;
    const [lines, bans] = await Promise.all([
      store.serverLog.find({ kind: 'command', robloxId, at: { $gte: new Date(since) } }).sort({ at: -1 }).limit(500).toArray(),
      who ? store.bans.find({ byId: who._id, at: { $gte: since }, lifted: null }).sort({ at: -1 }).limit(200).toArray() : [],
    ]);
    const names = new Map(
      (await store.players.find({ _id: { $in: bans.map((b) => b.playerId) } }, { projection: { roblox: 1 } }).toArray()).map((p) => [p._id, p.roblox?.username ?? '']),
    );
    return [
      ...lines.flatMap(({ _id, at, text }) => {
        const undo = undoOf(text);
        return undo ? [{ id: _id, at: at.getTime(), did: text, undo }] : [];
      }),
      ...bans.map(({ _id, at, playerId }) => ({ id: `ban:${_id}`, at, did: `Game Ban: ${names.get(playerId) ?? ''}`, undo: 'Unban' })),
    ].sort((a, b) => b.at - a.at);
  }
}

const shown = ({ _id, ...rest }: PunishmentDoc): Punishment => ({ id: _id, ...rest });

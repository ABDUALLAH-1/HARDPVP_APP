import type { PlayerDoc, Store } from '../db/store.ts';

const YEAR = 365 * 24 * 60 * 60_000;
/** Nobody plays on more computers than this, and it keeps invented codes from piling up. */
const MAX_DEVICES = 10;

/**
 * Which computers a Player signed in on, by a code that cannot be turned back into anything. It only ever tells
 * staff about a possible second account, because brothers share computers.
 */
export class Devices {
  readonly #store: Store;
  readonly #now: () => number;

  constructor(store: Store, now: () => number) {
    this.#store = store;
    this.#now = now;
  }

  async seen(playerId: string, code: string): Promise<void> {
    const { devices } = this.#store;
    const at = this.#now();
    await devices.updateOne({ _id: `${playerId}:${code}` }, { $set: { playerId, code, at, until: new Date(at + YEAR) } }, { upsert: true });
    const old = await devices.find({ playerId }).sort({ at: -1 }).skip(MAX_DEVICES).project({ _id: 1 }).toArray();
    if (old.length > 0) await devices.deleteMany({ _id: { $in: old.map((d) => d._id) } });
  }

  /** The other Players who used this computer and are banned right now. */
  async bannedOn(code: string, playerId: string): Promise<PlayerDoc[]> {
    const others = await this.#store.devices.find({ code, playerId: { $ne: playerId } }).sort({ at: -1 }).limit(50).toArray();
    if (others.length === 0) return [];
    return this.#store.players
      .find({ _id: { $in: others.map((d) => d.playerId) }, ban: { $ne: null }, $or: [{ 'ban.until': null }, { 'ban.until': { $gt: this.#now() } }] })
      .toArray();
  }
}

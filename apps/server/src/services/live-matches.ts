import type { Match, SavedMatch } from '../engine/match.ts';
import type { Store } from '../db/store.ts';

const HEARTBEAT_MS = 30_000;
/** After this long nobody waits for the rest of a Match any more. */
const TOO_LONG_MS = 10 * 60_000;
/** Goes up when `SavedMatch` changes, so a new version never reads what an old one meant differently. */
const VERSION = 1;

/** Keeps running Matches in the database, so a restart does not lose them. */
export class LiveMatches {
  readonly #store: Store;
  readonly #now: () => number;
  readonly #saved = new Map<string, string>();
  /** Writes happen one after another, or an old state could land after a newer one or after the end. */
  #line: Promise<unknown> = Promise.resolve();
  #beatAt = 0;

  constructor(store: Store, now: () => number) {
    this.#store = store;
    this.#now = now;
  }

  /** The Matches to go on with, and those the backend was away from for too long. */
  async open(): Promise<{ match: SavedMatch; expired: boolean }[]> {
    const { liveMatches, matches } = this.#store;
    const docs = await liveMatches.find({ version: VERSION }).toArray();
    // Its result was saved just before the backend stopped.
    const ended = new Set((await matches.find({ _id: { $in: docs.map((d) => d._id) } }).project({ _id: 1 }).toArray()).map((d) => d._id));
    const open = docs.filter((d) => !ended.has(d._id));
    await liveMatches.deleteMany({ _id: { $nin: open.map((d) => d._id) } });
    return open.map(({ match, savedAt }) => ({ match, expired: this.#now() - savedAt > TOO_LONG_MS }));
  }

  /** Writes the Match when something changed that a restart must not lose. */
  note(match: Match): Promise<unknown> | null {
    const saved = match.save();
    if (!saved) return null;
    const text = JSON.stringify(saved);
    if (this.#saved.get(match.id) === text) return null;
    this.#saved.set(match.id, text);
    const doc = { version: VERSION, savedAt: this.#now(), match: saved };
    return this.#next(() => this.#store.liveMatches.replaceOne({ _id: match.id }, doc, { upsert: true }));
  }

  /** Says that the backend is still there, which is how it knows later for how long it was away. */
  beat(): Promise<unknown> | null {
    const now = this.#now();
    if (this.#saved.size === 0 || now - this.#beatAt < HEARTBEAT_MS) return null;
    this.#beatAt = now;
    return this.#next(() => this.#store.liveMatches.updateMany({}, { $set: { savedAt: now } }));
  }

  /** Only once the result is saved. */
  drop(id: string): Promise<unknown> {
    this.#saved.delete(id);
    return this.#next(() => this.#store.liveMatches.deleteOne({ _id: id }));
  }

  #next(write: () => Promise<unknown>): Promise<unknown> {
    const work = this.#line.then(write);
    this.#line = work.catch(() => {});
    return work;
  }
}

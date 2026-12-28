import { randomInt, randomUUID } from 'node:crypto';
import {
  STAR_SPENDINGS, dayOf, daysInRow, idPrice, noStars, rules, starSteps,
  type IdLength, type ShopPage, type StarChange, type StarEarning, type StarEntry, type StarKind, type StarSpending, type Stars, type StarsPage,
} from '@hardpvp/shared';
import type { Filter, UpdateFilter } from 'mongodb';
import type { PlayerDoc, StarDoc, Store } from '../db/store.ts';
import { UserError } from './errors.ts';
import type { People } from './people.ts';

const DAY = 86_400_000;
/** What playing gave is only worth reading for a while. Everything bought, given or spent stays. */
const EARNINGS_KEPT = 180 * DAY;

export const starsOf = (doc: Pick<PlayerDoc, 'stars'>): Stars => ({ ...noStars(), ...doc.stars });

export interface StarsDeps {
  now: () => number;
  store: Store;
  people: People;
  sendMe: (playerId: string) => void;
}

/** Hard Stars: every change of a balance, and the book it is written in. */
export class StarBook {
  readonly #d: StarsDeps;
  /** Staff changes happen one after another, or two at once could pass the daily limit together. */
  #line: Promise<unknown> = Promise.resolve();

  constructor(deps: StarsDeps) {
    this.#d = deps;
  }

  async #write(doc: PlayerDoc, kind: StarKind, amount: number, note: string, by: StarDoc['by'] = null): Promise<string> {
    const _id = randomUUID();
    await this.#d.store.stars.insertOne({
      _id, playerId: doc._id, name: this.#d.people.card(doc).name, at: this.#d.now(), kind, amount, after: starsOf(doc).balance, note, by,
    });
    return _id;
  }

  /** Results already added these to the balance, in the same step as the Match itself. */
  async earned(doc: PlayerDoc, earned: StarEarning[]): Promise<void> {
    const at = this.#d.now();
    const { balance } = starsOf(doc);
    let after = balance - earned.reduce((sum, { amount }) => sum + amount, 0);
    const name = this.#d.people.card(doc).name;
    const rows = earned.map(({ kind, amount }): StarDoc => {
      after += amount;
      return { _id: randomUUID(), playerId: doc._id, name, at, kind, amount, after, note: '', by: null, until: new Date(at + EARNINGS_KEPT) };
    });
    if (rows.length > 0) await this.#d.store.stars.insertMany(rows);
  }

  /** Taking back can leave less than nothing. Whoever got their money back owes the Hard Stars they spent. */
  async change(playerId: string, amount: number, kind: StarKind, note: string, by: StarDoc['by'] = null): Promise<PlayerDoc> {
    const doc = await this.#d.people.update(playerId, { $inc: { 'stars.balance': amount, 'stars.total': amount } });
    await this.#write(doc, kind, amount, note, by);
    this.#d.sendMe(playerId);
    return doc;
  }

  /** `limited` is for everybody but owners. */
  staffChange(playerId: string, amount: number, kind: StarChange, note: string, by: PlayerDoc, limited: boolean): Promise<PlayerDoc> {
    const run = async () => {
      if (limited) {
        const [row] = await this.#d.store.stars
          .aggregate<{ sum: number }>([
            { $match: { 'by.id': by._id, at: { $gt: this.#d.now() - DAY } } },
            { $group: { _id: null, sum: { $sum: { $abs: '$amount' } } } },
          ])
          .toArray();
        const left = Math.max(0, rules.starsStaffLimit - (row?.sum ?? 0));
        if (Math.abs(amount) > left) {
          throw new UserError('stars_limit', `You can only add or take ${left} more Hard Stars today.`, 429);
        }
      }
      return this.change(playerId, amount, kind, note, { id: by._id, name: this.#d.people.card(by).name });
    };
    const next = this.#line.then(run, run);
    this.#line = next.catch(() => undefined);
    return next;
  }

  /**
   * Takes the price in one step with whatever is bought, so nobody spends the same Hard Stars twice.
   * Returns a way to undo it, for things that are not part of the Player.
   */
  async spend(playerId: string, price: number, kind: StarSpending, note: string, change: UpdateFilter<PlayerDoc> = {}, only: Filter<PlayerDoc> = {}): Promise<() => Promise<void>> {
    const doc = await this.#d.people.updateIf(
      playerId,
      { ...only, 'stars.balance': { $gte: price } },
      { ...change, $inc: { 'stars.balance': -price } },
    );
    if (!doc) throw new UserError('few_stars', 'You do not have enough Hard Stars.');
    const row = await this.#write(doc, kind, -price, note);
    this.#d.sendMe(playerId);
    return async () => {
      await this.#d.people.update(playerId, { $inc: { 'stars.balance': price } });
      await this.#d.store.stars.deleteOne({ _id: row });
      this.#d.sendMe(playerId);
    };
  }

  /** The Player chooses the length and the draw chooses the ID. Resolves with the new one. */
  async drawNumber(playerId: string, length: IdLength, agreed: number, off: number): Promise<number> {
    if (!rules.shopOpen) throw new UserError('shop_closed', 'The store is closed right now.');
    const price = idPrice(length, this.#d.now(), off);
    if (price === null) throw new UserError('not_sold', 'IDs of this length are not for sale.');
    if (price !== agreed) throw new UserError('price', 'The price changed. Look again.', 409);
    const { number: old } = await this.#d.people.must(playerId);
    for (let tries = 0; tries < 5; tries++) {
      const number = await this.#freeNumber(length);
      try {
        await this.spend(playerId, price, 'number', `${old} → ${number}`, { $set: { number }, $addToSet: { oldNumbers: old } }, { number: old });
        return number;
      } catch (error) {
        // Somebody else got it in the same moment, and the unique index noticed.
        if ((error as { code?: number }).code !== 11000) throw error;
      }
    }
    throw new UserError('no_number', 'No ID could be drawn right now. Try again.', 409);
  }
  async #freeNumber(length: IdLength): Promise<number> {
    const from = 10 ** (length - 1);
    const reserved = new Set(rules.reservedIds);
    const { players } = this.#d.store;
    // Most IDs are free, so a few guesses are enough. Only when nearly all are gone it has to look at all of them.
    for (let tries = 0; tries < 30; tries++) {
      const number = randomInt(from, from * 10);
      if (!reserved.has(number) && !(await this.#d.store.byNumber(number))) return number;
    }
    const range = { $gte: from, $lt: from * 10 };
    for (const key of ['number', 'oldNumbers'] as const) {
      for (const number of (await players.distinct(key, { [key]: range } as Filter<PlayerDoc>)) as number[]) reserved.add(number);
    }
    const free = Array.from({ length: from * 9 }, (_, i) => from + i).filter((number) => !reserved.has(number));
    if (free.length === 0) throw new UserError('no_number', 'All IDs of this length are gone.', 409);
    return free[randomInt(free.length)]!;
  }

  async history(playerId: string, limit: number): Promise<StarEntry[]> {
    const rows = await this.#d.store.stars.find({ playerId }).sort({ at: -1, _id: 1 }).limit(limit).toArray();
    return rows.map(({ _id, at, kind, amount, after, note }) => ({ id: _id, at, kind, amount, after, note }));
  }

  async page(doc: PlayerDoc): Promise<StarsPage> {
    const stars = starsOf(doc);
    const today = dayOf(this.#d.now());
    const played = stars.days > 0 && stars.day === today;
    return {
      stars: { balance: stars.balance, total: stars.total },
      dailyOpen: !played,
      days: played ? stars.days : daysInRow(stars, today),
      today: played ? stars.today : 0,
      history: await this.history(doc._id, 30),
    };
  }

  async shop(): Promise<ShopPage> {
    const { players, stars } = this.#d.store;
    const [held, sums, rows] = await Promise.all([
      players.aggregate<{ sum: number }>([{ $group: { _id: null, sum: { $sum: '$stars.balance' } } }]).toArray(),
      stars
        .aggregate<{ _id: StarKind; sum: number }>([
          { $match: { at: { $gt: this.#d.now() - 30 * DAY } } },
          { $group: { _id: '$kind', sum: { $sum: '$amount' } } },
        ])
        .toArray(),
      stars.find({ until: { $exists: false } }).sort({ at: -1 }).limit(50).toArray(),
    ]);
    const sum = (...kinds: StarKind[]) => sums.filter((s) => kinds.includes(s._id)).reduce((all, s) => all + s.sum, 0);
    return {
      oldStars: this.#d.store.oldStars,
      held: held[0]?.sum ?? 0,
      earned: sum('win', 'loss', 'daily', 'mission', 'week', 'level', 'first', 'event'),
      sold: sum('bought', 'refund'),
      given: sum('gift', 'fix'),
      spent: 0 - sum(...STAR_SPENDINGS),
      entries: rows.map(({ _id, playerId, name, by, at, kind, amount, after, note }) => ({
        id: _id, at, kind, amount, after, note, player: { id: playerId, name }, by: by?.name ?? null,
      })),
    };
  }
}

/** Throws when an owner's numbers would make no sense to Players. */
export function checkStarSettings(next: Parameters<typeof starSteps>[0] & object): void {
  const steps = starSteps(next);
  if (steps.some((needed, i) => i > 0 && needed <= steps[i - 1]!)) {
    throw new UserError('star_steps', 'Each icon needs more Hard Stars than the one before it.');
  }
}

import { rules, weekEnds, weekOf, type BestWeekPage, type WeekPlayer } from '@hardpvp/shared';
import type { BestWeekState, Store } from '../db/store.ts';
import type { People } from './people.ts';

export interface BestWeekDeps {
  now: () => number;
  store: Store;
  people: People;
  notify: (playerId: string, title: string) => void;
}
type Row = NonNullable<BestWeekState['row']>;

/** The last Match of a week may still be on its way into the database when the next one begins. */
const GRACE_MS = 60_000;
const FRESH_MS = 30_000;
const LEADERS = 5;

/** The Player of the Week: whoever won the most Bars from Monday to Monday. */
export class BestWeek {
  readonly #d: BestWeekDeps;
  #settled: BestWeekState | null = null;
  #busy = false;
  #leaders: { at: number; rows: Promise<Row[]> } | null = null;

  constructor(deps: BestWeekDeps) {
    this.#d = deps;
  }

  async open(): Promise<void> {
    this.#settled = await this.#d.store.loadBestWeek();
  }

  /** Bars won minus lost, best first. The first Rank after the placement Matches is a jump nobody won. */
  async #rows(week: number, limit: number): Promise<Row[]> {
    const { store, people } = this.#d;
    const from = weekEnds(week - 1);
    const rows = await store.matches
      .aggregate<Omit<Row, 'id'> & { _id: string }>([
        { $match: { endedAt: { $gte: from, $lt: weekEnds(week) }, ranked: true, winner: { $ne: null } } },
        { $unwind: '$players' },
        {
          $group: {
            _id: '$players.id',
            bars: { $sum: { $cond: [{ $eq: ['$players.why', 'placed'] }, 0, { $ifNull: ['$players.bars', 0] }] } },
            matches: { $sum: 1 },
            wins: { $sum: { $cond: [{ $eq: ['$players.team', '$winner'] }, 1, 0] } },
          },
        },
        { $match: { matches: { $gte: rules.bestWeekMatches }, bars: { $gt: 0 } } },
        { $sort: { bars: -1, wins: -1, matches: 1, _id: 1 } },
        { $limit: limit + 20 },
      ])
      .toArray();
    const docs = await people.many(rows.map((r) => r._id));
    return rows
      .filter((r) => docs.get(r._id)?.roblox && !people.isBanned(docs.get(r._id)!))
      .slice(0, limit)
      .map(({ _id: id, bars, matches, wins }) => ({ id, bars, matches, wins }));
  }

  /** Works out last week's winner once. Resolves to null when there is nothing to do. */
  tick(): Promise<void> | null {
    const last = weekOf(this.#d.now() - GRACE_MS) - 1;
    if (this.#busy || (this.#settled && this.#settled.week >= last)) return null;
    this.#busy = true;
    return this.#settle(last).finally(() => (this.#busy = false));
  }
  async #settle(week: number): Promise<void> {
    const { store, people, notify } = this.#d;
    const row = (await this.#rows(week, 1))[0] ?? null;
    // The Badge first: if the backend stops in between, giving it again changes nothing.
    if (row) await people.update(row.id, { $addToSet: { bestWeeks: week } });
    await store.saveBestWeek({ week, row });
    this.#settled = { week, row };
    this.#leaders = null;
    if (row) notify(row.id, 'You are the Player of the Week');
  }

  async page(): Promise<BestWeekPage> {
    const now = this.#d.now();
    if (!this.#leaders || now - this.#leaders.at > FRESH_MS) {
      const rows = this.#rows(weekOf(now), LEADERS);
      const kept = { at: now, rows };
      this.#leaders = kept;
      rows.catch(() => this.#leaders === kept && (this.#leaders = null));
    }
    const leaders = await this.#leaders.rows;
    // An older winner than last week's is only there until the new one is worked out.
    const last = this.#settled?.row ?? null;
    const docs = await this.#d.people.many([...leaders, ...(last ? [last] : [])].map((r) => r.id));
    const show = ({ id, ...row }: Row): WeekPlayer[] => {
      const doc = docs.get(id);
      return doc?.roblox ? [{ player: this.#d.people.card(doc), ...row }] : [];
    };
    return { last: (last && show(last)[0]) ?? null, leaders: leaders.flatMap(show), endsAt: weekEnds(weekOf(now)) };
  }
}

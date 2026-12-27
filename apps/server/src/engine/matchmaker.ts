import { ladderOf, rules, teamSize, type Ladder, type Mode } from '@hardpvp/shared';

export interface QueueEntry {
  id: string;
  /** One player, or a whole Party that must stay on one Team. */
  playerIds: string[];
  /** Skill ratings on each Ladder, in the order of `playerIds`. */
  ratings: Record<Ladder, number[]>;
  /** Who these Players fought against lately: in their last three Matches, and in the five before those. */
  met: { lately: ReadonlySet<string>; before: ReadonlySet<string> };
  modes: Mode[];
  ranked: boolean;
  since: number;
  holding: boolean;
}

export interface Pairing {
  mode: Mode;
  ranked: boolean;
  teams: [QueueEntry[], QueueEntry[]];
}

/** How uneven a Match may be, in Skill. It grows with waiting, until anyone will do. */
function allowedCost(waitedMs: number): number {
  const seconds = waitedMs / 1000;
  return seconds >= rules.searchAnyoneSeconds ? Number.POSITIVE_INFINITY : rules.skillGap + seconds * rules.skillGrowth;
}

const sum = (list: number[]): number => list.reduce((all, n) => all + n, 0);
const count = (team: QueueEntry[]): number => sum(team.map((e) => e.playerIds.length));

/** A Party plays closer to its best Player than its average says. */
function strength(entry: QueueEntry, ladder: Ladder): number {
  const ratings = entry.ratings[ladder];
  const average = sum(ratings) / ratings.length;
  return average + (Math.max(...ratings) - average) / 4;
}

function repeatCost(a: QueueEntry, b: QueueEntry): number {
  const met = (key: 'lately' | 'before') => b.playerIds.some((id) => a.met[key].has(id)) || a.playerIds.some((id) => b.met[key].has(id));
  if (met('lately')) return rules.repeatCost;
  return met('before') ? rules.repeatCostOlder : 0;
}

/** How uneven or stale a Match between these Teams would be, in Skill. 0 is perfect. */
export function matchCost(teams: Pairing['teams'], ladder: Ladder): number {
  const power = (team: QueueEntry[], other: QueueEntry[]) => {
    const biggest = (list: QueueEntry[]) => Math.max(...list.map((e) => e.playerIds.length));
    const together = biggest(team) > biggest(other) ? rules.partyCost : 0;
    return sum(team.map((e) => strength(e, ladder) * e.playerIds.length)) / count(team) + together;
  };
  const spread = (team: QueueEntry[]) => {
    const ratings = team.flatMap((e) => e.ratings[ladder]);
    return Math.max(...ratings) - Math.min(...ratings);
  };
  const [first, second] = teams;
  // Counted once however many have met, so a few Players who are alone online still find each other.
  const repeat = Math.max(...first.flatMap((a) => second.map((b) => repeatCost(a, b))));
  // A Party chose its own gap, but strangers with a wide gap between them have a worse Match.
  return Math.abs(power(first, second) - power(second, first)) + repeat + (spread(first) + spread(second)) / 20;
}

/** The closest Players are enough to find a good match without checking every combination in a full server. */
const CANDIDATES = 10;

export class Matchmaker {
  readonly entries: QueueEntry[] = [];

  join(entry: QueueEntry): void {
    this.entries.push(entry);
  }

  leave(playerId: string): QueueEntry | null {
    const index = this.entries.findIndex((e) => e.playerIds.includes(playerId));
    return index < 0 ? null : this.entries.splice(index, 1)[0]!;
  }

  of(playerId: string): QueueEntry | null {
    return this.entries.find((e) => e.playerIds.includes(playerId)) ?? null;
  }

  counts(): { mode: Mode; ranked: boolean; players: number }[] {
    const totals = new Map<string, { mode: Mode; ranked: boolean; players: number }>();
    for (const entry of this.entries) {
      for (const mode of entry.modes) {
        const key = `${mode}:${entry.ranked}`;
        const row = totals.get(key) ?? { mode, ranked: entry.ranked, players: 0 };
        row.players += entry.playerIds.length;
        totals.set(key, row);
      }
    }
    return [...totals.values()];
  }

  /**
   * Takes out the next Match that can be made. `canHost` says whether a mode has an Arena and
   * command time free. Entries that could play but have nowhere to go are marked as holding.
   */
  next(now: number, canHost: (mode: Mode) => boolean): Pairing | null {
    for (const entry of this.entries) entry.holding = false;
    const oldestFirst = [...this.entries].sort((a, b) => a.since - b.since);
    for (const anchor of oldestFirst) {
      for (const mode of anchor.modes) {
        const teams = this.#pair(anchor, mode, now, oldestFirst);
        if (!teams) continue;
        if (!canHost(mode)) {
          for (const entry of teams.flat()) entry.holding = true;
          continue;
        }
        for (const entry of teams.flat()) this.entries.splice(this.entries.indexOf(entry), 1);
        return { mode, ranked: anchor.ranked, teams };
      }
    }
    return null;
  }

  #pair(anchor: QueueEntry, mode: Mode, now: number, pool: QueueEntry[]): Pairing['teams'] | null {
    const size = teamSize(mode);
    const ladder = ladderOf(mode);
    if (anchor.playerIds.length > size) return null;
    const own = strength(anchor, ladder);
    const apart = new Map(pool.map((e) => [e, Math.abs(strength(e, ladder) - own) + repeatCost(anchor, e)]));
    const others = pool
      .filter((e) => e !== anchor && e.ranked === anchor.ranked && e.modes.includes(mode) && e.playerIds.length <= size)
      .sort((a, b) => apart.get(a)! - apart.get(b)!)
      .slice(0, CANDIDATES);

    // The one who waits longest is asked first, so nobody else's waiting could allow more.
    const allowed = allowedCost(now - anchor.since);
    let best: { teams: Pairing['teams']; cost: number } | null = null;

    const place = (index: number, first: QueueEntry[], second: QueueEntry[]): void => {
      if (count(first) === size && count(second) === size) {
        const cost = matchCost([first, second], ladder);
        if (cost <= allowed && (!best || cost < best.cost)) best = { teams: [[...first], [...second]], cost };
        return;
      }
      if (index >= others.length) return;
      const entry = others[index]!;
      if (count(first) + entry.playerIds.length <= size) place(index + 1, [...first, entry], second);
      if (count(second) + entry.playerIds.length <= size) place(index + 1, first, [...second, entry]);
      place(index + 1, first, second);
    };
    place(0, [anchor], []);
    return (best as { teams: Pairing['teams'] } | null)?.teams ?? null;
  }
}

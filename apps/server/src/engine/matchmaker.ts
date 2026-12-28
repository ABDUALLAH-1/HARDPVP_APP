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

/** What the cost of a Match needs to know about one Team. Kept up to date while Teams are put together. */
interface Side {
  players: number;
  /** Strength times Players, added up. */
  power: number;
  biggest: number;
  lowest: number;
  highest: number;
}
const NOBODY: Side = { players: 0, power: 0, biggest: 0, lowest: Number.POSITIVE_INFINITY, highest: Number.NEGATIVE_INFINITY };

function sideOf(entry: QueueEntry, ladder: Ladder): Side {
  const ratings = entry.ratings[ladder];
  const players = entry.playerIds.length;
  return { players, power: strength(entry, ladder) * players, biggest: players, lowest: Math.min(...ratings), highest: Math.max(...ratings) };
}

const join = (a: Side, b: Side): Side => ({
  players: a.players + b.players,
  power: a.power + b.power,
  biggest: Math.max(a.biggest, b.biggest),
  lowest: Math.min(a.lowest, b.lowest),
  highest: Math.max(a.highest, b.highest),
});

/** The part of the cost that only grows when somebody joins: a Party chose its own gap, but strangers with a wide gap have a worse Match. */
const fixedCost = (first: Side, second: Side, repeat: number): number =>
  repeat + (Math.max(0, first.highest - first.lowest) + Math.max(0, second.highest - second.lowest)) / 20;

function sidesCost(first: Side, second: Side, repeat: number): number {
  const power = (team: Side, other: Side) => team.power / team.players + (team.biggest > other.biggest ? rules.partyCost : 0);
  return Math.abs(power(first, second) - power(second, first)) + fixedCost(first, second, repeat);
}

/** How uneven or stale a Match between these Teams would be, in Skill. 0 is perfect. */
export function matchCost([first, second]: Pairing['teams'], ladder: Ladder): number {
  // Counted once however many have met, so a few Players who are alone online still find each other.
  const repeat = Math.max(...first.flatMap((a) => second.map((b) => repeatCost(a, b))));
  const side = (team: QueueEntry[]) => team.map((e) => sideOf(e, ladder)).reduce(join, NOBODY);
  return sidesCost(side(first), side(second), repeat);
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
    const known = new Map<Mode, boolean>();
    const hosts = (mode: Mode): boolean => {
      if (!known.has(mode)) known.set(mode, canHost(mode));
      return known.get(mode)!;
    };
    const oldestFirst = [...this.entries].sort((a, b) => a.since - b.since);
    for (const anchor of oldestFirst) {
      for (const mode of anchor.modes) {
        // With every Arena taken, whoever is known to be holding needs no search of their own.
        if (anchor.holding && !hosts(mode)) continue;
        const teams = this.#pair(anchor, mode, now, oldestFirst);
        if (!teams) continue;
        if (!hosts(mode)) {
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
    const others = pool
      .filter((e) => e !== anchor && e.ranked === anchor.ranked && e.modes.includes(mode) && e.playerIds.length <= size)
      .map((entry) => ({ entry, apart: Math.abs(strength(entry, ladder) - own) + repeatCost(anchor, entry) }))
      .sort((a, b) => a.apart - b.apart)
      .slice(0, CANDIDATES)
      .map(({ entry }) => entry);
    // This runs for everybody who waits, many times a second, so nothing is worked out twice.
    const all = [anchor, ...others];
    const sides = all.map((e) => sideOf(e, ladder));
    const repeats = all.map((a) => all.map((b) => (a === b ? 0 : repeatCost(a, b))));

    // The one who waits longest is asked first, so nobody else's waiting could allow more.
    const allowed = allowedCost(now - anchor.since);
    let bestCost = Number.POSITIVE_INFINITY;
    let best: [number[], number[]] | null = null;

    const place = (index: number, first: number[], second: number[], a: Side, b: Side, repeat: number): void => {
      const least = fixedCost(a, b, repeat);
      if (least > allowed || (best && least >= bestCost)) return;
      if (a.players === size && b.players === size) {
        const cost = sidesCost(a, b, repeat);
        if (cost <= allowed && (!best || cost < bestCost)) {
          best = [first, second];
          bestCost = cost;
        }
        return;
      }
      if (index >= all.length) return;
      const side = sides[index]!;
      const met = (team: number[]) => team.reduce((most, other) => Math.max(most, repeats[index]![other]!), repeat);
      if (a.players + side.players <= size) place(index + 1, [...first, index], second, join(a, side), b, met(second));
      if (b.players + side.players <= size) place(index + 1, first, [...second, index], a, join(b, side), met(first));
      place(index + 1, first, second, a, b, repeat);
    };
    place(1, [0], [], sides[0]!, NOBODY, 0);
    const found = best as [number[], number[]] | null;
    return found && [found[0].map((i) => all[i]!), found[1].map((i) => all[i]!)];
  }
}

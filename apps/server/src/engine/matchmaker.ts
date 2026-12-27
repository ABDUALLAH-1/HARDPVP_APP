import { ladderOf, rules, teamSize, type Ladder, type Mode } from '@hardpvp/shared';

export interface QueueEntry {
  id: string;
  /** One player, or a whole Party that must stay on one Team. */
  playerIds: string[];
  /** Average bars on each ladder. */
  bars: Record<Ladder, number>;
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

/** How many bars apart two sides may be: about two tiers at first, growing with waiting, until anyone will do. */
function allowedGap(waitedMs: number): number {
  const seconds = waitedMs / 1000;
  return seconds >= rules.searchAnyoneSeconds ? Number.POSITIVE_INFINITY : rules.searchGap + (seconds * rules.searchGrowth) / 10;
}

/** The closest ranks are enough to find a good match without checking every combination in a full server. */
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
    const apart = (e: QueueEntry) => Math.abs(e.bars[ladder] - anchor.bars[ladder]);
    const others = pool
      .filter((e) => e !== anchor && e.ranked === anchor.ranked && e.modes.includes(mode) && e.playerIds.length <= size)
      .filter((e) => {
        return apart(e) <= Math.max(allowedGap(now - anchor.since), allowedGap(now - e.since));
      })
      .sort((a, b) => apart(a) - apart(b))
      .slice(0, CANDIDATES);

    let best: { teams: Pairing['teams']; gap: number } | null = null;
    const count = (team: QueueEntry[]) => team.reduce((sum, e) => sum + e.playerIds.length, 0);
    const average = (team: QueueEntry[]) =>
      team.reduce((sum, e) => sum + e.bars[ladder] * e.playerIds.length, 0) / count(team);

    const place = (index: number, first: QueueEntry[], second: QueueEntry[]): void => {
      if (count(first) === size && count(second) === size) {
        const gap = Math.abs(average(first) - average(second));
        if (!best || gap < best.gap) best = { teams: [[...first], [...second]], gap };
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

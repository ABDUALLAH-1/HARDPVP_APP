export const LEVELS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master', 'hardinet'] as const;
export type Level = (typeof LEVELS)[number];
/** 1 is the lowest tier of a level, 3 the highest. */
export type Tier = 1 | 2 | 3;
/** Every level but the top one, which has no tiers. */
export type TieredLevel = Exclude<Level, 'hardinet'>;

export const PLACEMENT_MATCHES = 5;
/** Only this many players per ladder can hold HARDINET at once. */
export const HARDINET_SLOTS = 10;
const TIERS = 3;

/** One win fills one bar, and every level asks for one more win per tier than the level before it. */
export const BARS_PER_TIER: Record<TieredLevel, number> = {
  bronze: 3,
  silver: 4,
  gold: 5,
  platinum: 6,
  diamond: 7,
  master: 8,
};

export const LEVEL_LABEL: Record<Level, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  platinum: 'Platinum',
  diamond: 'Diamond',
  master: 'Master',
  hardinet: 'HARDINET',
};

interface Rung {
  level: TieredLevel;
  tier: Tier;
  /** Bars a player has on entering this rank. */
  floor: number;
  size: number;
}
/** All eighteen ranks below HARDINET, lowest first. */
const RUNGS: readonly Rung[] = (() => {
  let floor = 0;
  return (Object.keys(BARS_PER_TIER) as TieredLevel[]).flatMap((level) =>
    ([1, 2, 3] as const).map((tier) => {
      const rung = { level, tier, floor, size: BARS_PER_TIER[level] };
      floor += rung.size;
      return rung;
    }),
  );
})();
/** Bars it takes to fill every rank up to Master III. */
export const HARDINET_BARS = RUNGS.at(-1)!.floor + RUNGS.at(-1)!.size;

/** Where a new player starts, unseen: the first tiers of Silver. Five placement matches move them quickly. */
export const START_BARS = 13;
const PLACEMENT_WIN = 4;
const PLACEMENT_LOSS = 2;
/** From this win in a row on, every win fills one bar more. */
export const STREAK_FROM = 3;

const rungIndex = (bars: number): number => {
  if (bars >= HARDINET_BARS) return RUNGS.length;
  return RUNGS.findLastIndex((r) => bars >= r.floor);
};
const labelOf = (level: Level, tier: Tier | null): string =>
  tier === null ? LEVEL_LABEL[level] : `${LEVEL_LABEL[level]} ${'I'.repeat(tier)}`;

export interface Rank {
  /** null while the player is still in placement matches. */
  level: Level | null;
  /** null for HARDINET and while the player is not placed. */
  tier: Tier | null;
  label: string;
  /** Bars filled in this tier. During placement, matches played. */
  filled: number;
  /** Bars in this tier. During placement, matches to play. */
  size: number;
  /** The rank above this one and how many bars away it is. One win fills at least one bar. */
  next: { label: string; bars: number } | null;
  placementsLeft: number;
}

export interface RankInput {
  bars: number;
  played: number;
  /** 1-based place on the ladder, when known. */
  place?: number | null;
  /** Bars of the last player who holds a HARDINET slot, once all slots are taken. */
  lastSlotBars?: number | null;
}

export function rankOf({ bars, played, place, lastSlotBars }: RankInput): Rank {
  const placementsLeft = Math.max(0, PLACEMENT_MATCHES - played);
  if (placementsLeft > 0) {
    return { level: null, tier: null, label: 'Not placed yet', filled: played, size: PLACEMENT_MATCHES, next: null, placementsLeft };
  }
  const index = rungIndex(bars);
  const top = RUNGS.at(-1)!;
  if (index === RUNGS.length && place != null && place <= HARDINET_SLOTS) {
    return { level: 'hardinet', tier: null, label: LEVEL_LABEL.hardinet, filled: top.size, size: top.size, next: null, placementsLeft: 0 };
  }
  const rung = RUNGS[index] ?? top;
  const above = RUNGS[index + 1];
  const needed = above ? above.floor : Math.max(HARDINET_BARS, (lastSlotBars ?? 0) + 1);
  return {
    level: rung.level,
    tier: rung.tier,
    label: labelOf(rung.level, rung.tier),
    filled: Math.min(rung.size, bars - rung.floor),
    size: rung.size,
    next: { label: above ? labelOf(above.level, above.tier) : LEVEL_LABEL.hardinet, bars: Math.max(1, needed - bars) },
    placementsLeft: 0,
  };
}

/** Bars of a player who has just entered a rank. Used by staff to set a rank by hand. */
export function barsAt(level: Level, tier: Tier): number {
  return level === 'hardinet' ? HARDINET_BARS : RUNGS.find((r) => r.level === level && r.tier === tier)!.floor;
}

/** Whether `to` is a higher rank than `from`, and whether it is a whole new level. */
export function promotion(from: Rank, to: Rank): 'level' | 'tier' | null {
  if (to.level === null) return null;
  if (from.level === null) return 'level';
  const levels = LEVELS.indexOf(to.level) - LEVELS.indexOf(from.level);
  if (levels !== 0) return levels > 0 ? 'level' : null;
  return (to.tier ?? 0) > (from.tier ?? 0) ? 'tier' : null;
}

export interface BarsInput {
  bars: number;
  played: number;
  /** Ranked wins in a row on this ladder before this match. */
  streak: number;
  won: boolean;
  /** Average bars of each side. */
  teamBars: number;
  opponentBars: number;
}

/**
 * One win is one bar up and one loss is one bar down, so the empty bars are the wins still to go.
 * Extra bars come only from winning streaks and from beating a side that is a whole level above.
 * Nothing is lost in Bronze, nor against a side a whole level above.
 * The climb on the website plays by these rules too, in apps/server/src/http/website/assets/home.js.
 */
export function barsAfter({ bars, played, streak, won, teamBars, opponentBars }: BarsInput): number {
  if (played < PLACEMENT_MATCHES) return Math.max(0, bars + (won ? PLACEMENT_WIN : -PLACEMENT_LOSS));
  const outranked = rungIndex(opponentBars) - rungIndex(teamBars) >= TIERS;
  if (won) return bars + 1 + (streak + 1 >= STREAK_FROM ? 1 : 0) + (outranked ? 1 : 0);
  return outranked || bars < barsAt('silver', 1) ? bars : bars - 1;
}

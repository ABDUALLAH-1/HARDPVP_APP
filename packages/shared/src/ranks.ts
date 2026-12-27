import { rules } from './settings.ts';
import { targetBars } from './skill.ts';

export const LEVELS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master', 'hardinet'] as const;
export type Level = (typeof LEVELS)[number];
/** 1 is the lowest tier of a level, 3 the highest. */
export type Tier = 1 | 2 | 3;
/** Every level but the top one, which has no tiers. */
export type TieredLevel = Exclude<Level, 'hardinet'>;

/** One win fills one bar. Unless an owner changes it, every level asks for one more win per tier than the level before it. */
export const barsPerTier = (): Record<TieredLevel, number> => ({
  bronze: rules.barsBronze,
  silver: rules.barsSilver,
  gold: rules.barsGold,
  platinum: rules.barsPlatinum,
  diamond: rules.barsDiamond,
  master: rules.barsMaster,
});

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
function makeRungs(): readonly Rung[] {
  let floor = 0;
  return (Object.entries(barsPerTier()) as [TieredLevel, number][]).flatMap(([level, size]) =>
    ([1, 2, 3] as const).map((tier) => {
      const rung = { level, tier, floor, size };
      floor += size;
      return rung;
    }),
  );
}
let made = { sizes: '', rungs: [] as readonly Rung[] };
/** Kept until the rules change, because whole leaderboards ask for it. */
function rungs(): readonly Rung[] {
  const sizes = Object.values(barsPerTier()).join();
  if (made.sizes !== sizes) made = { sizes, rungs: makeRungs() };
  return made.rungs;
}
/** Bars it takes to fill every rank up to Master III. */
export const hardinetBars = (): number => rungs().at(-1)!.floor + rungs().at(-1)!.size;

const rungIndex = (bars: number): number => {
  if (bars >= hardinetBars()) return rungs().length;
  return rungs().findLastIndex((r) => bars >= r.floor);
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
  const placementsLeft = Math.max(0, rules.placementMatches - played);
  if (placementsLeft > 0) {
    return { level: null, tier: null, label: 'Not placed yet', filled: played, size: rules.placementMatches, next: null, placementsLeft };
  }
  const index = rungIndex(bars);
  const top = rungs().at(-1)!;
  if (index === rungs().length && place != null && place <= rules.hardinetSlots) {
    return { level: 'hardinet', tier: null, label: LEVEL_LABEL.hardinet, filled: top.size, size: top.size, next: null, placementsLeft: 0 };
  }
  const rung = rungs()[index] ?? top;
  const above = rungs()[index + 1];
  const needed = above ? above.floor : Math.max(hardinetBars(), (lastSlotBars ?? 0) + 1);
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
  return level === 'hardinet' ? hardinetBars() : rungs().find((r) => r.level === level && r.tier === tier)!.floor;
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
  /** Ranked Matches on this Ladder before this one. */
  played: number;
  won: boolean;
  /** The rating after this Match. */
  rating: number;
}
/** Why a Match moved the Bars by something else than one. The result screen says it in words. */
export const BARS_REASONS = ['placed', 'above', 'shield', 'bronze', 'below'] as const;
export type BarsReason = (typeof BARS_REASONS)[number];

/**
 * One win is one Bar up and one loss is one Bar down, so the empty Bars are the wins still to go. That part is no
 * setting. Somebody whose Skill is far above their Rank climbs faster and loses nothing, and somebody far below it
 * falls faster. Placement Matches move nothing until the last one, which gives the first Rank.
 * The climb on the website plays by these rules too, in apps/server/src/http/website/assets/home.js.
 */
export function barsAfter({ bars, played, won, rating }: BarsInput): { bars: number; why: BarsReason | null } {
  const target = targetBars(rating);
  if (played < rules.placementMatches) {
    if (played + 1 < rules.placementMatches) return { bars, why: null };
    // A cautious first Rank: everybody climbs from it, and nobody starts above Silver III.
    const first = Math.round(target / 2 + rules.rankMiddle / 5);
    return { bars: Math.min(barsAt('gold', 1) - 1, first), why: 'placed' };
  }
  const gap = target - bars;
  if (won) return gap > rules.climbFrom ? { bars: bars + 2, why: 'above' } : { bars: bars + 1, why: null };
  if (rules.bronzeSafe && bars < barsAt('silver', 1)) return { bars, why: 'bronze' };
  if (gap > rules.shieldFrom) return { bars, why: 'shield' };
  if (gap < -rules.dropFrom) return { bars: Math.max(0, bars - 2), why: 'below' };
  return { bars: Math.max(0, bars - 1), why: null };
}

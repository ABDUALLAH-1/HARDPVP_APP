export const TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master', 'hard'] as const;
export type Tier = (typeof TIERS)[number];

export const START_RATING = 1000;
export const PLACEMENT_MATCHES = 5;
export const HARD_SLOTS = 10;

const TIER_FLOOR: Record<Exclude<Tier, 'hard'>, number> = {
  bronze: 0,
  silver: 900,
  gold: 1050,
  platinum: 1200,
  diamond: 1350,
  master: 1500,
};

export const TIER_LABEL: Record<Tier, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  platinum: 'Platinum',
  diamond: 'Diamond',
  master: 'Master',
  hard: 'HARD',
};

export interface Rank {
  /** null while the player is still in placement matches. */
  tier: Tier | null;
  /** 3 is the lowest step of a tier, 1 the highest. null where a tier has no steps. */
  step: 1 | 2 | 3 | null;
  label: string;
  /** Progress to the next step, 0 to 1. */
  progress: number;
  placementsLeft: number;
}

export interface RankInput {
  rating: number;
  played: number;
  /** 1-based place on the ladder, when known. */
  place?: number | null;
}

export function rankOf({ rating, played, place }: RankInput): Rank {
  const placementsLeft = Math.max(0, PLACEMENT_MATCHES - played);
  if (placementsLeft > 0) {
    return {
      tier: null,
      step: null,
      label: 'Not placed yet',
      progress: played / PLACEMENT_MATCHES,
      placementsLeft,
    };
  }
  if (rating >= TIER_FLOOR.master) {
    const hard = place != null && place <= HARD_SLOTS;
    const tier = hard ? 'hard' : 'master';
    return { tier, step: null, label: TIER_LABEL[tier], progress: 1, placementsLeft: 0 };
  }
  const order = ['diamond', 'platinum', 'gold', 'silver', 'bronze'] as const;
  const tier = order.find((t) => rating >= TIER_FLOOR[t]) ?? 'bronze';
  const floor = TIER_FLOOR[tier];
  const next = order.indexOf(tier) === 0 ? TIER_FLOOR.master : TIER_FLOOR[order[order.indexOf(tier) - 1]!];
  // Bronze runs from 0, but its steps cover only the 150 points under Silver.
  const stepFloor = tier === 'bronze' ? next - 150 : floor;
  const size = (next - stepFloor) / 3;
  const into = Math.max(0, rating - stepFloor);
  const index = Math.min(2, Math.floor(into / size));
  const step = (3 - index) as 1 | 2 | 3;
  return {
    tier,
    step,
    label: `${TIER_LABEL[tier]} ${'I'.repeat(step)}`,
    progress: Math.min(1, (into - index * size) / size),
    placementsLeft: 0,
  };
}

/** Bigger swings while a player's level is still unknown. */
export function kFactor(played: number): number {
  if (played < PLACEMENT_MATCHES) return 80;
  if (played < 30) return 40;
  return 28;
}

export function expectedScore(own: number, opponent: number): number {
  return 1 / (1 + 10 ** ((opponent - own) / 400));
}

export interface RatingChangeInput {
  rating: number;
  played: number;
  teamRating: number;
  opponentRating: number;
  won: boolean;
}

/** Every win gains at least 1 point and every loss costs at least 1. Rating never drops below 0. */
export function ratingChange(input: RatingChangeInput): number {
  const expected = expectedScore(input.teamRating, input.opponentRating);
  const raw = Math.round(kFactor(input.played) * ((input.won ? 1 : 0) - expected));
  if (input.won) return Math.max(1, raw);
  return Math.max(-input.rating, Math.min(-1, raw)) || 0;
}

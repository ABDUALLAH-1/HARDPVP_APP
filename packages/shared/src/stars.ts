import { z } from 'zod';
import { LEVELS } from './levels.ts';
import { barsAt } from './ranks.ts';
import type { Ladder } from './modes.ts';
import { rules, type NumberSetting, type Settings, type StarSetting } from './settings.ts';
import type { MemberTier } from './store.ts';

/** The six icons of Hard Stars, from the first to the last. */
export const STAR_STEPS = ['spark', 'bright', 'pile', 'chest', 'vault', 'shooting'] as const;
export type StarStep = (typeof STAR_STEPS)[number];

type Numbers = Pick<Settings, StarSetting & NumberSetting>;

/** How many Hard Stars somebody has to have collected for each icon. */
export const starSteps = (from: Numbers = rules): number[] => [
  0, from.starStep2, from.starStep3, from.starStep4, from.starStep5, from.starStep6,
];
/** Counts what was ever collected, so spending never takes an icon away and nobody has to save up to keep it. */
export const starStep = (total: number): number => Math.max(0, starSteps().findLastIndex((needed) => total >= needed));

// ---------------------------------------------------------------- earning

export const STAR_EARNINGS = ['win', 'loss', 'daily', 'mission', 'week', 'level', 'first'] as const;
export interface StarEarning {
  kind: (typeof STAR_EARNINGS)[number];
  amount: number;
}
/** Why staff change a balance. Only `bought` counts as sold. */
export const STAR_CHANGES = ['bought', 'gift', 'refund', 'fix'] as const;
export type StarChange = (typeof STAR_CHANGES)[number];
export type StarKind = StarEarning['kind'] | StarChange | 'event' | StarSpending;
/** What Hard Stars are spent on. */
export const STAR_SPENDINGS = ['clan', 'number', 'cosmetic', 'bundle', 'member'] as const;
export type StarSpending = (typeof STAR_SPENDINGS)[number];

export interface Stars {
  balance: number;
  /** Everything ever collected. Only what staff take back lowers it. */
  total: number;
  /** The last day with a Ranked Match, how many days in a row that makes, and what Matches gave on it. */
  day: number;
  days: number;
  today: number;
  /** How many Levels were paid for. null before the first Match that could earn. */
  level: number | null;
  /** The first Match was paid. */
  first: boolean;
}
export const noStars = (): Stars => ({ balance: 0, total: 0, day: 0, days: 0, today: 0, level: null, first: false });

/** Days begin at midnight UTC, like the weeks of the Missions. */
export const dayOf = (now: number): number => Math.floor(now / 86_400_000);

/** A missed day costs one day of the row instead of all of it, so nobody quits over one busy evening. */
export function daysInRow(stars: Pick<Stars, 'day' | 'days'>, today: number, from: Numbers = rules): number {
  if (stars.days === 0) return 1;
  return Math.min(from.starsDailyDays, Math.max(1, stars.days + 2 - Math.max(1, today - stars.day)));
}
export const dailyStars = (days: number, from: Numbers = rules): number =>
  from.starsDaily + from.starsDailyStep * (Math.min(days, from.starsDailyDays) - 1);

/** How many Levels somebody has reached for good. Placement Matches do not count yet. */
export const levelsReached = (ladders: Record<Ladder, { peak: number; played: number }>): number =>
  Math.max(
    ...Object.values(ladders).map(({ peak, played }) =>
      played < rules.placementMatches ? 0 : LEVELS.findLastIndex((level) => peak >= barsAt(level, 1)) + 1,
    ),
  );

export interface MatchForStars {
  now: number;
  ranked: boolean;
  won: boolean;
  /** Missions finished and not yet paid. */
  missions: number;
  /** This Match finished the last Mission of the week. */
  week: boolean;
  levelsBefore: number;
  levelsAfter: number;
}

/** What one finished Match gives. Returns the new state with everything already added. */
export function earnStars(before: Stars, match: MatchForStars): { stars: Stars; earned: StarEarning[] } {
  const stars = { ...before };
  const earned: StarEarning[] = [];
  const give = (kind: StarEarning['kind'], amount: number) => {
    if (amount > 0) earned.push({ kind, amount });
  };
  if (!stars.first) give('first', rules.starsFirstMatch);
  stars.first = true;
  if (match.ranked) {
    const today = dayOf(match.now);
    if (today !== stars.day || stars.days === 0) {
      stars.days = daysInRow(stars, today);
      stars.day = today;
      stars.today = 0;
      give('daily', dailyStars(stars.days));
    }
    const amount = Math.min(match.won ? rules.starsWin : rules.starsLoss, Math.max(0, rules.starsDayMax - stars.today));
    stars.today += amount;
    give(match.won ? 'win' : 'loss', amount);
  }
  give('mission', match.missions * rules.starsMission);
  if (match.week) give('week', rules.starsAllMissions);
  // Whoever played before Hard Stars came starts from the Level they already had.
  const paid = stars.level ?? match.levelsBefore;
  give('level', Math.max(0, match.levelsAfter - paid) * rules.starsLevel);
  stars.level = Math.max(paid, match.levelsAfter);
  const sum = earned.reduce((all, { amount }) => all + amount, 0);
  stars.balance += sum;
  stars.total += sum;
  return { stars, earned };
}

/** How a kind of Player plays, for the forecast staff see. */
export const STAR_PLAYERS = {
  casual: { days: 2, wins: 1, losses: 2, missions: 2 },
  active: { days: 5, wins: 2, losses: 2, missions: 3 },
  daily: { days: 7, wins: 4, losses: 4, missions: 3 },
} as const;
export type StarPlayer = keyof typeof STAR_PLAYERS;

/** Hard Stars in an ordinary week, once the row of days has settled. Gifts that come only once are left out. */
export function weeklyStars(player: StarPlayer, from: Numbers = rules): number {
  const { days, wins, losses, missions } = STAR_PLAYERS[player];
  const matches = Math.min(from.starsDayMax, wins * from.starsWin + losses * from.starsLoss) * days;
  let row = { day: 0, days: 0 };
  let bonus = 0;
  for (let week = 0; week < 8; week++) {
    bonus = 0;
    for (let i = 0; i < days; i++) {
      const day = 7 * week + Math.floor((i * 7) / days);
      row = { day, days: daysInRow(row, day, from) };
      bonus += dailyStars(row.days, from);
    }
  }
  return matches + bonus + missions * from.starsMission + (missions === 3 ? from.starsAllMissions : 0);
}

// ---------------------------------------------------------------- spending

/** The percent off right now, or 0. */
export const saleNow = (now: number, from: Pick<Settings, 'salePercent' | 'saleUntil'> = rules): number =>
  from.saleUntil === null || from.saleUntil > now ? from.salePercent : 0;
/** `off` is the percent a Membership takes off, on top of the sale. */
export const withSale = (price: number, now: number, off = 0, from: Pick<Settings, 'salePercent' | 'saleUntil'> = rules): number =>
  price === 0 ? 0 : Math.max(1, Math.floor((price * (100 - saleNow(now, from)) * (100 - off)) / 10_000));
/** The percent a Membership takes off everything but Memberships. */
export const memberOff = (tier: MemberTier | undefined): number => (tier === 'elite' ? rules.eliteOff : tier === 'plus' ? rules.plusOff : 0);
export const memberPrice = (tier: MemberTier, now: number): number => withSale(tier === 'elite' ? rules.elitePrice : rules.plusPrice, now);

/** 0 means creating a Clan is free. */
export const clanPrice = (now: number, off = 0): number => withSale(rules.clanPrice, now, off);

/** Everybody gets a random ID this long. Only when all of them are gone do new Players get a longer one. */
export const NEW_ID_DIGITS = 4;
/** The IDs for sale are the shorter ones. */
export const ID_LENGTHS = [1, 2, 3] as const;
export type IdLength = (typeof ID_LENGTHS)[number];
export const idPriceKey = (length: IdLength) => `idPrice${length}` as const;
/** What a draw for a Random ID of this length costs, or null while it is not for sale. */
export function idPrice(length: IdLength, now: number, off = 0): number | null {
  const price = rules[idPriceKey(length)];
  return price > 0 ? withSale(price, now, off) : null;
}
const agreed = z.number().int().min(1);
/** Prices only change on purpose or when a sale ends, so the price somebody agreed to travels with the purchase. */
export const drawNumberSchema = z.object({ length: z.number().int().min(1).max(3).transform((length) => length as IdLength), price: agreed });
export const buyBundleSchema = z.object({ id: z.string().max(40), price: agreed });
export const buyMemberSchema = z.object({ tier: z.enum(['plus', 'elite']), price: agreed });

export interface StarEntry {
  id: string;
  at: number;
  kind: StarKind;
  amount: number;
  /** The balance afterwards. */
  after: number;
  /** The Clan, the ID, the Cosmetic, the Bundle, the Membership, the Event or what staff wrote. */
  note: string;
}
export interface StarsPage {
  stars: Pick<Stars, 'balance' | 'total'>;
  /** The first Ranked Match of the day still gives its bonus. */
  dailyOpen: boolean;
  /** The days in a row that bonus is for, or was for. */
  days: number;
  /** What Ranked Matches gave today. */
  today: number;
  history: StarEntry[];
}

// ---------------------------------------------------------------- staff

export interface StaffStarEntry extends StarEntry {
  player: { id: string; name: string };
  by: string | null;
}
export interface ShopPage {
  /** The Hard Stars from before 0.2.0 were not converted yet, so the Store stays closed. */
  oldStars: boolean;
  /** Held by all Players together. */
  held: number;
  /** In the last 30 days. */
  earned: number;
  sold: number;
  given: number;
  spent: number;
  entries: StaffStarEntry[];
}

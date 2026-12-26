import type { Ladder } from './modes.ts';
import type { PlayerStats } from './protocol.ts';
import { HARDINET_BARS, barsAt } from './ranks.ts';

/** What a Player did in Matches this week. */
export interface WeekCounts {
  matches: number;
  wins: number;
  kills: number;
  rounds: number;
  teamWins: number;
  rankedWins: number;
}
export const newWeek = (): WeekCounts => ({ matches: 0, wins: 0, kills: 0, rounds: 0, teamWins: 0, rankedWins: 0 });

export interface Mission {
  id: string;
  counts: keyof WeekCounts;
  goal: number;
}
/** Every week has one from each row, so there is always an easy one. */
const POOL: readonly (readonly Mission[])[] = [
  [
    { id: 'play-5', counts: 'matches', goal: 5 },
    { id: 'play-8', counts: 'matches', goal: 8 },
    { id: 'rounds-15', counts: 'rounds', goal: 15 },
  ],
  [
    { id: 'kills-25', counts: 'kills', goal: 25 },
    { id: 'kills-40', counts: 'kills', goal: 40 },
    { id: 'wins-5', counts: 'wins', goal: 5 },
  ],
  [
    { id: 'ranked-5', counts: 'rankedWins', goal: 5 },
    { id: 'team-3', counts: 'teamWins', goal: 3 },
    { id: 'wins-10', counts: 'wins', goal: 10 },
  ],
];

const WEEK_MS = 7 * 86_400_000;
/** 1 January 1970 was a Thursday. Weeks start on Monday at midnight UTC. */
const FIRST_MONDAY = 4 * 86_400_000;
export const weekOf = (now: number): number => Math.floor((now - FIRST_MONDAY) / WEEK_MS);
export const weekEnds = (week: number): number => FIRST_MONDAY + (week + 1) * WEEK_MS;
export const missionsOf = (week: number): Mission[] =>
  POOL.map((row, i) => row[(week + i * Math.floor(week / row.length)) % row.length]!);

export interface MissionView extends Mission {
  done: number;
}
export interface MissionsPage {
  missions: MissionView[];
  endsAt: number;
  weeksDone: number;
}

export const BADGES = [
  'first-win', 'wins-25', 'wins-100', 'kills-100', 'kills-1000', 'streak-5', 'streak-10',
  'gold', 'diamond', 'summit', 'week-1', 'week-10', 'champion',
] as const;
export type BadgeId = (typeof BADGES)[number];

/** Worked out from what a Player has done, so nobody has to hand them out. */
export function badgesOf(player: {
  stats: PlayerStats;
  ladders: Record<Ladder, { peak: number }>;
  weeksDone: number;
  titles: number;
}): BadgeId[] {
  const { stats, ladders, weeksDone, titles } = player;
  const peak = Math.max(ladders.solo.peak, ladders.team.peak);
  const earned: Record<BadgeId, boolean> = {
    'first-win': stats.wins >= 1,
    'wins-25': stats.wins >= 25,
    'wins-100': stats.wins >= 100,
    'kills-100': stats.kills >= 100,
    'kills-1000': stats.kills >= 1_000,
    'streak-5': stats.bestStreak >= 5,
    'streak-10': stats.bestStreak >= 10,
    gold: peak >= barsAt('gold', 1),
    diamond: peak >= barsAt('diamond', 1),
    summit: peak >= HARDINET_BARS,
    'week-1': weeksDone >= 1,
    'week-10': weeksDone >= 10,
    champion: titles >= 1,
  };
  return BADGES.filter((id) => earned[id]);
}

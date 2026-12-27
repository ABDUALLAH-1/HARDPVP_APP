import type { Ladder } from './modes.ts';
import type { PlayerStats } from './protocol.ts';
import { barsAt, hardinetBars } from './ranks.ts';
import { rules, type MissionRule } from './settings.ts';

/** What a Player did in Matches this week. */
export type WeekCounts = Record<MissionRule['counts'], number>;
export const newWeek = (): WeekCounts => ({ matches: 0, wins: 0, kills: 0, rounds: 0, teamWins: 0, rankedWins: 0 });

export interface Mission extends MissionRule {
  id: string;
}

const WEEK_MS = 7 * 86_400_000;
/** 1 January 1970 was a Thursday. Weeks start on Monday at midnight UTC. */
const FIRST_MONDAY = 4 * 86_400_000;
export const weekOf = (now: number): number => Math.floor((now - FIRST_MONDAY) / WEEK_MS);
export const weekEnds = (week: number): number => FIRST_MONDAY + (week + 1) * WEEK_MS;
/** One from each list, so there is always an easy one. */
export const missionsOf = (week: number): Mission[] =>
  rules.missions.map((list, i) => {
    const mission = list[(week + i * Math.floor(week / list.length)) % list.length]!;
    return { ...mission, id: `${i}-${mission.counts}-${mission.goal}` };
  });

export interface MissionView extends Mission {
  done: number;
}
export interface MissionsPage {
  missions: MissionView[];
  endsAt: number;
  weeksDone: number;
}

/** The numbers in these names are only names: an owner can change what a Badge asks for. */
export const BADGES = [
  'first-win', 'wins-25', 'wins-100', 'kills-100', 'kills-1000', 'streak-5', 'streak-10',
  'gold', 'diamond', 'summit', 'week-1', 'week-10', 'champion', 'best-week',
] as const;
export type BadgeId = (typeof BADGES)[number];

/** Worked out from what a Player has done, so nobody has to hand them out. */
export function badgesOf(player: {
  stats: PlayerStats;
  ladders: Record<Ladder, { peak: number }>;
  weeksDone: number;
  titles: number;
  /** Weeks this Player was the Player of the Week. */
  bestWeeks: number;
}): BadgeId[] {
  const { stats, ladders, weeksDone, titles, bestWeeks } = player;
  const peak = Math.max(ladders.solo.peak, ladders.team.peak);
  const earned: Record<BadgeId, boolean> = {
    'first-win': stats.wins >= 1,
    'wins-25': stats.wins >= rules.badgeWins1,
    'wins-100': stats.wins >= rules.badgeWins2,
    'kills-100': stats.kills >= rules.badgeKills1,
    'kills-1000': stats.kills >= rules.badgeKills2,
    'streak-5': stats.bestStreak >= rules.badgeStreak1,
    'streak-10': stats.bestStreak >= rules.badgeStreak2,
    gold: peak >= barsAt('gold', 1),
    diamond: peak >= barsAt('diamond', 1),
    summit: peak >= hardinetBars(),
    'week-1': weeksDone >= 1,
    'week-10': weeksDone >= rules.badgeWeeks,
    champion: titles >= 1,
    'best-week': bestWeeks >= 1,
  };
  return BADGES.filter((id) => earned[id]);
}

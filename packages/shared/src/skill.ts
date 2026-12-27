import { rules } from './settings.ts';

/**
 * How strong somebody plays, worked out from results alone (Glicko-1). It picks opponents and pulls the Bars
 * towards the right Rank. Players never see it, staff do.
 */
export interface Skill {
  rating: number;
  /** How unsure the rating is. New Players start unsure, so their first Matches move them far. */
  unsure: number;
}

export const NEW_SKILL: Readonly<Skill> = { rating: 1500, unsure: 350 };
/** Never surer than this, so somebody who improves can always be found again. */
const SUREST = 60;
const Q = Math.LN10 / 400;

export interface SkillInput {
  own: Skill;
  /** The rest of their own Team. */
  mates?: readonly Skill[];
  /** Everybody on the other Team. */
  opponents: readonly Skill[];
  won: boolean;
  /** Rounds between the two Teams at the end, and Rounds it takes to win. Leave them out for a forfeit. */
  margin?: { rounds: number; toWin: number };
}

/** The other Team as one opponent: the average of both numbers. */
export function teamSkill(team: readonly Skill[]): Skill {
  const average = (pick: (s: Skill) => number) => team.reduce((sum, s) => sum + pick(s), 0) / team.length;
  return { rating: average((s) => s.rating), unsure: Math.sqrt(average((s) => s.unsure ** 2)) };
}

/** A clear win says slightly more than a close one: 0.85 to 1.15 of the usual step. */
function weight(margin: SkillInput['margin']): number {
  if (!margin || margin.toWin <= 1) return 1;
  const share = (margin.rounds - 1) / (margin.toWin - 1);
  return 0.85 + 0.3 * Math.min(1, Math.max(0, share));
}

export function skillAfter({ own, mates = [], opponents, won, margin }: SkillInput): Skill {
  const other = teamSkill(opponents);
  // The Teams are compared, and each Player learns their share. Comparing the Player alone would pull
  // everybody down who plays with weaker teammates: in the simulation the best never reached Master in 3v3.
  const team = teamSkill([own, ...mates]);
  const share = 1 / (mates.length + 1);
  const g = 1 / Math.sqrt(1 + (3 * Q ** 2 * other.unsure ** 2) / Math.PI ** 2);
  const expected = 1 / (1 + 10 ** ((-g * (team.rating - other.rating)) / 400));
  const learned = (Q * g * share) ** 2 * expected * (1 - expected);
  const variance = 1 / (1 / own.unsure ** 2 + learned);
  return {
    rating: own.rating + weight(margin) * Q * share * variance * g * ((won ? 1 : 0) - expected),
    unsure: Math.max(SUREST, Math.sqrt(variance)),
  };
}

/** The Bars somebody with this rating belongs at. */
export const targetBars = (rating: number): number =>
  Math.max(0, rules.rankMiddle + (rules.rankSpread * (rating - NEW_SKILL.rating)) / 200);

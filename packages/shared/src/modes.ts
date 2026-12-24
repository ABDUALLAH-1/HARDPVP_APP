export const MODES = ['1v1', '2v2', '3v3'] as const;
export type Mode = (typeof MODES)[number];

/** 1v1 and team fights are rated separately. */
export const LADDERS = ['solo', 'team'] as const;
export type Ladder = (typeof LADDERS)[number];

export type TeamIndex = 0 | 1;

export const teamSize = (mode: Mode): number => Number(mode[0]);
export const ladderOf = (mode: Mode): Ladder => (mode === '1v1' ? 'solo' : 'team');
export const otherTeam = (team: TeamIndex): TeamIndex => (team === 0 ? 1 : 0);

/** From lowest to highest. On its own because the settings need it before the Ranks can be worked out. */
export const LEVELS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master', 'hardinet'] as const;
export type Level = (typeof LEVELS)[number];

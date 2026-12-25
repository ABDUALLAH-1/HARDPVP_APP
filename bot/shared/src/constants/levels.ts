/** The Levels of the game, from the lowest to the highest, with the color their icons have in the app. */
export const GAME_LEVELS = [
  { id: 'bronze', name: 'Bronze', color: '#e08f55' },
  { id: 'silver', name: 'Silver', color: '#cbd5de' },
  { id: 'gold', name: 'Gold', color: '#ffc83d' },
  { id: 'platinum', name: 'Platinum', color: '#79f0c6' },
  { id: 'diamond', name: 'Diamond', color: '#c08bff' },
  { id: 'master', name: 'Master', color: '#ff6b72' },
  { id: 'hardinet', name: 'HARDINET', color: '#5de0e6' },
] as const;

export type GameLevel = (typeof GAME_LEVELS)[number]['id'];

/** 0 for Bronze. -1 for a Player who has no Rank yet. */
export const levelIndex = (level: string | null | undefined): number => GAME_LEVELS.findIndex((l) => l.id === level);

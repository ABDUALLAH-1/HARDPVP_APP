import { afterEach, describe, expect, it } from 'vitest';
import {
  barsAfter,
  hardinetBars,
  publicRules,
  rules,
  setRules,
  settingsSchema,
  barsAt,
  defaultSettings,
  distance,
  promotion,
  rankOf,
  teleportTarget,
  toMapPosition,
  toPoint,
  toWorldPosition,
} from '../src/index.ts';

describe('ranks', () => {
  const placed = (bars: number, extra = {}) => rankOf({ bars, played: 9, place: 40, ...extra });

  it('hides the rank until five matches are played', () => {
    expect(rankOf({ bars: 60, played: 4 })).toMatchObject({ level: null, filled: 4, size: 5, placementsLeft: 1 });
    expect(rankOf({ bars: 13, played: 5 })).toMatchObject({ level: 'silver', placementsLeft: 0 });
  });

  it('climbs three tiers in every level, each level with more bars than the last', () => {
    const labels = [...new Set(Array.from({ length: hardinetBars() + 1 }, (_, bars) => placed(bars, { place: 1 }).label))];
    expect(labels.slice(0, 5)).toEqual(['Bronze I', 'Bronze II', 'Bronze III', 'Silver I', 'Silver II']);
    expect(labels.slice(-3)).toEqual(['Master II', 'Master III', 'HARDINET']);
    expect(labels).toHaveLength(19);
    expect([0, 9, 21, 36, 54, 75].map((bars) => placed(bars).size)).toEqual([3, 4, 5, 6, 7, 8]);
  });

  it('says how many wins the next rank is away', () => {
    expect(placed(28)).toMatchObject({ label: 'Gold II', filled: 2, size: 5, next: { label: 'Gold III', bars: 3 } });
    expect(placed(35)).toMatchObject({ label: 'Gold III', filled: 4, next: { label: 'Platinum I', bars: 1 } });
    for (let bars = 0; bars < hardinetBars(); bars++) {
      const { next, label } = placed(bars, { place: 1 });
      expect(placed(bars + next!.bars, { place: 1 }).label).toBe(next!.label);
      expect(placed(bars + next!.bars - 1, { place: 1 }).label).toBe(label);
    }
  });

  it('gives HARDINET only to the best ten', () => {
    expect(placed(hardinetBars(), { place: 10 })).toMatchObject({ label: 'HARDINET', next: null });
    expect(placed(hardinetBars() + 5, { place: 11, lastSlotBars: hardinetBars() + 7 })).toMatchObject({
      label: 'Master III',
      filled: 8,
      size: 8,
      next: { label: 'HARDINET', bars: 3 },
    });
    expect(placed(60, { place: 1 }).label).toBe('Diamond I');
  });

  it('knows a new level from a new tier', () => {
    expect(promotion(placed(35), placed(36))).toBe('level');
    expect(promotion(placed(25), placed(26))).toBe('tier');
    expect(promotion(placed(26), placed(25))).toBe(null);
    expect(promotion(placed(36), placed(35))).toBe(null);
    expect(promotion(rankOf({ bars: 17, played: 4 }), placed(21))).toBe('level');
    expect(promotion(placed(98), placed(99, { place: 1 }))).toBe('level');
  });

  it('can put someone at the start of a rank', () => {
    expect(placed(barsAt('platinum', 2))).toMatchObject({ label: 'Platinum II', filled: 0 });
  });
});

describe('bars after a match', () => {
  const base = { bars: 28, played: 50, streak: 0, teamBars: 28, opponentBars: 28 };
  it('moves one bar per match', () => {
    expect(barsAfter({ ...base, won: true })).toBe(29);
    expect(barsAfter({ ...base, won: false })).toBe(27);
  });
  it('fills one more from the third win in a row', () => {
    expect([0, 1, 2, 3].map((streak) => barsAfter({ ...base, streak, won: true }))).toEqual([29, 29, 30, 30]);
  });
  it('is kind to whoever meets a side a whole level above', () => {
    expect(barsAfter({ ...base, opponentBars: 43, won: true })).toBe(30);
    expect(barsAfter({ ...base, opponentBars: 43, won: false })).toBe(28);
    expect(barsAfter({ ...base, opponentBars: 40, won: false })).toBe(27);
  });
  it('takes nothing in Bronze', () => {
    expect(barsAfter({ ...base, bars: 8, teamBars: 8, opponentBars: 8, won: false })).toBe(8);
    expect(barsAfter({ ...base, bars: 9, teamBars: 9, opponentBars: 9, won: false })).toBe(8);
  });
  it('sorts new players from Bronze to Gold in five matches', () => {
    const after = (wins: number) => {
      let bars = rules.startBars;
      for (let played = 0; played < 5; played++) bars = barsAfter({ ...base, bars, played, won: played < wins });
      return rankOf({ bars, played: 5 }).label;
    };
    expect([0, 1, 2, 3, 4, 5].map(after)).toEqual(['Bronze II', 'Silver I', 'Silver II', 'Gold I', 'Gold II', 'Gold III']);
  });
});

describe('rules an owner changes', () => {
  afterEach(() => setRules(defaultSettings()));
  const base = { bars: 28, played: 50, streak: 5, teamBars: 28, opponentBars: 60 };

  it('moves the ranks, the bars and the badges', () => {
    setRules({ barsBronze: 1, barsSilver: 2, placementMatches: 1, streakBonus: 0, upsetBonus: 3, bronzeSafe: false });
    expect(barsAt('gold', 1)).toBe(9);
    expect(rankOf({ bars: 9, played: 1 }).label).toBe('Gold I');
    expect(barsAfter({ ...base, won: true })).toBe(32);
    expect(barsAfter({ ...base, bars: 0, teamBars: 0, opponentBars: 0, won: false })).toBe(0);
    expect(barsAfter({ ...base, bars: 2, teamBars: 2, opponentBars: 2, won: false })).toBe(1);
  });

  it('gives the app nothing about what looks suspicious', () => {
    const shown = publicRules(defaultSettings());
    expect(shown.placementMatches).toBe(5);
    expect(Object.keys(shown).filter((key) => /burst|trade|warning|map/.test(key))).toEqual([]);
  });

  it('refuses numbers out of range and links that are not web links', () => {
    for (const wrong of [{ barsGold: 0 }, { roundsToWin: 2.5 }, { discordUrl: 'javascript:alert(1)' }, { missions: [[], [], []] }]) {
      expect(settingsSchema.safeParse(wrong).success).toBe(false);
    }
  });
});

describe('coordinates', () => {
  const { mapSize } = defaultSettings();
  it('turns a reported location into map coordinates and back', () => {
    const point = { x: 1555.5, z: 3847.2 };
    const position = toMapPosition(point, mapSize)!;
    expect(position).toEqual({ kind: 'map', x: 0.29048, y: 0.71843 });
    expect(distance(point, toPoint(position, mapSize))).toBeLessThan(0.1);
  });
  it('gives no map coordinates for a place outside the map image, instead of moving it to the edge', () => {
    expect(toMapPosition({ x: 1000, z: mapSize + 1 }, mapSize)).toBeNull();
    expect(toMapPosition({ x: -1, z: 1000 }, mapSize)).toBeNull();
  });
  it('turns a reported location into an exact in-game position and back', () => {
    const point = { x: 1300, z: 3400 };
    const position = toWorldPosition(point, 56);
    expect(teleportTarget(position)).toBe('-2158.2,56,-2826.2');
    expect(distance(point, toPoint(position, mapSize))).toBeLessThan(0.1);
  });
  it('writes the two forms :tpc accepts', () => {
    expect(teleportTarget({ kind: 'map', x: 0.5, y: 0.123456789 })).toBe('0.5,0.12346');
    expect(teleportTarget({ kind: 'world', x: -10, y: 55.126, z: 300 })).toBe('-10,55.13,300');
  });
  it('puts 0,0 at the top left corner of the map', () => {
    expect(toPoint({ kind: 'map', x: 0, y: 0 }, mapSize)).toEqual({ x: 0, z: 0 });
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import {
  STAR_PLAYERS, clanPrice, dailyStars, daysInRow, defaultSettings, earnStars, idPrice, levelsReached, noStars, saleNow,
  setRules, starStep, weeklyStars, type MatchForStars, type Stars,
} from '../src/index.ts';

const DAY = 86_400_000;
const NOON = 20_000 * DAY + DAY / 2;
const match = (over: Partial<MatchForStars> = {}): MatchForStars => ({
  now: NOON, ranked: true, won: true, missions: 0, week: false, levelsBefore: 0, levelsAfter: 0, ...over,
});
const old = (over: Partial<Stars> = {}): Stars => ({ ...noStars(), first: true, level: 0, ...over });
const kinds = (earned: { kind: string; amount: number }[]) => Object.fromEntries(earned.map((e) => [e.kind, e.amount]));

afterEach(() => setRules(defaultSettings()));

describe('earning Hard Stars', () => {
  it('pays the first Match, the day and the win at once', () => {
    const { stars, earned } = earnStars(noStars(), match());
    expect(kinds(earned)).toEqual({ first: 100, daily: 10, win: 10 });
    expect(stars).toMatchObject({ balance: 120, total: 120, days: 1, today: 10 });
  });

  it('stops at the most a day gives, and starts again the next day', () => {
    let stars = old();
    for (let i = 0; i < 9; i++) stars = earnStars(stars, match()).stars;
    expect(stars.today).toBe(50);
    expect(stars.balance).toBe(60);
    expect(kinds(earnStars(stars, match()).earned)).toEqual({});
    expect(kinds(earnStars(stars, match({ now: NOON + DAY, won: false })).earned)).toEqual({ daily: 15, loss: 3 });
  });

  it('gives an Unranked Match only what it finishes', () => {
    expect(kinds(earnStars(old(), match({ ranked: false, missions: 2, week: true })).earned)).toEqual({ mission: 120, week: 100 });
  });

  it('forgives a missed day', () => {
    expect(daysInRow({ day: 10, days: 5 }, 11)).toBe(6);
    expect(daysInRow({ day: 10, days: 5 }, 12)).toBe(5);
    expect(daysInRow({ day: 10, days: 5 }, 14)).toBe(3);
    expect(daysInRow({ day: 10, days: 5 }, 60)).toBe(1);
    expect(daysInRow({ day: 10, days: 7 }, 11)).toBe(7);
    expect(dailyStars(7)).toBe(40);
  });

  it('pays every Level once and none that was there before', () => {
    const first = earnStars(old({ level: null }), match({ levelsBefore: 3, levelsAfter: 4 }));
    expect(kinds(first.earned).level).toBe(100);
    expect(kinds(earnStars(first.stars, match({ levelsBefore: 4, levelsAfter: 4 })).earned).level).toBeUndefined();
    expect(levelsReached({ solo: { peak: 500, played: 1 }, team: { peak: 0, played: 50 } })).toBe(1);
  });
});

describe('the economy', () => {
  it('lets every kind of Player reach a Clan, and the busiest ones do not get there in days', () => {
    const weeks = (player: keyof typeof STAR_PLAYERS) => clanPrice(NOON) / weeklyStars(player);
    expect(weeks('active')).toBeGreaterThan(3);
    expect(weeks('active')).toBeLessThan(4);
    expect(weeks('daily')).toBeGreaterThan(2);
    expect(weeks('casual')).toBeLessThan(16);
  });

  it('puts a sale on Clans and IDs until it ends', () => {
    setRules({ salePercent: 25, saleUntil: NOON });
    expect(saleNow(NOON - 1)).toBe(25);
    expect(clanPrice(NOON - 1)).toBe(1500);
    expect(idPrice(777, NOON - 1)).toBe(6000);
    expect(clanPrice(NOON)).toBe(2000);
    setRules({ clanPrice: 0, idPrice3: 0 });
    expect(clanPrice(0)).toBe(0);
    expect(idPrice(777, 0)).toBeNull();
    expect(idPrice(1_234_567, 0)).toBeNull();
  });

  it('shows the icon of everything ever collected', () => {
    expect([0, 99, 100, 1000, 39_999, 40_000].map(starStep)).toEqual([0, 0, 1, 2, 4, 5]);
    expect(starStep(-50)).toBe(0);
  });
});

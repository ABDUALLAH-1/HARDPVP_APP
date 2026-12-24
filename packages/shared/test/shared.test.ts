import { describe, expect, it } from 'vitest';
import {
  defaultSettings,
  distance,
  rankOf,
  ratingChange,
  teleportTarget,
  toMapPosition,
  toPoint,
} from '../src/index.ts';

describe('ranks', () => {
  it('hides the rank until five matches are played', () => {
    expect(rankOf({ rating: 1900, played: 4 })).toMatchObject({ tier: null, placementsLeft: 1 });
    expect(rankOf({ rating: 1000, played: 5 })).toMatchObject({ tier: 'silver' });
  });

  it('climbs through three steps in a tier', () => {
    const labels = [1050, 1099, 1100, 1150, 1199, 1200].map((rating) => rankOf({ rating, played: 9 }).label);
    expect(labels).toEqual(['Gold III', 'Gold III', 'Gold II', 'Gold I', 'Gold I', 'Platinum III']);
  });

  it('keeps very low ratings in the lowest step', () => {
    expect(rankOf({ rating: 0, played: 50 })).toMatchObject({ label: 'Bronze III', progress: 0 });
  });

  it('gives HARD only to the best ten Master players', () => {
    expect(rankOf({ rating: 1600, played: 40, place: 10 }).label).toBe('HARD');
    expect(rankOf({ rating: 1600, played: 40, place: 11 }).label).toBe('Master');
    expect(rankOf({ rating: 1300, played: 40, place: 1 }).label).toBe('Platinum I');
  });
});

describe('rating changes', () => {
  const base = { rating: 1000, played: 50, teamRating: 1000, opponentRating: 1000 };
  it('is even for an even fight', () => {
    expect(ratingChange({ ...base, won: true })).toBe(14);
    expect(ratingChange({ ...base, won: false })).toBe(-14);
  });
  it('pays more for beating someone stronger', () => {
    const upset = ratingChange({ ...base, opponentRating: 1400, won: true });
    const expected = ratingChange({ ...base, opponentRating: 600, won: true });
    expect(upset).toBeGreaterThan(20);
    expect(expected).toBeGreaterThanOrEqual(1);
    expect(expected).toBeLessThan(4);
  });
  it('never drops below zero', () => {
    expect(ratingChange({ ...base, rating: 3, teamRating: 3, opponentRating: 0, won: false })).toBe(-3);
    expect(ratingChange({ ...base, rating: 0, won: false })).toBe(0);
  });
});

describe('coordinates', () => {
  const { mapSize } = defaultSettings();
  it('turns a reported location into map coordinates and back', () => {
    const point = { x: 1084.965, z: -302.28 };
    const position = toMapPosition(point, mapSize);
    expect(distance(point, toPoint(position, mapSize))).toBeLessThan(0.1);
  });
  it('writes the two forms :tpc accepts', () => {
    expect(teleportTarget({ kind: 'map', x: 0.5, y: 0.123456789 })).toBe('0.5,0.12346');
    expect(teleportTarget({ kind: 'world', x: -10, y: 55.126, z: 300 })).toBe('-10,55.13,300');
  });
  it('puts the middle of the map at 0,0', () => {
    expect(toPoint({ kind: 'map', x: 0.5, y: 0.5 }, mapSize)).toEqual({ x: 0, z: 0 });
  });
});

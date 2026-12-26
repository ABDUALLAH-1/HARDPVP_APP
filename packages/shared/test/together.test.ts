import { describe, expect, it } from 'vitest';
import { champion, makeBracket, missionsOf, nextInBracket, settleBracket, weekEnds, weekOf } from '../src/index.ts';

const teams = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

describe('brackets', () => {
  it('lets the strongest win every size of bracket, meeting the second best in the final', () => {
    for (let n = 2; n <= 32; n++) {
      let bracket = makeBracket(teams(n));
      const strength = (id: string | null) => Number(id!.slice(1));
      let played = 0;
      for (const [round, matches] of bracket.entries()) {
        for (const index of matches.keys()) {
          const { teams: pair, winner } = bracket[round]![index]!;
          if (winner) continue;
          expect(pair).not.toContain(null);
          if (round === bracket.length - 1) expect(pair.map(strength).sort((a, b) => a - b)).toEqual([1, 2]);
          bracket = settleBracket(bracket, round, index, strength(pair[0]) < strength(pair[1]) ? pair[0]! : pair[1]!, [3, 0]);
          played++;
        }
      }
      expect(champion(bracket)).toBe('t1');
      expect(played).toBe(n - 1);
    }
  });

  it('knows who a team plays next', () => {
    const bracket = makeBracket(teams(3));
    const index = bracket[0]!.findIndex((m) => m.teams.includes('t2'));
    expect(nextInBracket(bracket, 't2')).toEqual({ round: 0, index });
    // The best team waits for its opponent.
    expect(nextInBracket(bracket, 't1')).toBeNull();
    const next = settleBracket(bracket, 0, index, 't3', [3, 1]);
    expect(nextInBracket(next, 't2')).toBeNull();
    expect(nextInBracket(next, 't1')).toEqual({ round: 1, index: 0 });
  });
});

describe('missions', () => {
  it('start again on Monday at midnight UTC', () => {
    const sunday = Date.UTC(2026, 11, 27, 23, 59, 59);
    const monday = Date.UTC(2026, 11, 28);
    expect(weekOf(monday)).toBe(weekOf(sunday) + 1);
    expect(weekEnds(weekOf(sunday))).toBe(monday);
  });

  it('are three different ones, and change from week to week', () => {
    for (let week = 2_900; week < 3_000; week++) {
      const ids = missionsOf(week).map((m) => m.id);
      expect(new Set(ids).size).toBe(3);
      expect(ids).not.toEqual(missionsOf(week + 1).map((m) => m.id));
    }
  });
});

import { targetBars } from '@hardpvp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Store, newPlayer, type MatchDoc } from '../src/db/store.ts';
import { StaffAccess } from '../src/services/access.ts';
import { People } from '../src/services/people.ts';
import { nowhere } from './nowhere.ts';
import { simulate } from '../src/sim/ranks.ts';

describe('ranks after weeks of fights between invented players', () => {
  it.each(['1v1', '2v2'] as const)('spreads %s players out in the right order', (mode) => {
    const { levels, order, players } = simulate({ mode, players: 40, matches: 120, seed: 4 });
    expect(order).toBeGreaterThan(0.85);
    expect(levels.master + levels.hardinet).toBeLessThan(0.25);
    expect(levels.silver + levels.gold).toBeGreaterThan(0.3);
    const best = players.reduce((a, b) => (a.truth > b.truth ? a : b));
    expect(best.bars).toBeGreaterThan(targetBars(1700));
  });
});

const uri = process.env.TEST_MONGODB_URI;
describe.skipIf(!uri)('skill from matches already played', () => {
  const store = new Store(uri ?? 'mongodb://127.0.0.1', `skill-${Date.now()}`);
  beforeAll(async () => {
    const player = (id: string, number: number) =>
      newPlayer(id, number, { id: `d${id}`, username: id, name: id, avatarUrl: '', checkedAt: 0 }, 0);
    await store.playerWrites.insertMany(
      ['a', 'b', 'c'].map((id, i) => {
        const doc = player(id, i + 1);
        return { ...doc, ladders: { ...doc.ladders, solo: { ...doc.ladders.solo, bars: 30, peak: 33, played: 9 } } };
      }),
    );
    const match = (n: number, winner: 0 | 1 | null, extra: Partial<MatchDoc> = {}): MatchDoc => ({
      _id: `m${n}`, mode: '1v1', ranked: true, arenaId: null, arenaName: '', startedAt: n, endedAt: n, winner, reason: 'score', score: [3, 1],
      players: ['a', 'b'].map((id, team) => ({ id, name: id, avatarUrl: '', team: team as 0 | 1, kills: 0, deaths: 0, forfeited: false, bars: 1 })),
      rounds: [],
      ...extra,
    });
    await store.matches.insertMany([
      match(1, 0), match(2, 0), match(3, 0), match(4, null), match(5, 1, { ranked: false }),
    ]);
    await store.open();
  });
  afterAll(() => store.close());

  it('works the skill out once and moves no rank', async () => {
    const [a, b, c] = await Promise.all(['a', 'b', 'c'].map((id) => store.players.findOne({ _id: id })));
    expect(a!.ladders.solo.skill!.rating).toBeGreaterThan(1600);
    expect(b!.ladders.solo.skill!.rating).toBeLessThan(1400);
    expect(c!.ladders.solo.skill).toBeUndefined();
    expect([a, b, c].map((p) => p!.ladders.solo.bars)).toEqual([30, 30, 30]);
    await store.playerWrites.updateOne({ _id: 'a' }, { $set: { 'ladders.solo.skill.rating': 1 } });
    await store.open();
    expect((await store.players.findOne({ _id: 'a' }))!.ladders.solo.skill!.rating).toBe(1);
  });

  it('knows who somebody fought lately', async () => {
    const people = new People(store, Date.now, new StaffAccess({ now: Date.now, store, ownerDiscordIds: [], onChange: () => {}, alsoWatched: () => [] }), nowhere);
    const { lately, before } = await people.metLately(['a']);
    expect([[...lately], [...before]]).toEqual([['b'], ['b']]);
  });
});

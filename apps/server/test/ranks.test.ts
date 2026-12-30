import { hardinetBars } from '@hardpvp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Store, newPlayer } from '../src/db/store.ts';
import { StaffAccess } from '../src/services/access.ts';
import { People } from '../src/services/people.ts';
import { nowhere } from './nowhere.ts';

const uri = process.env.TEST_MONGODB_URI;

describe.skipIf(!uri)('ranks in the database', () => {
  const store = new Store(uri ?? 'mongodb://127.0.0.1', `ranks-${Date.now()}`);
  const people = new People(store, Date.now, new StaffAccess({ now: Date.now, store, ownerDiscordIds: [], onChange: () => {}, alsoWatched: () => [] }), nowhere);
  const player = (number: number, solo: Record<string, unknown>) => {
    const id = `p${number}`;
    const doc = newPlayer(id, number, { id: `d${number}`, username: id, name: id, avatarUrl: '', checkedAt: 0 }, 0);
    const roblox = { id: `r${number}`, username: id, displayName: id, bodyUrl: '', linkedAt: 0, avatarAt: 0 };
    return { ...doc, roblox, ladders: { ...doc.ladders, solo: { wins: 0, losses: 0, streak: 0, ...solo } } } as typeof doc;
  };
  const label = async (id: string) => people.rank((await store.players.findOne({ _id: id }))!, 'solo').label;

  beforeAll(async () => {
    await store.playerWrites.insertMany([
      { ...player(1, { rating: 1160, peak: 1360, played: 12, wins: 7, losses: 5 }) },
      { ...player(2, { rating: 1000, peak: 1000, played: 0 }) },
      { ...player(3, { rating: 100, peak: 1000, played: 30 }) },
      { ...player(4, { rating: 2400, peak: 2400, played: 90 }) },
    ]);
    await store.open();
    await people.open();
  });
  afterAll(() => store.close());

  it('turns the rating points of older versions into the same rank', async () => {
    expect(await Promise.all(['p1', 'p2', 'p3', 'p4'].map(label))).toEqual(['Gold III', 'Not placed yet', 'Bronze I', 'Master III']);
    const first = (await store.players.findOne({ _id: 'p1' }))!;
    expect(first.ladders.solo).toEqual({ bars: 31, peak: 54, streak: 0, played: 12, wins: 7, losses: 5 });
    await store.playerWrites.updateOne({ _id: 'p1' }, { $set: { 'ladders.solo.bars': 40 } });
    await store.open();
    expect((await store.players.findOne({ _id: 'p1' }))!.ladders.solo.bars).toBe(40);
  });

  it('hands out ten HARDINET places, and the eleventh sees how far away one is', async () => {
    const bars = (i: number) => hardinetBars() + 20 - i;
    await store.playerWrites.insertMany(
      Array.from({ length: 12 }, (_, i) => player(100 + i, { bars: bars(i), peak: bars(i), played: 200 })),
    );
    await people.refreshBest();
    expect(await label('p100')).toBe('HARDINET');
    expect(await label('p109')).toBe('HARDINET');
    expect(await label('p110')).toBe('Master III');
    const eleventh = (await store.players.findOne({ _id: 'p110' }))!;
    expect(people.rank(eleventh, 'solo').next).toEqual({ label: 'HARDINET', bars: 2 });
    // Two bars later the place is theirs, before anything is read from the database again.
    eleventh.ladders.solo.bars += 2;
    expect(people.rank(eleventh, 'solo').label).toBe('HARDINET');
    const viewer = (await store.players.findOne({ _id: 'p100' }))!;
    const profile = await people.profile((await store.players.findOne({ _id: 'p110' }))!, viewer, 'offline');
    expect(profile.ladders.solo).toMatchObject({ place: 11, best: { label: 'Master III' } });
  });

  it('keeps the other rules when a saved one no longer fits', async () => {
    await store.state.updateOne({ _id: 'settings' }, { $set: { value: { roundsToWin: 5, acceptSeconds: 9999 } } }, { upsert: true });
    expect(await store.loadSettings()).toMatchObject({ roundsToWin: 5, acceptSeconds: 15 });
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Store, newPlayer } from '../src/db/store.ts';

const uri = process.env.TEST_MONGODB_URI;

describe.skipIf(!uri)('Random IDs', () => {
  const store = new Store(uri ?? 'mongodb://127.0.0.1', `ids-${Date.now()}`);
  const add = (id: string, number: number, oldNumbers?: number[]) =>
    store.playerWrites.insertOne({ ...newPlayer(id, number, { id, username: id, name: id, avatarUrl: '', checkedAt: 0 } as never, 0), ...(oldNumbers && { oldNumbers }) });
  const all = async () => new Map((await store.players.find().toArray()).map((p) => [p._id, p]));
  const again = async () => {
    await store.state.deleteOne({ _id: 'randomIds' });
    await store.open();
  };

  beforeAll(async () => {
    await store.open();
    await add('early', 7);
    await add('late', 10_450);
    await add('counted', 1500);
    await add('bought', 88, [10_300]);
    await add('bought5', 54_321, [10_301]);
    for (let i = 0; i < 600; i++) await add(`p${i}`, 20_000 + i);
    await store.state.updateOne({ _id: 'settings' }, { $set: { value: { idPrice1: 0, idPrice2: 70, reservedIds: [1000] } } }, { upsert: true });
    await again();
  });
  afterAll(async () => {
    await store.db.dropDatabase();
    await store.close();
  });

  it('gives everybody 4 digits, and leaves the short ones that were bought', async () => {
    const players = await all();
    expect(players.get('bought')).toMatchObject({ number: 88, oldNumbers: [10_300] });
    const others = [...players.values()].filter((p) => p._id !== 'bought').map((p) => p.number);
    expect(others.every((n) => n > 1000 && n <= 9999 && n !== 1500)).toBe(true);
    expect(new Set(others).size).toBe(604);
    expect((await store.byNumber(10_450))?._id).toBe('late');
    expect((await store.byNumber(1500))?._id).toBe('counted');
    expect((await store.byNumber(54_321))?._id).toBe('bought5');
  });

  it('puts the free short ones on sale, with a price', async () => {
    expect(await store.byNumber(7)).toBeNull();
    expect(await store.db.collection('idsBefore').findOne({ _id: 'early' as never })).toMatchObject({ number: 7 });
    expect(await store.loadSettings()).toMatchObject({ idPrice1: 5000, idPrice2: 70 });
  });

  it('goes on after a crash without changing anybody twice', async () => {
    // Written down, but not changed yet.
    const before = await all();
    await store.playerWrites.updateOne({ _id: 'early' }, { $set: { number: 7 } });
    await again();
    const after = await all();
    expect(after.get('early')!.number).toBeGreaterThan(1000);
    for (const [id, { number }] of before) if (id !== 'early') expect(after.get(id)!.number).toBe(number);
    const numbers = [...after.values()].map((p) => p.number);
    await store.open();
    expect([...(await all()).values()].map((p) => p.number)).toEqual(numbers);
  });

  it('gives new Players 5 digits only when no 4 are left', async () => {
    expect(String(await store.newNumber())).toHaveLength(4);
    await store.playerWrites.updateOne({ _id: 'late' }, { $set: { oldNumbers: Array.from({ length: 9000 }, (_, i) => 1000 + i).filter((n) => n !== 4242) } });
    await store.playerWrites.updateMany({ number: 4242 }, { $set: { number: 99_999 } });
    expect(await store.newNumber()).toBe(4242);
    await add('last', 4242);
    expect(String(await store.newNumber())).toHaveLength(5);
  }, 20_000);
});

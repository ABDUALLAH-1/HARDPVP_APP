import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

describe.skipIf(!process.env.TEST_MONGODB_URI)('Hard Stars', () => {
  const stage = new Stage();
  let owner: TestPlayer;
  let staff: TestPlayer;
  let a: TestPlayer;
  let b: TestPlayer;
  beforeAll(async () => {
    await stage.open();
    owner = await stage.prepare();
    a = await stage.player('Alpha', '101');
    b = await stage.player('Bravo', '102');
    staff = await stage.player('Moddy', '103');
    await Promise.all([a, b].map(stage.inServer));
  });
  afterAll(() => stage.close());

  const page = (p: TestPlayer) => p.get('/v1/stars');
  const balance = async (p: TestPlayer) => (await page(p)).stars.balance;
  const give = (by: TestPlayer, to: TestPlayer, amount: number, kind = 'bought') =>
    by.do('giveStars', { playerId: to.id, amount, kind, reason: 'Order 1234' });
  const ranked = async (winner: TestPlayer, loser: TestPlayer) => {
    for (const p of [winner, loser]) expect(await p.ask({ t: 'queue.join', modes: ['1v1'], ranked: true })).toEqual({ ok: true });
    await stage.play(winner, loser);
    const shown = winner.match!.result!.stars;
    for (const p of [winner, loser]) await p.ask({ t: 'match.close' });
    await Promise.all([winner, loser].map((p) => p.until(() => stage.backend.director.busyWith(p.id) === null && p.match === null)));
    return shown;
  };
  const sum = (earned: { amount: number }[] = []) => earned.reduce((all, e) => all + e.amount, 0);

  it('pays exactly what the result screen shows', async () => {
    expect(await page(a)).toMatchObject({ stars: { balance: 0, total: 0 }, dailyOpen: true, days: 1, today: 0, history: [] });
    const shown = await ranked(a, b);
    expect(shown[a.id]!.map((e) => e.kind)).toEqual(expect.arrayContaining(['first', 'daily', 'win']));
    expect(shown[b.id]!.map((e) => e.kind)).toContain('loss');
    await expect.poll(async () => (await page(a)).history.length).toBe(shown[a.id]!.length);
    expect(await balance(a)).toBe(sum(shown[a.id]));
    expect(await page(a)).toMatchObject({ dailyOpen: false, today: 2 });
    await a.until(() => a.last('me')!.me.stars.balance === sum(shown[a.id]));

    const again = await ranked(a, b);
    expect(again[a.id]!.filter((e) => e.kind === 'first' || e.kind === 'daily')).toEqual([]);
    await expect.poll(() => balance(a)).toBe(sum(shown[a.id]) + sum(again[a.id]));
  });

  it('pays a Mission once, even when owners change the Missions', async () => {
    const one = (goal: number) => [{ counts: 'matches', goal }];
    await owner.do('settings', { missions: [one(1), one(900), one(900)] });
    // Saving one rule leaves every other as it was.
    expect(stage.backend.settings).toMatchObject({ roundsToWin: 1, acceptSeconds: 5 });
    const before = (await page(a)).history.filter((h: any) => h.kind === 'mission').length;
    await ranked(b, a);
    await owner.do('settings', { missions: [one(2), one(900), one(900)] });
    const shown = await ranked(b, a);
    expect(shown[a.id]?.some((e) => e.kind === 'mission')).toBeFalsy();
    await expect.poll(async () => (await page(a)).history.filter((h: any) => h.kind === 'mission').length).toBeLessThanOrEqual(before + 1);
  });

  it('sells a Clan for the price that was seen, and not without the Hard Stars', async () => {
    const clan = { name: 'Paid Ones', tag: 'PAID' };
    await expect(a.post('/v1/clans', clan)).rejects.toMatchObject({ code: 'price' });
    await expect(a.post('/v1/clans', { ...clan, price: 500 })).rejects.toMatchObject({ code: 'few_stars' });
    await give(owner, a, 750);
    const had = await balance(a);
    await owner.do('saveShop', { salePercent: 50 });
    await expect(a.post('/v1/clans', { ...clan, price: 500 })).rejects.toMatchObject({ code: 'price' });
    expect(await balance(a)).toBe(had);
    await a.post('/v1/clans', { ...clan, price: 250 });
    const after = await page(a);
    expect(after.stars.balance).toBe(had - 250);
    expect(after.history[0]).toMatchObject({ kind: 'clan', amount: -250, after: had - 250, note: 'Paid Ones' });
    await owner.do('saveShop', { salePercent: 0 });
  });

  it('draws a Random ID that nobody has, had or can have', async () => {
    const draw = (p: TestPlayer, length: number, price: number) => p.post('/v1/stars/number', { length, price });
    for (const p of [a, b]) await give(owner, p, 1000);
    await expect(draw(a, 3, 1)).rejects.toMatchObject({ code: 'price' });
    await owner.do('saveShop', { idPrice1: 0 });
    await expect(draw(a, 1, 1)).rejects.toMatchObject({ code: 'not_sold' });
    await expect(draw(a, 4, 300)).rejects.toThrow();
    // Two of nine are left, so they go to one Player each and then the length is gone.
    await owner.do('saveShop', { idPrice1: 10, reservedIds: [1, 2, 3, 4, 5, 6, 7] });
    const had = await balance(a);
    const [one, two] = await Promise.all([draw(a, 1, 10), draw(b, 1, 10)]);
    expect([one.number, two.number].sort()).toEqual([8, 9]);
    expect(await balance(a)).toBe(had - 10);
    await expect(draw(a, 1, 10)).rejects.toMatchObject({ code: 'no_number' });
    expect(await balance(a)).toBe(had - 10);
    const { number } = await draw(a, 3, 480);
    expect(String(number)).toHaveLength(3);
    expect((await a.get('/v1/me')).me.number).toBe(number);
    await owner.do('saveShop', { shopOpen: false });
    await expect(draw(a, 2, 1500)).rejects.toMatchObject({ code: 'shop_closed' });
    await owner.do('saveShop', { shopOpen: true });
  });

  it('lets a refund leave a debt', async () => {
    const { stars } = await page(b);
    await give(owner, b, -stars.balance - 500, 'refund');
    expect(await balance(b)).toBe(-500);
    await expect(b.post('/v1/stars/number', { length: 2, price: 1500 })).rejects.toMatchObject({ code: 'few_stars' });
    await give(owner, b, 500, 'fix');
  });

  it('keeps staff to their right, to others and to the limit of the day', async () => {
    await expect(give(staff, b, 100)).rejects.toMatchObject({ status: 403 });
    await stage.giveAccess({ 'dev-103': 'admin' });
    await expect(give(staff, b, 100)).rejects.toMatchObject({ status: 403 });
    await expect(staff.get('/v1/admin/see/shop')).rejects.toMatchObject({ status: 403 });
    await stage.giveAccess({ 'dev-103': ['giveStars', 'saveEvent', 'settings'] });
    await owner.do('saveShop', { starsStaffLimit: 1000 });
    await expect(give(staff, staff, 100)).rejects.toMatchObject({ code: 'staff_target' });
    const tried = await Promise.allSettled([give(staff, b, 600), give(staff, b, 600)]);
    expect(tried.filter((t) => t.status === 'fulfilled')).toHaveLength(1);
    await expect(give(staff, b, -401)).rejects.toMatchObject({ code: 'stars_limit' });
    // The Rules page is not a way around the Shop page.
    await staff.do('settings', { clanPrice: 1 } as never);
    expect(stage.backend.settings.clanPrice).toBe(500);
    expect((await owner.get('/v1/admin/see/audit')).rows.some((r: any) => r.action === 'giveStars' && r.detail.includes('Order 1234'))).toBe(true);
  });

  it('shows owners what goes in and out, and refuses icons in the wrong order', async () => {
    const shop = await owner.get('/v1/admin/see/shop');
    expect(shop).toMatchObject({ spent: 750 });
    expect(shop.earned).toBeGreaterThan(0);
    expect(shop.held).toBe((await balance(a)) + (await balance(b)));
    expect(shop.entries[0]).toMatchObject({ player: { id: b.id }, by: 'Moddy' });
    expect((await owner.get(`/v1/admin/see/file?playerId=${a.id}`)).stars.history.length).toBeGreaterThan(3);
    await expect(owner.do('saveShop', { starStep2: 2500 })).rejects.toMatchObject({ code: 'star_steps' });
  });

  it('converts the Hard Stars from before once, and keeps the Store closed until then', async () => {
    const { store } = stage.backend;
    await store.state.deleteOne({ _id: 'newStars' });
    store.oldStars = true;
    await expect(owner.do('saveShop', { shopOpen: true })).rejects.toMatchObject({ code: 'old_stars' });
    await stage.backend.people.update(a.id, { $set: { 'stars.balance': 1001, 'stars.total': 4003 } });
    await owner.do('startStars', {});
    expect((await page(a)).stars).toEqual({ balance: 250, total: 1000 });
    expect(await store.db.collection('starsBefore').findOne({ _id: a.id as never })).toMatchObject({ stars: { balance: 1001 } });
    await expect(owner.do('startStars', {})).rejects.toMatchObject({ code: 'old_stars_done' });
    // Started again after a crash.
    store.oldStars = true;
    await owner.do('startStars', {});
    expect((await page(a)).stars.balance).toBe(250);
    expect(stage.backend.settings).toMatchObject({ clanPrice: 500, shopOpen: true });
  });
});

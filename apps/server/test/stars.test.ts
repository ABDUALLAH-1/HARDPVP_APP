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
    expect(await page(a)).toMatchObject({ dailyOpen: false, today: 10 });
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
    await expect(a.post('/v1/clans', { ...clan, price: 2000 })).rejects.toMatchObject({ code: 'few_stars' });
    await give(owner, a, 3000);
    const had = await balance(a);
    await owner.do('saveShop', { salePercent: 50 });
    await expect(a.post('/v1/clans', { ...clan, price: 2000 })).rejects.toMatchObject({ code: 'price' });
    expect(await balance(a)).toBe(had);
    await a.post('/v1/clans', { ...clan, price: 1000 });
    const after = await page(a);
    expect(after.stars.balance).toBe(had - 1000);
    expect(after.history[0]).toMatchObject({ kind: 'clan', amount: -1000, after: had - 1000, note: 'Paid Ones' });
    await owner.do('saveShop', { salePercent: 0 });
  });

  it('sells an ID to one Player only', async () => {
    for (const p of [a, b]) await give(owner, p, 8000);
    const buy = (p: TestPlayer, number: number, price: number) => p.post('/v1/stars/number', { number, price });
    await expect(buy(a, 777, 1)).rejects.toMatchObject({ code: 'price' });
    const had = await Promise.all([a, b].map(balance));
    const tried = await Promise.allSettled([buy(a, 777, 8000), buy(b, 777, 8000)]);
    expect(tried.filter((t) => t.status === 'fulfilled')).toHaveLength(1);
    const now = await Promise.all([a, b].map(balance));
    expect(had[0]! + had[1]! - now[0]! - now[1]!).toBe(8000);
    await owner.do('saveShop', { idPrice4: 0 });
    await expect(buy(a, 5678, 3000)).rejects.toMatchObject({ code: 'not_sold' });
    await owner.do('saveShop', { shopOpen: false });
    await expect(buy(a, 56789, 1500)).rejects.toMatchObject({ code: 'shop_closed' });
    await owner.do('saveShop', { shopOpen: true, idPrice4: 3000 });
  });

  it('lets a refund leave a debt', async () => {
    const { stars } = await page(b);
    await give(owner, b, -stars.balance - 500, 'refund');
    expect(await balance(b)).toBe(-500);
    await expect(b.post('/v1/stars/number', { number: 56789, price: 1500 })).rejects.toMatchObject({ code: 'few_stars' });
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
    expect(stage.backend.settings.clanPrice).toBe(2000);
    expect((await owner.get('/v1/admin/see/audit')).rows.some((r: any) => r.action === 'giveStars' && r.detail.includes('Order 1234'))).toBe(true);
  });

  it('shows owners what goes in and out, and refuses icons in the wrong order', async () => {
    const shop = await owner.get('/v1/admin/see/shop');
    expect(shop).toMatchObject({ spent: 9000 });
    expect(shop.earned).toBeGreaterThan(0);
    expect(shop.held).toBe((await balance(a)) + (await balance(b)));
    expect(shop.entries[0]).toMatchObject({ player: { id: b.id }, by: 'Moddy' });
    expect((await owner.get(`/v1/admin/see/file?playerId=${a.id}`)).stars.history.length).toBeGreaterThan(3);
    await expect(owner.do('saveShop', { starStep2: 5000 })).rejects.toMatchObject({ code: 'star_steps' });
  });
});

import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COSMETICS, MOVING_UPLOADS, defaultSettings, offerOf, pictureOf } from '@hardpvp/shared';
import type { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

/** The first bytes of a WebP file, as large as asked. */
function webp(moving: boolean, size = 100, width = 1200): Buffer {
  const file = Buffer.alloc(size);
  file.write('RIFF', 0);
  file.write('WEBPVP8X', 8);
  file[20] = moving ? 2 : 0;
  file.writeUIntLE(width - 1, 24, 3);
  file.writeUIntLE(299, 27, 3);
  return file;
}
const gif = (): Buffer => {
  const file = Buffer.alloc(60);
  file.write('GIF89a', 0);
  file.writeUInt16LE(300, 6);
  file.writeUInt16LE(100, 8);
  return file;
};

describe('Cosmetics', () => {
  it('have an id each', () => expect(new Set(COSMETICS.map((c) => c.id)).size).toBe(COSMETICS.length));

  it('cost what owners say until their last day of sale', () => {
    const settings = { ...defaultSettings(), cosmetics: { 'color-ice': { price: 50, until: 1_000 }, 'color-mint': { price: 0, until: null } } };
    expect(offerOf('color-ice', 999, settings)).toEqual({ price: 50, until: 1_000 });
    expect(offerOf('color-ice', 1_000, settings)).toBeNull();
    expect(offerOf('color-mint', 1, settings)).toBeNull();
    expect(offerOf('color-rose', 1, settings)?.price).toBeGreaterThan(0);
    expect(offerOf('color-none', 1, settings)).toBeNull();
  });

  it('know a picture by its bytes', () => {
    expect(pictureOf(webp(false))).toEqual({ type: 'webp', moving: false });
    expect(pictureOf(webp(true))).toEqual({ type: 'webp', moving: true });
    expect(pictureOf(gif())).toEqual({ type: 'gif', moving: true });
    expect(pictureOf(webp(false, 100, 5_000))).toBeNull();
    expect(pictureOf(Buffer.from('<svg onload="alert(1)">'.padEnd(60)))).toBeNull();
    expect(pictureOf(Buffer.alloc(3))).toBeNull();
  });
});

describe.skipIf(!process.env.TEST_MONGODB_URI)('the look of a Player', () => {
  const folder = mkdtempSync(join(tmpdir(), 'banners-'));
  const stage = new Stage({ config: { BANNER_FOLDER: folder } });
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
    await stage.giveAccess({ 'dev-103': ['players', 'reports', 'closeReport', 'giveCosmetics', 'removeBanner'] });
  });
  afterAll(() => stage.close());

  const me = async (p: TestPlayer) => (await p.get('/v1/me')).me;
  const profile = async (of: TestPlayer) => (await b.get(`/v1/players/${of.id}`)).profile;
  const buy = (p: TestPlayer, id: string, price: number) => p.post('/v1/cosmetics/buy', { id, price });
  const wear = (p: TestPlayer, part: string, id: string | null) => p.post('/v1/cosmetics/wear', { part, id });
  const show = async (url: string) => (await fetch(stage.base + new URL(url).pathname)).status;

  it('sells a Cosmetic once, for the price that was seen', async () => {
    await expect(buy(a, 'color-ice', 700)).rejects.toMatchObject({ code: 'few_stars' });
    await owner.do('giveStars', { playerId: a.id, amount: 5_000, kind: 'gift', reason: 'Testing' });
    await expect(buy(a, 'color-ice', 1)).rejects.toMatchObject({ code: 'price' });
    const tried = await Promise.allSettled([buy(a, 'color-ice', 700), buy(a, 'color-ice', 700)]);
    expect(tried.filter((t) => t.status === 'fulfilled')).toHaveLength(1);
    expect(await me(a)).toMatchObject({ stars: { balance: 4_300 }, wardrobe: { owned: ['color-ice'] } });
    expect((await a.get('/v1/stars')).history[0]).toMatchObject({ kind: 'cosmetic', amount: -700, note: 'Ice' });
    await owner.do('saveShop', { cosmetics: { 'font-rakkas': { price: 100, until: Date.now() - 1 } } });
    await expect(buy(a, 'font-rakkas', 100)).rejects.toMatchObject({ code: 'not_sold' });
  });

  it('shows what they wear to everybody, and only what they have', async () => {
    await expect(wear(a, 'font', 'font-rakkas')).rejects.toMatchObject({ code: 'not_owned' });
    await expect(wear(a, 'font', 'color-ice')).rejects.toMatchObject({ code: 'no_cosmetic' });
    await expect(wear(a, 'banner', 'own')).rejects.toMatchObject({ code: 'not_owned' });
    await wear(a, 'color', 'color-ice');
    expect((await profile(a)).look).toEqual({ color: 'color-ice' });
    await wear(a, 'color', null);
    expect((await profile(a)).look).toBeUndefined();
  });

  it('lets staff give and take, but not to themselves', async () => {
    const give = (by: TestPlayer, to: TestPlayer, id: string) => by.do('giveCosmetic', { playerId: to.id, id, reason: 'Won the event' });
    await expect(give(b, a, 'frame-neon')).rejects.toMatchObject({ code: 'not_allowed' });
    await expect(give(staff, staff, 'frame-neon')).rejects.toMatchObject({ code: 'staff_target' });
    await give(staff, a, 'frame-neon');
    await expect(give(staff, a, 'frame-neon')).rejects.toMatchObject({ code: 'owned' });
    await give(owner, owner, 'frame-neon');
    await wear(a, 'frame', 'frame-neon');
    await staff.do('takeCosmetic', { playerId: a.id, id: 'frame-neon', reason: 'By mistake' });
    expect((await me(a)).wardrobe).toEqual({ owned: ['color-ice'], wearing: {}, picture: null, stopped: false });
    const { rows } = await owner.get('/v1/admin/see/audit');
    expect(rows.find((r: any) => r.action === 'giveCosmetic' && r.actor.includes('Moddy')).detail).toContain('Neon: Won the event');
  });

  it('shows an uploaded picture, and a moving one once it was bought', async () => {
    await a.upload('image/webp', webp(false));
    const { banner } = await profile(a);
    expect(banner.moving).toBe(false);
    expect(await show(banner.url)).toBe(200);
    await expect(a.upload('image/gif', gif())).rejects.toMatchObject({ code: 'no_moving' });
    await expect(a.upload('image/webp', webp(false, 2_000_001))).rejects.toMatchObject({ code: 'too_large' });
    await expect(a.upload('image/webp', Buffer.from('<svg>'.padEnd(80)))).rejects.toMatchObject({ code: 'bad_picture' });
    await buy(a, MOVING_UPLOADS, 3_500);
    await a.upload('image/gif', gif());
    expect((await profile(a)).banner.moving).toBe(true);
    expect(await show(banner.url)).toBe(404);
    expect(readdirSync(folder)).toHaveLength(1);
  });

  it('keeps a reported picture until staff closed the Report', async () => {
    const { url } = (await profile(a)).banner;
    const report = (about: TestPlayer) => b.post('/v1/reports', { playerId: about.id, matchId: null, kind: 'banner', text: '', video: null });
    await expect(report(staff)).rejects.toMatchObject({ code: 'no_banner' });
    await report(a);
    await staff.do('removeBanner', { playerId: a.id, stop: true, reason: 'Not for everybody' });
    expect((await profile(a)).banner).toBeNull();
    await expect(a.upload('image/webp', webp(false))).rejects.toMatchObject({ code: 'upload_stopped' });
    expect(await show(url)).toBe(200);
    const [open] = (await staff.get('/v1/admin/see/reports?open=true')).reports;
    expect(open).toMatchObject({ kind: 'banner', banner: url });
    await staff.do('closeReport', { id: open.id, outcome: 'acted', answer: '' });
    expect(await show(url)).toBe(404);
    await staff.do('removeBanner', { playerId: a.id, stop: false, reason: 'Said sorry' });
    await a.upload('image/webp', webp(false));
    await a.post('/v1/banner/remove', {});
    expect(readdirSync(folder)).toEqual([]);
  });
});

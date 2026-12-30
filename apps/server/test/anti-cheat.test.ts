import { INJECTOR, LEGAL_VERSION, START_PROGRAMS, programSchema, settingsSchema, withLater } from '@hardpvp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

it('keeps names that nearly every computer has off the list', () => {
  const list = (words: string[]) => settingsSchema.safeParse({ programs: [{ name: 'Tool', words }] }).success;
  expect(list(['autoclick'])).toBe(true);
  for (const word of ['', '--', 'abc', 'Roblox', 'discord', 'Launcher']) expect(list([word])).toBe(false);
});

it('gives a saved list what came later, once', () => {
  const own = { name: 'Mine', words: ['minetool'], exact: false, reportOnly: true };
  const later = withLater([own], 1);
  expect(later[0]).toBe(own);
  expect(later.map((p) => p.name)).toContain('Volt');
  expect(withLater(later, 1)).toEqual(later);
  expect(withLater([own], 2)).toEqual([own]);
  for (const p of START_PROGRAMS) expect(programSchema.parse(p)).toEqual(p);
  expect(new Set(START_PROGRAMS.map((p) => p.name)).size).toBe(START_PROGRAMS.length);
});

describe.skipIf(!process.env.TEST_MONGODB_URI)('cheats on the computers of Players', () => {
  const stage = new Stage();
  let owner: TestPlayer;
  let a: TestPlayer;
  let b: TestPlayer;
  beforeAll(async () => {
    await stage.open();
    owner = await stage.prepare();
    a = await stage.player('Alpha', '101');
    b = await stage.player('Bravo', '102');
    await Promise.all([a, b].map(stage.inServer));
  });
  afterAll(() => stage.close());

  const accept = (p: TestPlayer) => p.post('/v1/legal/accept', { version: LEGAL_VERSION });
  const send = (p: TestPlayer, program: string, running = false) =>
    p.post('/v1/programs', { found: [{ program, file: 'Downloads\\tool.exe', running, hash: null }] });
  const click = (p: TestPlayer) => p.post('/v1/clicks', { clicks: 75, perSecond: 20, software: true });
  const banned = async (p: TestPlayer) => (await p.get('/v1/me')).me.banned;
  const reports = async (): Promise<any[]> => (await owner.get('/v1/admin/see/reports')).reports;

  it('looks for nothing until it is switched on and the player accepted the privacy policy', async () => {
    await accept(a);
    expect((await a.get('/v1/programs')).programs).toBeNull();
    await send(a, 'JJSploit');
    expect(await banned(a)).toBeNull();
    await owner.do('settings', { antiCheat: true });
    expect((await a.get('/v1/programs')).programs).toHaveLength(START_PROGRAMS.length);
    expect((await b.get('/v1/programs')).programs).toBeNull();
    await send(b, 'JJSploit');
    expect(await banned(b)).toBeNull();
    expect(await b.ask({ t: 'queue.join', modes: ['1v1'], ranked: true })).toMatchObject({ code: 'legal_due' });
    expect(await reports()).toEqual([]);
  });

  it('bans for good, opens one report, and respects staff who lift the ban', async () => {
    await send(a, 'Auto clicker');
    expect(await banned(a)).toMatchObject({ until: null, reason: 'Cheating' });
    expect(await reports()).toMatchObject([{ source: 'watch', kind: 'cheating', about: [{ name: 'Alpha' }] }]);
    await owner.do('unban', { playerId: a.id });
    await send(a, 'Auto clicker', true);
    expect(await banned(a)).toBeNull();
    expect(await reports()).toHaveLength(1);
  });

  it('only reports what was once opened, and clicks until an owner lets them ban', async () => {
    const before = (await reports()).length;
    await a.post('/v1/programs', { found: [{ program: 'JJSploit', file: 'JJSploit.exe', running: false, before: true, hash: null }] });
    await click(a);
    await click(a);
    expect(await banned(a)).toBeNull();
    expect((await reports()).slice(0, -before).map((r) => r.text).sort()).toEqual([
      'A program clicked for them: 75 clicks, up to 20 a second.',
      'JJSploit was opened on their computer before, and may be gone: JJSploit.exe',
    ]);
    await owner.do('settings', { clickBan: true });
    await click(a);
    expect(await banned(a)).toMatchObject({ until: null, reason: 'Cheating' });
    await owner.do('unban', { playerId: a.id });
    await click(a);
    expect(await banned(a)).toBeNull();
    // The trace of it did not use up the ban for the program itself.
    await send(a, 'JJSploit');
    expect(await banned(a)).toMatchObject({ until: null });
    await owner.do('unban', { playerId: a.id });
  });

  it('notices an app that stopped asking', async () => {
    await a.get('/v1/programs');
    const silent = async () => (await reports()).filter((r) => r.text.startsWith('The app has not asked')).map((r) => r.about[0].name);
    await new Promise((done) => setTimeout(done, 1_000));
    expect(await silent()).toEqual([]);
    Object.assign(stage.backend, { now: () => Date.now() + 16 * 60_000 });
    await expect.poll(silent, { timeout: 5_000 }).toContain('Alpha');
    Object.assign(stage.backend, { now: Date.now });
    expect(await banned(a)).toBeNull();
  });

  it('bans for script injectors of any name, only reports unsure names, and ignores what is not on the list', async () => {
    await accept(b);
    const before = (await reports()).length;
    await send(b, 'Something else');
    await send(b, 'Xeno');
    expect(await banned(b)).toBeNull();
    expect(await reports()).toHaveLength(before + 1);
    await send(b, INJECTOR, true);
    expect(await banned(b)).toMatchObject({ until: null });
  });

  it('never bans staff by itself', async () => {
    await accept(owner);
    await send(owner, 'JJSploit');
    expect(await banned(owner)).toBeNull();
    expect((await reports()).some((r) => r.about[0].name === 'HardOwner')).toBe(true);
  });
});

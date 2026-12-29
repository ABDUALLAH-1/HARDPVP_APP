import { INJECTOR, LEGAL_VERSION, START_PROGRAMS, settingsSchema } from '@hardpvp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

it('keeps names that nearly every computer has off the list', () => {
  const list = (words: string[]) => settingsSchema.safeParse({ programs: [{ name: 'Tool', words }] }).success;
  expect(list(['autoclick'])).toBe(true);
  for (const word of ['', '--', 'abc', 'Roblox', 'discord', 'Launcher']) expect(list([word])).toBe(false);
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

  it('bans for script injectors of any name, only reports unsure names, and ignores what is not on the list', async () => {
    await accept(b);
    await send(b, 'Something else');
    await send(b, 'Xeno');
    expect(await banned(b)).toBeNull();
    expect(await reports()).toHaveLength(2);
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

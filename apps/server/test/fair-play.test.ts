import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

describe.skipIf(!process.env.TEST_MONGODB_URI)('fight rules and second accounts', () => {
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

  const search = (p: TestPlayer) => p.ask({ t: 'queue.join', modes: ['1v1'], ranked: true });
  const due = (p: TestPlayer) => p.last('me')?.me.rulesDue ?? p.last('hello')!.me.rulesDue;
  const reports = async (): Promise<any[]> => (await owner.get('/v1/admin/see/reports')).reports;

  it('asks a new player to accept the rules before the first match', async () => {
    const fresh = await new TestPlayer(stage.base, 'Fresh', '104').signIn(false);
    stage.world.join('104', 'Fresh');
    await fresh.open();
    await stage.inServer(fresh);
    expect(due(fresh)).toBe(true);
    expect(await search(fresh)).toMatchObject({ code: 'rules_due' });
    await a.ask({ t: 'challenge.send', playerId: fresh.id });
    expect(await fresh.ask({ t: 'challenge.accept', playerId: a.id })).toMatchObject({ ok: false });
    await fresh.acceptRules();
    await fresh.until(() => !due(fresh));
    expect(await search(fresh)).toEqual({ ok: true });
    await fresh.ask({ t: 'queue.leave' });
  });

  it('asks everybody again only after an important change', async () => {
    const text = { en: '# New\n- One', ar: '# جديد\n- واحد' };
    await expect(a.do('saveFightRules', { ...text, important: true })).rejects.toMatchObject({ status: 403 });
    await owner.do('saveFightRules', { ...text, important: false });
    expect((await a.get('/v1/fight-rules')).rules).toEqual({ ...text, version: 1 });
    expect(await search(a)).toEqual({ ok: true });
    await a.ask({ t: 'queue.leave' });
    await owner.do('saveFightRules', { ...text, important: true });
    await a.until(() => due(a));
    expect(await search(a)).toMatchObject({ code: 'rules_due' });
    await expect(a.post('/v1/fight-rules/accept', { version: 1 })).rejects.toMatchObject({ code: 'rules_changed' });
    await a.acceptRules();
    expect(await search(a)).toEqual({ ok: true });
    await a.ask({ t: 'queue.leave' });
  });

  it('tells staff once when somebody uses the computer of a banned player, and punishes nobody', async () => {
    const code = 'ab'.repeat(32);
    await expect(a.post('/v1/device', { code: 'my computer' })).rejects.toMatchObject({ status: 400 });
    await a.post('/v1/device', { code });
    await b.post('/v1/device', { code });
    expect(await reports()).toEqual([]);
    await owner.do('ban', { playerId: b.id, hours: 1, reason: 'Aimbot' });
    await b.post('/v1/device', { code });
    expect(await reports()).toEqual([]);
    await a.post('/v1/device', { code });
    await a.post('/v1/device', { code });
    const found = await reports();
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ source: 'watch', kind: 'rules', about: [{ name: 'Alpha' }, { name: 'Bravo' }] });
    expect((await a.get('/v1/me')).me.banned).toBeNull();
    await owner.do('unban', { playerId: b.id });
  });

  it('keeps the rules through a restart', async () => {
    await stage.restart();
    expect(stage.backend.fightRules.current).toMatchObject({ en: '# New\n- One', version: 2 });
  });
});

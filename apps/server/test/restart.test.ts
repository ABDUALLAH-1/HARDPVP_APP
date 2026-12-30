import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

describe.skipIf(!process.env.TEST_MONGODB_URI)('a restart of the backend', () => {
  const stage = new Stage();
  let owner: TestPlayer;
  let a: TestPlayer;
  let b: TestPlayer;
  beforeAll(async () => {
    await stage.open();
    owner = await stage.prepare();
    await owner.do('settings', { roundsToWin: 2 });
    a = await stage.player('Alpha', '101');
    b = await stage.player('Bravo', '102');
    await Promise.all([a, b].map(stage.inServer));
  });
  afterAll(() => stage.close());

  const saved = () => stage.backend.store.liveMatches.countDocuments();
  const comeBack = async () => {
    for (const p of [owner, a, b]) {
      p.log.length = 0;
      await p.open();
    }
  };
  /** One Round won by Alpha, and the second one is running. */
  const toSecondRound = async () => {
    await Promise.all([a, b].map((p) => p.until(() => p.match?.phase === 'accept')));
    for (const p of [a, b]) await p.ask({ t: 'match.accept' });
    await a.until(() => a.match?.phase === 'live');
    stage.world.kill('101', '102');
    await a.until(() => a.match?.phase === 'live' && a.match.round === 2);
  };

  it('goes on with an event match, and its bracket still gets the result', async () => {
    const event = { title: 'Friday cup', description: '', mode: '1v1', startsAt: Date.now(), published: true, signUp: true, maxTeams: 2, prize: '', prizeStars: 0 };
    const { id } = await owner.do('saveEvent', { id: null, event });
    for (const p of [a, b]) await p.post(`/v1/events/${id}/join`, {});
    await owner.do('startEvent', { id });
    await owner.do('playEventMatch', { id, round: 0, index: 0 });
    await toSecondRound();
    const matchId = a.match!.id;
    await stage.restart();
    await comeBack();
    await a.until(() => a.match?.phase === 'live');
    expect(a.match).toMatchObject({ id: matchId, round: 2 });
    expect([...a.match!.score].sort()).toEqual([0, 1]);
    stage.world.kill('101', '102');
    await a.until(() => a.match?.phase === 'finished');
    await expect.poll(async () => (await a.get('/v1/events')).events.find((e: any) => e.id === id).bracket[0][0].winner).toBeTruthy();
    await expect.poll(saved).toBe(0);
    await expect.poll(() => stage.backend.store.matches.countDocuments({ _id: matchId })).toBe(1);
    for (const p of [a, b]) await p.ask({ t: 'match.close' });
    await a.until(() => a.match === null);
  });

  it('keeps a Private Match paused', async () => {
    await a.ask({ t: 'private.open', mode: '1v1' });
    await a.until(() => !!a.last('private')?.room);
    await b.ask({ t: 'private.join', code: a.last('private')!.room!.code });
    await a.ask({ t: 'private.team', team: 0 });
    await b.ask({ t: 'private.team', team: 1 });
    expect(await a.ask({ t: 'private.start' })).toEqual({ ok: true });
    await toSecondRound();
    await a.ask({ t: 'private.run', what: 'pause' });
    await expect.poll(() => stage.backend.store.liveMatches.countDocuments({ 'match.paused': true })).toBe(1);
    await stage.restart();
    await comeBack();
    await a.until(() => a.match?.phase === 'waiting' && a.match.resuming === false);
    expect(a.match!.pausedUntil).toEqual(expect.any(Number));
    await a.ask({ t: 'private.run', what: 'resume' });
    await a.until(() => a.match?.phase === 'live');
    await a.ask({ t: 'private.run', what: 'end' });
    await a.until(() => a.match?.phase === 'finished');
    for (const p of [a, b]) {
      await p.ask({ t: 'match.close' });
      await p.ask({ t: 'private.leave' });
    }
    await a.until(() => a.match === null);
  });

  it('cancels a match when the backend was away for too long', async () => {
    await a.ask({ t: 'challenge.send', playerId: b.id });
    await b.until(() => (b.last('challenges')?.received.length ?? 0) > 0);
    await b.ask({ t: 'challenge.accept', playerId: a.id });
    await toSecondRound();
    expect(await saved()).toBe(1);
    const { liveMatches } = stage.backend.store;
    await stage.restart(() => liveMatches.updateMany({}, { $set: { savedAt: Date.now() - 11 * 60_000 } }));
    await comeBack();
    await expect.poll(() => stage.backend.director.busyWith(a.id)).toBeNull();
    await expect.poll(saved).toBe(0);
  });
});

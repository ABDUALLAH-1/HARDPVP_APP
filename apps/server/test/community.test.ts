import { barsAt, weekEnds, weekOf } from '@hardpvp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

describe.skipIf(!process.env.TEST_MONGODB_URI)('Practice, Clan wars, Events and the Player of the Week', () => {
  const stage = new Stage();
  let owner: TestPlayer;
  let a: TestPlayer;
  let b: TestPlayer;
  let c: TestPlayer;
  beforeAll(async () => {
    await stage.open();
    owner = await stage.prepare();
    await owner.do('saveShop', { clanPrice: 0 });
    a = await stage.player('Alpha', '101');
    b = await stage.player('Bravo', '102');
    c = await stage.player('Charlie', '103');
    await Promise.all([a, b, c].map(stage.inServer));
  });
  afterAll(() => stage.close());

  const free = async (...players: TestPlayer[]) => {
    for (const p of players) if (p.match?.phase === 'finished') await p.ask({ t: 'match.close' });
    await Promise.all(players.map((p) => p.until(() => stage.backend.director.busyWith(p.id) === null && p.match === null)));
  };
  const live = async () => (await c.get('/v1/live')).matches;

  it('practises without a score or a trace until one of them ends it', async () => {
    await a.ask({ t: 'challenge.send', playerId: b.id, practice: true });
    await b.until(() => b.last('challenges')?.received[0]?.practice === true);
    await b.ask({ t: 'challenge.accept', playerId: a.id });
    await Promise.all([a, b].map((p) => p.until(() => p.match?.phase === 'accept')));
    expect(await live()).toEqual([]);
    for (const p of [a, b]) await p.ask({ t: 'match.accept' });
    // One Round would end a normal Match here.
    for (const round of [1, 2]) {
      await a.until(() => a.match?.phase === 'live' && a.match.round === round);
      stage.world.kill('101', '102');
    }
    await a.until(() => a.match?.round === 3);
    expect(a.match).toMatchObject({ practice: true, score: [0, 0], rounds: [] });
    const [seen] = await live();
    expect(seen).toMatchObject({ kind: 'practice', round: 3 });
    expect(JSON.stringify(seen)).not.toMatch(/"(x|z|at|location)":/);

    await b.ask({ t: 'match.forfeit' });
    await free(a, b);
    expect(await stage.backend.store.matches.countDocuments()).toBe(0);
    expect((await a.get('/v1/me')).me?.cooldownUntil ?? null).toBeNull();
    expect(await live()).toEqual([]);
  });

  it('keeps an event to its ranks and pins a featured one', async () => {
    const event = { title: 'Gold cup', mode: '1v1', startsAt: Date.now() + 90_000_000, published: true, signUp: true, minRank: 'gold', maxRank: 'platinum' };
    const { id } = await owner.do('saveEvent', { id: null, event });
    await owner.do('saveEvent', { id: null, event: { title: 'Later', mode: '1v1', startsAt: Date.now() + 95_000_000, published: true, importance: 'featured', color: '#ff8800' } });
    const events = (await a.get('/v1/events')).events;
    expect(events.map((e: any) => e.title)).toEqual(['Later', 'Gold cup']);
    expect(events[1]).toMatchObject({ importance: 'normal', color: '', imageUrl: '' });

    const join = () => a.post(`/v1/events/${id}/join`, {});
    const place = (bars: number, played = 20) =>
      stage.backend.people.update(a.id, { $set: { 'ladders.solo.bars': bars, 'ladders.solo.played': played } });
    await place(barsAt('gold', 1), 0);
    await expect(join()).rejects.toMatchObject({ code: 'event_rank' });
    await place(barsAt('gold', 1) - 1);
    await expect(join()).rejects.toThrow('Alpha is below Gold.');
    await place(barsAt('diamond', 1));
    await expect(join()).rejects.toThrow('Alpha is above Platinum.');
    await place(barsAt('diamond', 1) - 1);
    await join();
    await place(0, 0);
  });

  describe('a clan war', () => {
    const wars = async (p: TestPlayer) => (await p.get('/v1/clans')).wars;
    const step = (p: TestPlayer, name: string, body: object) => p.post(`/v1/clan/${name}`, body);
    let alphas = '';
    let bravos = '';
    const plan = (startsAt: number) => step(a, 'war', { clanId: bravos, mode: '1v1', matches: 3, startsAt });
    beforeAll(async () => {
      alphas = (await a.post('/v1/clans', { name: 'Alphas', tag: 'AAA', price: 0 })).clan?.id ?? stage.backend.clans.of(a.id)!.id;
      bravos = (await b.post('/v1/clans', { name: 'Bravos', tag: 'BBB', price: 0 })).clan?.id ?? stage.backend.clans.of(b.id)!.id;
      await step(a, 'invite', { playerId: c.id });
      await step(c, 'accept', { clanId: alphas });
    });

    it('is only agreed between two leaders, for a time to come', async () => {
      await expect(step(c, 'war', { clanId: bravos, mode: '1v1', matches: 3, startsAt: Date.now() + 5_000 })).rejects.toMatchObject({ code: 'clan_leader' });
      await expect(step(a, 'war', { clanId: alphas, mode: '1v1', matches: 3, startsAt: Date.now() + 5_000 })).rejects.toMatchObject({ code: 'war_self' });
      await expect(plan(Date.now() - 1)).rejects.toMatchObject({ code: 'war_past' });
      await expect(plan(Date.now() + 40 * 86_400_000)).rejects.toMatchObject({ code: 'war_far' });
      await expect(step(a, 'war', { clanId: bravos, mode: '2v2', matches: 3, startsAt: Date.now() + 5_000 })).rejects.toMatchObject({ code: 'war_small' });
      await plan(Date.now() + 60_000);
      await expect(plan(Date.now() + 60_000)).rejects.toMatchObject({ code: 'war_open' });
      const [{ id: warId }] = await wars(b);
      await expect(step(a, 'warAccept', { warId })).rejects.toMatchObject({ code: 'war_gone' });
      await step(b, 'warAccept', { warId });
      await expect(step(a, 'warTeam', { warId, playerIds: [a.id] })).rejects.toMatchObject({ code: 'war_early' });
      await step(b, 'warOff', { warId });
      expect(await wars(a)).toMatchObject([{ state: 'off' }]);
    });

    it('goes to the clan that wins most matches, and a restart does not lose it', async () => {
      await plan(Date.now() + 1_500);
      const { id: warId } = (await wars(b)).find((w: any) => w.state === 'asked');
      await step(b, 'warAccept', { warId });
      const war = async (p = a) => (await wars(p)).find((w: any) => w.id === warId);
      await expect.poll(() => a.log.some((m) => m.t === 'notice' && m.notice.title === 'Clan war: AAA against BBB' && m.notice.body?.startsWith('It starts now')), { timeout: 5_000 }).toBe(true);
      await expect(step(a, 'warOff', { warId })).rejects.toMatchObject({ code: 'war_started' });
      await expect(step(a, 'warTeam', { warId, playerIds: [b.id] })).rejects.toMatchObject({ code: 'clan_member' });

      const choose = async (own: TestPlayer) => {
        await step(a, 'warTeam', { warId, playerIds: [own.id] });
        const seen = await war(b);
        expect(seen.sides[0]).toMatchObject({ ready: true, lineup: [] });
        await step(b, 'warTeam', { warId, playerIds: [b.id] });
      };
      await choose(c);
      await b.until(() => b.match?.phase === 'accept');
      expect(b.match!.kind).toBe('war');
      expect(c.match!.players.map((p) => p.name)).toEqual(['Charlie', 'Bravo']);
      await stage.play(c, b);
      await expect.poll(async () => (await war()).score).toEqual([1, 0]);
      await free(c, b);

      await stage.restart();
      for (const p of [owner, a, b, c]) {
        p.log.length = 0;
        await p.open();
      }
      await Promise.all([a, b, c].map(stage.inServer));
      const ranks = async () => (await a.get(`/v1/players/${a.id}`)).profile.ladders;
      const before = await ranks();
      await choose(a);
      await b.until(() => b.match?.phase === 'accept');
      for (const p of [a, b]) await p.ask({ t: 'match.accept' });
      await a.until(() => a.match?.phase === 'live');
      expect((await live())[0]).toMatchObject({ kind: 'war' });
      await stage.fight(a, b);
      await expect.poll(() => war()).toMatchObject({ state: 'done', winner: 0, score: [2, 0], points: 10 });
      expect((await a.get('/v1/clans')).mine).toMatchObject({ points: 10, wins: 0 });
      expect(await ranks()).toEqual(before);
      await free(a, b);
    });

    it('gives a win but no points to a clan the other one left waiting', async () => {
      await plan(Date.now() + 1_000);
      const { id: warId } = (await wars(b)).find((w: any) => w.state === 'asked');
      await step(b, 'warAccept', { warId });
      const war = async () => (await wars(a)).find((w: any) => w.id === warId);
      await expect.poll(async () => Date.now() > (await war()).startsAt, { timeout: 5_000, interval: 250 }).toBe(true);
      await step(a, 'warTeam', { warId, playerIds: [a.id] });
      await stage.backend.store.clanWars.updateOne({ _id: warId }, { $set: { startsAt: Date.now() - 4 * 3_600_000 } });
      await stage.restart();
      for (const p of [owner, a, b, c]) await p.open();
      await expect.poll(war, { timeout: 5_000, interval: 250 }).toMatchObject({ state: 'done', winner: 0, points: 0 });
      expect((await a.get('/v1/clans')).mine).toMatchObject({ points: 10 });
    });
  });

  it('names the player who won the most bars last week, once', async () => {
    const { store } = stage.backend;
    const last = weekOf(Date.now()) - 1;
    const at = weekEnds(last) - 3_600_000;
    const match = (n: number, winner: TestPlayer, loser: TestPlayer, bars: number, endedAt = at, why?: string) => ({
      _id: `week-${endedAt}-${n}-${winner.id}`, mode: '1v1', ranked: true, arenaId: null, arenaName: '', startedAt: endedAt, endedAt, winner: 0, reason: 'score', score: [1, 0], rounds: [],
      players: [[winner, 0, bars], [loser, 1, -1]].map(([p, team, gained]: any) => ({ id: p.id, name: p.name, avatarUrl: '', team, kills: 0, deaths: 0, forfeited: false, bars: gained, ...(why ? { why } : {}) })),
    });
    await store.matches.insertMany([
      ...[1, 2, 3, 4, 5].map((n) => match(n, b, a, 1)),
      // Four Matches are too few, and the jump to the first Rank does not count.
      ...[1, 2, 3, 4].map((n) => match(n, c, a, 3)),
      match(9, a, owner, 30, at, 'placed'),
      match(1, c, b, 5, weekEnds(last - 1) - 1),
    ] as any);
    await store.state.deleteOne({ _id: 'bestWeek' });
    await stage.restart();
    for (const p of [owner, a, b, c]) await p.open();
    await expect.poll(async () => (await a.get('/v1/week')).last, { timeout: 10_000, interval: 500 }).toMatchObject({ player: { name: 'Bravo' }, bars: 5, matches: 5, wins: 5 });
    await expect.poll(async () => (await a.get(`/v1/players/${b.id}`)).profile.badges).toContain('best-week');
    await stage.restart();
    expect((await stage.backend.people.get(b.id))!.bestWeeks).toEqual([last]);
  });
});

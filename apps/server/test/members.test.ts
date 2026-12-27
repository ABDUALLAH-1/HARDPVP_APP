import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

describe.skipIf(!process.env.TEST_MONGODB_URI)('what players do together', () => {
  const stage = new Stage();
  const { world } = stage;
  let owner: TestPlayer;
  let a: TestPlayer;
  let b: TestPlayer;
  let c: TestPlayer;
  beforeAll(async () => {
    await stage.open();
    owner = await stage.prepare();
    // What a Clan costs is tested in stars.test.ts.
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
  const notices = (p: TestPlayer) => p.log.flatMap((m) => (m.t === 'notice' ? [m.notice.title] : []));
  const rankedWin = async (winner: TestPlayer, loser: TestPlayer) => {
    for (const p of [winner, loser]) expect(await p.ask({ t: 'queue.join', modes: ['1v1'], ranked: true })).toEqual({ ok: true });
    await stage.play(winner, loser);
    await free(winner, loser);
  };

  it('plays a challenge and a rematch that count for nothing', async () => {
    expect(await a.ask({ t: 'challenge.send', playerId: a.id })).toMatchObject({ code: 'challenge_self' });
    await a.ask({ t: 'challenge.send', playerId: c.id });
    await c.until(() => c.last('challenges')?.received[0]?.player.name === 'Alpha');
    await c.ask({ t: 'challenge.decline', playerId: a.id });
    await a.until(() => a.last('challenges')!.sent === null);

    await a.ask({ t: 'challenge.send', playerId: b.id });
    await b.until(() => b.last('challenges')?.received.length === 1);
    expect(notices(b)).toContain('Alpha challenges you to a 1v1');
    expect(await c.ask({ t: 'challenge.accept', playerId: a.id })).toMatchObject({ code: 'challenge_gone' });
    expect(await b.ask({ t: 'challenge.accept', playerId: a.id })).toEqual({ ok: true });
    await stage.play(a, b);
    expect(a.match).toMatchObject({ friendly: true, ranked: false, rematchVotes: [] });

    const first = a.match!.id;
    await a.ask({ t: 'match.rematch' });
    await b.until(() => b.match!.rematchVotes?.length === 1);
    await b.ask({ t: 'match.rematch' });
    await a.until(() => a.match !== null && a.match.id !== first);
    await stage.play(b, a);
    const { profile } = await a.get(`/v1/players/${a.id}`);
    expect(profile.stats).toMatchObject({ kills: 0, wins: 0, losses: 0 });
    await expect.poll(async () => (await a.get(`/v1/players/${a.id}/matches`)).matches.map((m: any) => m.friendly)).toEqual([true, true]);

    await b.ask({ t: 'match.close' });
    await a.until(() => a.match!.rematchVotes === null);
    await free(a, b);
  });

  it('says who let a challenge fall', async () => {
    await a.ask({ t: 'challenge.send', playerId: b.id });
    await b.until(() => b.last('challenges')?.received.length === 1);
    await b.ask({ t: 'challenge.accept', playerId: a.id });
    await b.until(() => b.match?.phase === 'accept');
    await b.ask({ t: 'match.decline' });
    await a.until(() => a.log.some((m) => m.t === 'notice' && m.notice.body === 'Bravo did not accept.'));
    await free(a, b);
  });

  it('counts clans, missions, badges and trends from ranked wins', async () => {
    await expect(a.post('/v1/clans', { name: 'Hard Ones', tag: 'no way' })).rejects.toMatchObject({ status: 400 });
    const { clan } = await a.post('/v1/clans', { name: 'Hard Ones', tag: 'hard' });
    expect(clan).toMatchObject({ tag: 'HARD', leaderId: a.id, place: 1 });
    await expect(b.post('/v1/clans', { name: 'hard  ones', tag: 'B2' })).rejects.toMatchObject({ code: 'clan_name' });
    await b.post('/v1/clans', { name: 'Bravos', tag: 'BRV' });
    await expect(b.post('/v1/clan/invite', { playerId: a.id })).rejects.toMatchObject({ code: 'in_clan' });
    await a.post('/v1/clan/invite', { playerId: c.id });
    expect((await c.get('/v1/clans')).invites).toMatchObject([{ tag: 'HARD' }]);
    await expect(a.post('/v1/clan/constructor', {})).rejects.toMatchObject({ status: 404 });
    expect((await c.post('/v1/clan/accept', { clanId: clan.id })).mine.members).toBe(2);
    await expect(c.post('/v1/clan/kick', { playerId: a.id })).rejects.toMatchObject({ code: 'clan_leader' });

    await rankedWin(a, b);
    await expect.poll(async () => (await a.get('/v1/clans')).mine.points).toBe(3);
    await rankedWin(c, a);
    await expect.poll(async () => (await a.get('/v1/clans')).mine).toMatchObject({ points: 4, wins: 2 });

    const { profile } = await b.get(`/v1/players/${a.id}`);
    expect(profile).toMatchObject({ badges: ['first-win'], clan: 'HARD', clanId: clan.id });
    const { trends } = await b.get(`/v1/players/${a.id}/trends`);
    expect(trends.bars.solo).toHaveLength(2);
    expect(trends.versus).toMatchObject({ played: 3, losses: 2, wins: 1 });
    const { missions, endsAt } = await a.get('/v1/missions');
    expect(missions).toHaveLength(3);
    expect(missions[0].done).toBeGreaterThan(0);
    expect(endsAt).toBeGreaterThan(Date.now());

    await a.post('/v1/clan/leave', {});
    expect((await c.get('/v1/clans')).mine).toMatchObject({ leaderId: c.id, members: 1 });
    await expect(b.do('deleteClan', { id: clan.id })).rejects.toMatchObject({ status: 403 });
    await owner.do('deleteClan', { id: clan.id });
    expect((await c.get('/v1/clans')).mine).toBeNull();
  });

  it('hides what a blocked player asks, without telling them', async () => {
    const block = (on: boolean) => b.ask({ t: 'player.block', playerId: a.id, on });
    expect(await b.ask({ t: 'player.block', playerId: b.id, on: true })).toMatchObject({ code: 'block_self' });
    expect(await block(true)).toEqual({ ok: true });
    await b.until(() => b.last('friends')!.friends.blocked[0]?.name === 'Alpha');
    expect((await b.get(`/v1/players/${a.id}`)).profile.relation).toBe('blocked');
    expect((await a.get(`/v1/players/${b.id}`)).profile.relation).toBe('none');

    const before = notices(b).length;
    expect(await a.ask({ t: 'challenge.send', playerId: b.id })).toEqual({ ok: true });
    await a.until(() => a.last('challenges')?.sent?.player.name === 'Bravo');
    expect(await a.ask({ t: 'party.invite', playerId: b.id })).toEqual({ ok: true });
    expect(await a.ask({ t: 'friend.add', playerId: b.id })).toEqual({ ok: true });
    expect(await b.ask({ t: 'challenge.send', playerId: a.id })).toMatchObject({ code: 'blocked', message: 'You blocked Alpha. Unblock them first.' });
    expect(notices(b)).toHaveLength(before);
    expect(b.last('challenges')?.received ?? []).toEqual([]);
    expect(b.last('party')?.invites ?? []).toEqual([]);
    expect(b.last('friends')!.friends.received).toEqual([]);

    await block(false);
    await b.until(() => b.last('friends')!.friends.received[0]?.name === 'Alpha');
    await b.until(() => b.last('challenges')?.received[0]?.player.name === 'Alpha');
    await b.ask({ t: 'friend.remove', playerId: a.id });
    await a.ask({ t: 'challenge.cancel' });
    await a.ask({ t: 'party.leave' });
  });

  it('shows a finished match and takes a report about it with a video', async () => {
    await rankedWin(a, b);
    const { matches } = await a.get(`/v1/players/${a.id}/matches`);
    const { match } = await c.get(`/v1/matches/${matches[0].id}`);
    expect(match.players.map((p: any) => p.name).sort()).toEqual(['Alpha', 'Bravo']);
    expect(match.rounds[0].kills).toEqual([{ killerId: a.id, victimId: b.id }]);
    await expect(c.get('/v1/matches/none')).rejects.toMatchObject({ status: 404 });

    const report = (video: string) => b.post('/v1/reports', { playerId: a.id, matchId: match.id, kind: 'cheating', video });
    for (const bad of ['https://youtube.com.evil.example/x', 'http://youtu.be/x', 'javascript:alert(1)', 'https://me@youtu.be/x', 'clip']) {
      await expect(report(bad)).rejects.toMatchObject({ code: 'bad_video' });
    }
    await report('https://medal.tv/games/clip');
    const { reports } = await owner.get('/v1/admin/see/reports?open=true');
    expect(reports[0]).toMatchObject({ video: 'https://medal.tv/games/clip', match: { id: match.id } });
  });

  it('runs an event from signing up to its champion', async () => {
    const event = { title: 'Friday cup', description: '', mode: '1v1', startsAt: Date.now(), published: true, signUp: true, maxTeams: 3, prize: '500 Robux', prizeStars: 250 };
    const { id } = await owner.do('saveEvent', { id: null, event });
    const now = async () => (await a.get('/v1/events')).events.find((e: any) => e.id === id);
    await expect(owner.do('startEvent', { id })).rejects.toMatchObject({ code: 'few_teams' });
    const joined = await Promise.allSettled([a, b, c, owner].map((p) => p.post(`/v1/events/${id}/join`, {})));
    expect(joined.filter((j) => j.status === 'rejected')).toHaveLength(1);
    if (joined[3]!.status === 'fulfilled') await owner.post(`/v1/events/${id}/leave`, {});
    for (const [i, p] of [a, b, c].entries()) if (joined[i]!.status === 'rejected') await p.post(`/v1/events/${id}/join`, {});
    await expect(a.post(`/v1/events/${id}/join`, {})).rejects.toMatchObject({ code: 'signed_up' });
    await owner.do('startEvent', { id });

    const byName: Record<string, TestPlayer> = { Alpha: a, Bravo: b, Charlie: c };
    const { bracket, teams } = await now();
    const of = (teamId: string) => byName[teams.find((t: any) => t.id === teamId).name]!;
    expect(bracket[0].filter((m: any) => m.teams.includes(null))).toHaveLength(1);
    const index = bracket[0].findIndex((m: any) => !m.teams.includes(null));
    await expect(owner.do('playEventMatch', { id, round: 1, index: 0 })).rejects.toMatchObject({ code: 'no_teams' });
    const [x, y] = bracket[0][index].teams.map(of);
    await owner.do('playEventMatch', { id, round: 0, index });
    await expect(owner.do('playEventMatch', { id, round: 0, index })).rejects.toMatchObject({ code: 'playing' });
    await stage.play(x, y);
    await expect.poll(async () => (await now()).bracket[1][0].teams.includes(null)).toBe(false);
    await free(x, y);

    const final = (await now()).bracket[1][0];
    const [p, q] = final.teams.map(of);
    await owner.do('playEventMatch', { id, round: 1, index: 0 });
    await p.until(() => p.match?.phase === 'accept');
    await p.ask({ t: 'match.decline' });
    await expect.poll(async () => (await now()).playing).toEqual({});
    const prizes = async (one: TestPlayer) => (await one.get('/v1/stars')).history.filter((h: any) => h.kind === 'event').map((h: any) => h.amount);
    await owner.do('decideEventMatch', { id, round: 1, index: 0, teamId: final.teams[0] });
    expect(await prizes(p)).toEqual([250]);
    await expect.poll(async () => (await a.get(`/v1/players/${p.id}`)).profile.badges).toContain('champion');
    await owner.do('decideEventMatch', { id, round: 1, index: 0, teamId: final.teams[1] });
    await expect.poll(async () => (await a.get(`/v1/players/${q.id}`)).profile.badges).toContain('champion');
    expect((await a.get(`/v1/players/${p.id}`)).profile.badges).not.toContain('champion');
    expect([await prizes(p), await prizes(q)]).toEqual([[-250, 250], [250]]);
    await owner.do('deleteEvent', { id });
    expect(await now()).toBeUndefined();
    world.leave('103');
  });
});

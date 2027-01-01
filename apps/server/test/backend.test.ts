import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toPoint } from '@hardpvp/shared';
import type { Backend } from '../src/backend.ts';
import { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

const uri = process.env.TEST_MONGODB_URI;

describe.skipIf(!uri)('the whole backend', () => {
  /** Discord and Roblox, as far as signing in needs them. */
  const outside: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === '127.0.0.1') return fetch(input, init);
    const answer = (body: unknown) => Response.json(body);
    if (url.pathname.endsWith('/token')) return answer({ access_token: 'access' });
    if (url.pathname.endsWith('/users/777')) {
      expect(new Headers(init?.headers).get('authorization')).toBe('Bot bot-token');
      return answer({ id: '777', username: 'raw2', global_name: 'Nour 2', avatar: 'abc' });
    }
    if (url.hostname === 'discord.com') return answer({ id: '777', username: 'raw', global_name: 'Nour', avatar: null });
    if (url.pathname === '/oauth/v1/userinfo') return answer({ sub: '9001', preferred_username: 'NourRblx', name: 'Nour' });
    if (url.pathname === '/v1/usernames/users') {
      const [name] = (JSON.parse(String(init?.body)) as { usernames: string[] }).usernames;
      const known = [{ id: 9002, name: 'CodePlayer', displayName: 'Coded' }, { id: 9003, name: 'FarAway' }];
      return answer({ data: known.filter((k) => k.name.toLowerCase() === name!.toLowerCase()) });
    }
    if (url.hostname === 'thumbnails.roblox.com') return answer({ data: [{ imageUrl: 'https://tr.rbxcdn.com/a.png' }] });
    return new Response('', { status: 404 });
  };

  const stage = new Stage({
    outside,
    config: {
      DISCORD_CLIENT_ID: 'd',
      DISCORD_CLIENT_SECRET: 'd',
      DISCORD_BOT_TOKEN: 'bot-token',
      BOT_PORT: '20127',
      DISCORD_INVITE_URL: 'https://discord.gg/hardpvp',
      ROBLOX_CLIENT_ID: 'r',
      ROBLOX_CLIENT_SECRET: 'r',
      LIVEKIT_URL: 'wss://voice.test',
      LIVEKIT_API_KEY: 'lk',
      LIVEKIT_API_SECRET: 'secret',
    },
  });
  const { world, people, player, inServer, fight } = stage;
  let backend: Backend;
  let base = '';
  beforeAll(async () => {
    await stage.open();
    ({ backend, base } = stage);
  });
  afterAll(() => stage.close());

  const signIn = async (provider: 'discord' | 'roblox', token = '') => {
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const post = async (path: string, body: unknown) => {
      const response = await fetch(base + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: (await response.json()) as any };
    };
    const { body } = await post(`/v1/auth/${provider}`, { challenge, port: 5123 });
    const state = new URL(body.url).searchParams.get('state');
    const back = await fetch(`${base}/auth/${provider}/callback?code=x&state=${state}`, { redirect: 'manual' });
    const home = new URL(back.headers.get('location')!);
    return { home, claim: (v = verifier) => post('/v1/auth/claim', { attemptId: body.attemptId, code: home.searchParams.get('code'), verifier: v }) };
  };

  it('signs in with Discord, then links Roblox', async () => {
    const discord = await signIn('discord');
    expect(discord.home.origin).toBe('http://127.0.0.1:5123');
    const first = await discord.claim();
    expect(first.body.me).toMatchObject({ discord: { username: 'raw', name: 'Nour', avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png' }, roblox: null, access: [] });
    const again = await discord.claim();
    expect(again.status).toBe(400);
    const linked = await (await signIn('roblox', first.body.token)).claim();
    expect(linked.body.me.roblox).toMatchObject({ id: '9001', username: 'NourRblx' });
    const back = await (await signIn('discord')).claim();
    expect(back.body.me).toMatchObject({ id: first.body.me.id, number: first.body.me.number });
  });

  it('rejects a sign-in finished by someone without the verifier', async () => {
    const attempt = await signIn('discord');
    expect((await attempt.claim(randomBytes(32).toString('base64url'))).status).toBe(403);
  });

  it('links Roblox with a code sent inside the game', async () => {
    await backend.store.playerWrites.updateOne({ 'discord.id': '777' }, { $set: { roblox: null } });
    const { body } = await (await signIn('discord')).claim();
    const call = async (path: string, data: unknown) => {
      const response = await fetch(base + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${body.token}` },
        body: JSON.stringify(data),
      });
      return { status: response.status, body: (await response.json()) as any };
    };
    expect((await call('/v1/auth/code/begin', { username: 'CodePlayer' })).body.code).toBe('not_in_server');
    world.join('9002', 'CodePlayer');
    // Spelled differently, and still the right player.
    expect((await call('/v1/auth/code/begin', { username: 'codeplayer' })).body).toEqual({ username: 'CodePlayer', chat: null, delivered: true });
    const code = /^YOUR CODE : (\d{4})$/.exec(world.messages.get('CodePlayer')!.at(-1)!)![1]!;
    expect((await call('/v1/auth/code/finish', { code: '0000' })).body.code).toBe('code_wrong');
    expect((await call('/v1/auth/code/begin', { username: 'CodePlayer' })).status).toBe(429);
    const done = await call('/v1/auth/code/finish', { code });
    expect(done.body.me.roblox).toMatchObject({ id: '9002', username: 'CodePlayer', displayName: 'Coded' });
    // Pressed twice, or pressed again because the first answer got lost.
    expect((await call('/v1/auth/code/finish', { code })).body.me.roblox.id).toBe('9002');
    world.leave('9002');
    // The avatar follows by itself.
    await expect.poll(async () => (await backend.store.players.findOne({ _id: body.me.id }))?.roblox?.bodyUrl).toBe('https://tr.rbxcdn.com/a.png');
  });

  it('does not sign out an app that is slow to say who it is', async () => {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`);
    const code = await new Promise((resolve) => ws.addEventListener('close', (event) => resolve(event.code)));
    expect(code).toBe(4000);
  });

  it('opens the staff pages to owners and guards staff actions', async () => {
    const owner = await player('HardOwner', '1');
    const guest = await player('Guesty', '50');
    expect(owner.last('hello')!.me.access).toContain('owner');
    expect(guest.last('hello')!.me.access).toEqual([]);
    await expect(guest.do('settings', { roundsToWin: 1 })).rejects.toMatchObject({ status: 403 });
    await expect(guest.get('/v1/admin/see/overview')).rejects.toMatchObject({ status: 403 });
    const settings = await owner.do('settings', { acceptSeconds: 5, voteSeconds: 5, countdownSeconds: 3, settleSeconds: 0.2, returnSeconds: 15 });
    expect(settings.acceptSeconds).toBe(5);
    const capture = await owner.get('/v1/admin/see/capture?robloxId=1');
    expect(capture.position).toMatchObject({ kind: 'map' });
    await owner.do('setHub', { robloxId: '1' });
    // Where they stood, and not the edge of the map.
    expect(toPoint(backend.settings.hub!, backend.settings.mapSize)).toMatchObject({ z: expect.closeTo(3847, 0) });
    for (const [i, x] of [0.2, 0.5, 0.8].entries()) {
      await owner.do('saveArena', {
        id: null,
        arena: {
          name: `Map ${i + 1}`,
          modes: ['1v1', '2v2', '3v3'],
          radius: 150,
          spawns: [[{ kind: 'map', x, y: 0.2 }], [{ kind: 'map', x: x + 0.01, y: 0.2 }]],
        },
      });
    }
    await owner.until(() => backend.presence(guest.id) === 'ingame');
    expect((await owner.get('/v1/admin/see/overview')).players).toMatchObject([{ staffRole: { name: null } }, { staffRole: null, hasApp: true }]);
    expect((await owner.get('/v1/admin/see/audit')).rows[0].action).toBe('saveArena');
  });

  it('lets only owners link an account without a code', async () => {
    const [owner, guest] = [people.get('HardOwner')!, people.get('Guesty')!];
    const { body } = await (await signIn('discord')).claim();
    await backend.store.playerWrites.updateOne({ _id: body.me.id }, { $set: { roblox: null } });
    const { number } = body.me;
    await expect(guest.do('linkByName', { username: 'FarAway', number })).rejects.toMatchObject({ status: 403 });
    await expect(owner.do('linkByName', { username: 'NoSuchOne', number })).rejects.toMatchObject({ code: 'roblox_missing' });
    await owner.do('linkByName', { username: 'FarAway', number });
    expect(await backend.store.players.findOne({ number })).toMatchObject({ roblox: { id: '9003', username: 'FarAway' } });
    await expect(owner.do('linkByName', { username: 'FarAway', number })).rejects.toMatchObject({ code: 'already_linked' });
  });

  it('finds out how teleports behave', async () => {
    const owner = people.get('HardOwner')!;
    world.join('60', 'Helper60');
    world.move('60', 900, 900);
    await owner.until(() => backend.poller!.latest!.players.some((p) => p.id === '60' && p.location?.x === 900));
    const result = await owner.do('teleportCheck', { robloxIds: ['1', '60'] });
    expect(result).toMatchObject({ coordinates: 'works', multiTarget: 'works', offBy: 0 });
    expect(result.lagMs).toBeLessThan(2_000);
    expect(backend.settings.multiTarget).toBe(true);
    world.leave('60');
  });

  it('refuses to search without being ready', async () => {
    const outsider = await player('Outsider', '70', false);
    expect(await outsider.ask({ t: 'queue.join', modes: ['1v1'], ranked: true })).toMatchObject({ code: 'not_in_server' });
    outsider.close();
  });

  it('plays a ranked 1v1 from search to rank change', async () => {
    const a = await player('Alpha', '101');
    const b = await player('Bravo', '102');
    await Promise.all([inServer(a), inServer(b)]);
    expect(await a.ask({ t: 'queue.join', modes: ['1v1'], ranked: true })).toEqual({ ok: true });
    expect(await b.ask({ t: 'queue.join', modes: ['1v1', '2v2'], ranked: true })).toEqual({ ok: true });
    await Promise.all([a, b].map((p) => p.until(() => p.match?.phase === 'accept')));
    await a.ask({ t: 'match.accept' });
    await b.ask({ t: 'match.accept' });
    await a.until(() => a.match?.phase === 'vote');
    const options = a.match!.vote!.options;
    expect(options).toHaveLength(3);
    await a.ask({ t: 'match.vote', arenaId: options[0]!.id });
    await b.ask({ t: 'match.vote', arenaId: options[1]!.id });
    await a.until(() => a.match?.phase === 'transition');
    expect([options[0]!.id, options[1]!.id]).toContain(a.match!.arena!.id);
    await fight(a, b);
    await b.until(() => b.match?.phase === 'finished');
    expect(b.match!.result).toMatchObject({ winner: a.match!.yourTeam, reason: 'score', mvpId: a.id });
    expect(b.match!.result!.moves[a.id]).toMatchObject({ bars: 0, why: null, to: { filled: 1, size: 5 } });
    expect(b.match!.result!.moves[b.id]).toMatchObject({ bars: 0 });
    expect(JSON.stringify(b.match)).not.toContain('rating');
    await a.until(() => a.last('feed') !== undefined);
    await a.ask({ t: 'match.close' });
    await a.until(() => a.match === null);

    const { profile } = await b.get(`/v1/players/${a.id}`);
    expect(profile.stats).toMatchObject({ kills: 3, deaths: 0, wins: 1, streak: 1, bestStreak: 1, roundsWon: 3 });
    expect(profile.ladders.solo).toMatchObject({ bars: 0, played: 1, place: null });
    expect(profile.ladders.solo.rank.placementsLeft).toBe(4);
    const { matches } = await a.get(`/v1/players/${a.id}/matches`);
    expect(matches[0]).toMatchObject({ won: true, score: [3, 0], bars: 0, opponents: [{ name: 'Bravo' }] });
    const board = await a.get('/v1/leaderboard/wins');
    expect(board.rows[0].player.name).toBe('Alpha');
    expect(board.you.place).toBe(1);
  });

  it('lets only owners set a rank by hand', async () => {
    const [owner, guest, a] = [people.get('HardOwner')!, people.get('Guesty')!, people.get('Alpha')!];
    const rank = { playerId: a.id, ladder: 'team', level: 'platinum', tier: 2 };
    await expect(guest.do('setRank', rank)).rejects.toMatchObject({ status: 403 });
    await owner.do('setRank', rank);
    const { profile } = await a.get(`/v1/players/${a.id}`);
    expect(profile.ladders.team).toMatchObject({ rank: { label: 'Platinum II', filled: 0, size: 6 }, place: 1 });
    expect((await owner.get('/v1/admin/see/audit')).rows[0]).toMatchObject({ action: 'setRank', detail: 'Alpha teams: Platinum II' });
  });

  it('tells RockHard Bot who the players are, and nobody else', async () => {
    const ask = async (key: string, since = '') => {
      const response = await fetch(`${base}/bot/players?since=${since}`, { headers: { authorization: `Bearer ${key}` } });
      return { status: response.status, body: (await response.json()) as any };
    };
    const a = people.get('Alpha')!;
    expect((await ask('')).status).toBe(401);
    expect((await ask(a.token)).status).toBe(401);
    const { version, players } = (await ask('bot-key')).body;
    expect(players.find((p: any) => p.robloxName === 'Alpha')).toEqual({
      discordId: 'dev-101',
      number: expect.any(Number),
      robloxId: '101',
      robloxName: 'Alpha',
      tag: null,
      ranks: {
        solo: { level: null, tier: null, label: 'Not placed yet', placementsLeft: 4 },
        team: { level: 'platinum', tier: 2, label: 'Platinum II', placementsLeft: 0 },
      },
      level: 'platinum',
    });
    // The bot's own test reads the same example, so the two sides cannot drift apart.
    const example = JSON.parse(readFileSync(new URL('roster.json', import.meta.url), 'utf8'));
    const shape = (value: any): unknown =>
      value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)])) : null;
    expect(shape(example.players[0])).toEqual(shape(players[0]));

    expect((await ask('bot-key', version)).body).toEqual({ version, players: null });
    // The status message of the bot reads these.
    const status = await fetch(`${base}/bot/status`, { headers: { authorization: 'Bearer bot-key' } });
    expect(await status.json()).toMatchObject({ code: expect.any(String), events: expect.any(Array), searching: expect.any(Array) });
    expect((await fetch(`${base}/bot/status`)).status).toBe(401);
    await people.get('HardOwner')!.do('setRank', { playerId: a.id, ladder: 'team', level: 'diamond', tier: 1 });
    const next = (await ask('bot-key', version)).body;
    expect(next.version).not.toBe(version);
    expect(next.players.find((p: any) => p.robloxName === 'Alpha').level).toBe('diamond');
    await people.get('HardOwner')!.do('setRank', { playerId: a.id, ladder: 'team', level: 'platinum', tier: 2 });
    expect((await ask('bot-key', next.version)).body.version).toBe(version);
  });

  it('forgets someone who closes the app while it is still loading', async () => {
    const { id } = await new TestPlayer(base, 'Ghost', '199').signIn();
    const connection = { playerId: id, surface: 'overlay' as const, send: () => undefined };
    const connecting = backend.connect(connection, (await backend.store.players.findOne({ _id: id }))!);
    backend.disconnect(connection);
    await connecting;
    expect(backend.sockets.online(id)).toBe(false);
    expect(backend.people.cached(id)).toBeFalsy();
  });

  it('keeps a party together and lets only its leader search', async () => {
    const [a, b] = [people.get('Alpha')!, people.get('Bravo')!];
    const c = await player('Charlie', '103');
    const d = await player('Delta', '104');
    await Promise.all([a, b, c, d].map(inServer));
    await a.until(() => backend.director.busyWith(a.id) === null);
    await b.ask({ t: 'match.close' });
    await a.ask({ t: 'party.invite', playerId: c.id });
    await c.until(() => (c.last('party')?.invites.length ?? 0) > 0);
    await c.ask({ t: 'party.accept', partyId: c.last('party')!.invites[0]!.partyId });
    await a.until(() => a.last('party')?.party?.members.length === 2);
    expect(await c.ask({ t: 'queue.join', modes: ['2v2'], ranked: false })).toMatchObject({ code: 'party_leader' });
    expect(await a.ask({ t: 'queue.join', modes: ['1v1'], ranked: false })).toMatchObject({ code: 'party_big' });
    expect(await a.ask({ t: 'queue.join', modes: ['2v2'], ranked: false })).toEqual({ ok: true });
    await b.ask({ t: 'queue.join', modes: ['2v2'], ranked: false });
    await d.ask({ t: 'queue.join', modes: ['2v2'], ranked: false });
    await a.until(() => a.match?.phase === 'accept');
    const team = (id: string) => a.match!.players.find((p) => p.id === id)!.team;
    expect(team(a.id)).toBe(team(c.id));
    for (const p of [a, b, c, d]) await p.ask({ t: 'match.accept' });
    await a.until(() => a.match?.phase === 'transition');
    await c.until(() => c.last('voice')?.plan.kind === 'team');
    expect(c.last('voice')!.plan.peers.map((p) => p.id)).toEqual([a.id]);
    const access = await c.post('/v1/voice', {});
    const claims = JSON.parse(Buffer.from(access.token.split('.')[1], 'base64url').toString());
    expect(claims.video).toMatchObject({ room: access.room, canPublishSources: ['microphone'] });

    // Someone quits a team match: their side plays on and they have to wait before searching again.
    await d.ask({ t: 'match.forfeit' });
    await a.until(() => a.match!.players.find((p) => p.id === d.id)!.forfeited);
    await d.until(() => !!d.last('me')?.me.cooldownUntil);
    expect(await d.ask({ t: 'queue.join', modes: ['2v2'], ranked: false })).toMatchObject({ code: 'cooldown' });
    await fight(a, b);
    expect(a.match!.result!.moves).toEqual({});
  });

  it('keeps Discord accounts between the player and staff, and brings them up to date', async () => {
    const [owner, a] = [people.get('HardOwner')!, people.get('Alpha')!];
    const old = { id: '777', username: 'Old Name', avatarUrl: '' };
    const { _id: id, number } = (await backend.store.players.findOne({ 'discord.id': '777' }))!;
    // Written by an older version, which mistook the shown name for the username.
    await backend.store.playerWrites.updateOne({ _id: id }, { $set: { discord: old as never } });
    await backend.store.open();
    expect((await backend.store.players.findOne({ _id: id }))!.discord).toMatchObject({ username: '', name: 'Old Name' });

    await owner.get(`/v1/players/${id}`);
    const name = async () => (await owner.get(`/v1/players/${id}`)).profile;
    for (let i = 0; i < 100 && (await name()).discordName !== 'Nour 2'; i++) await new Promise((r) => setTimeout(r, 20));
    expect(await name()).toMatchObject({
      discordName: 'Nour 2',
      name: 'FarAway',
      discord: { id: '777', username: 'raw2' },
      avatarUrl: 'https://cdn.discordapp.com/avatars/777/abc.png?size=128',
      bodyUrl: 'https://tr.rbxcdn.com/a.png',
    });
    expect((await a.get(`/v1/players/${id}`)).profile.discord).toBeNull();
    expect((await a.get(`/v1/players/${a.id}`)).profile.discord).toEqual({ id: 'dev-101', username: 'Alpha' });

    const found = async (who: TestPlayer, q: string) =>
      (await who.get(`/v1/players?q=${encodeURIComponent(q)}`)).players.map((p: { id: string }) => p.id);
    expect(await found(a, `#${number}`)).toContain(id);
    expect(await found(a, 'nour')).toEqual([id]);
    expect(await found(owner, 'raw2')).toEqual([id]);
    expect(await found(owner, '777')).toEqual([id]);
    expect(await found(a, 'raw2')).toEqual([]);
    expect(await found(a, '777')).toEqual([]);
  });

  it('connects friends', async () => {
    const [a, b] = [people.get('Alpha')!, people.get('Bravo')!];
    await a.ask({ t: 'friend.add', playerId: b.id });
    await b.until(() => b.last('friends')!.friends.received.length === 1);
    expect(await a.ask({ t: 'friend.add', playerId: b.id })).toMatchObject({ code: 'friend_sent' });
    await b.ask({ t: 'friend.accept', playerId: a.id });
    await a.until(() => a.last('friends')!.friends.friends[0]?.name === 'Bravo');
    const { players } = await a.get('/v1/players?q=brav');
    expect(players[0].id).toBe(b.id);
  });

  it('lets players hear each other by distance', async () => {
    const [a, b] = [people.get('Alpha')!, people.get('Bravo')!];
    await a.until(() => backend.director.busyWith(a.id) === null && backend.director.busyWith(b.id) === null);
    for (const id of ['1', '50', '103', '104']) world.move(id, 2000, 2000);
    const heard = () => a.last('voice')!.plan.peers.find((p) => p.id === b.id);
    /** Puts the two this far apart and waits for the backend to notice. */
    const apart = async (units: number) => {
      const at = (id: string) => backend.poller!.latest!.players.find((p) => p.id === id)?.location?.x;
      // Again and again, because the match before may still be respawning them or sending them to the hub.
      await a.until(() => {
        world.move('101', -2000, -2000);
        world.move('102', -2000 - units, -2000);
        return at('101') === -2000 && at('102') === -2000 - units;
      });
      await new Promise((resolve) => setTimeout(resolve, 300));
    };
    await apart(60);
    expect(heard()!.volume).toBeGreaterThan(0.5);
    await apart(140);
    expect(heard()!.volume).toBeLessThan(0.5);
    await apart(200);
    expect(heard()).toBeUndefined();
    await apart(140);
    expect(heard()).toBeUndefined();
  });

  it('removes players without the app, but never staff', async () => {
    const owner = people.get('HardOwner')!;
    people.get('Guesty')!.close();
    world.join('80', 'NoAppGuy');
    world.join('81', 'ModWithoutApp');
    // Staff by a Discord role, with the app closed.
    const mod = await player('ModWithoutApp', '81');
    mod.close();
    await owner.do('saveAccess', { rules: { '50000': ['live'] } });
    await backend.access.hear({ roles: [{ id: '50000', name: 'Mods', color: '' }], members: { 'dev-81': ['50000'] } });
    await owner.do('settings', { requireApp: true, requireAppSeconds: 30 });
    backend.settings.requireAppSeconds = 3;
    await owner.until(() => !world.players.has('80'), 20_000);
    expect(world.commands.some((c) => c.command.startsWith(':kick NoAppGuy'))).toBe(true);
    expect(world.players.has('81')).toBe(true);
    expect(world.players.has('101')).toBe(true);
    await owner.do('settings', { requireApp: false, requireAppSeconds: 120 });
  });

  it('keeps everybody but staff out while the server is closed', async () => {
    const owner = people.get('HardOwner')!;
    const b = people.get('Bravo')!;
    world.join('82', 'LateGuy');
    await owner.do('settings', { serverOpen: false });
    await owner.until(() => !world.players.has('82') && !world.players.has('102'), 40_000);
    expect(world.commands.some((c) => c.command.startsWith(':kick LateGuy'))).toBe(true);
    // The mod of the test before.
    expect(world.players.has('81')).toBe(true);
    expect(await b.ask({ t: 'queue.join', modes: ['1v1'], ranked: true })).toMatchObject({ code: 'server_closed' });
    await owner.do('settings', { serverOpen: true });
    await owner.until(() => !world.players.has('101'), 40_000);
    world.join('101', 'Alpha');
    world.join('102', 'Bravo');
    await Promise.all([people.get('Alpha')!, b].map(inServer));
  });

  it('bans a player from searching and from the server', async () => {
    const owner = people.get('HardOwner')!;
    const b = people.get('Bravo')!;
    await owner.do('ban', { playerId: b.id, hours: 1, reason: 'Testing' });
    await b.until(() => b.last('me')?.me.banned?.reason === 'Testing');
    expect(await b.ask({ t: 'queue.join', modes: ['1v1'], ranked: true })).toMatchObject({ ok: false });
    await owner.until(() => !world.players.has('102'), 20_000);
  });

  it('serves the website and closes unknown sessions', async () => {
    const home = await (await fetch(base)).text();
    expect(home).toContain('Download for Windows');
    // The website, the app and the dashboard lead to each other.
    expect(home).toContain('href="https://discord.gg/hardpvp"');
    expect(home).toContain('href="/dashboard"');
    expect(people.get('Alpha')!.last('hello')!.links).toEqual({
      website: backend.config.PUBLIC_URL,
      discord: 'https://discord.gg/hardpvp',
      discordApp: 'd',
      dashboard: `${backend.config.PUBLIC_URL}/dashboard`,
      chat: false,
    });
    expect((await fetch(`${base}/v1/me`, { headers: { authorization: 'Bearer nope' } })).status).toBe(401);
    expect((await fetch(`${base}/v1/players/x`, {})).status).toBe(401);
  });
});

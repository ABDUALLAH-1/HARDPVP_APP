import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ACCESS_PRESETS } from '@hardpvp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');

describe.skipIf(!process.env.TEST_MONGODB_URI)('staff and the game server', () => {
  const asked: string[] = [];
  const mapFolder = mkdtempSync(join(tmpdir(), 'county-'));
  const stage = new Stage({
    config: { ERLC_WEBHOOK_KEY: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), MAP_FOLDER: mapFolder },
    // The source of the map, with one picture at level 1.
    outside: async (input, init) => {
      const url = String(input);
      if (new URL(url).hostname === '127.0.0.1') return fetch(input, init);
      asked.push(url);
      if (url.endsWith('meta.json')) return Response.json({ present: { 1: '0100' } });
      if (url.endsWith('mapdata-summer.json')) return Response.json({ postal: [{ p: [100, 100], t: '101' }], atms: [{ p: [5500, 5500] }] });
      const tile = /z\d\/\d_\d\.webp$/.exec(url);
      return tile ? new Response(tile[0]) : new Response('', { status: 404 });
    },
  });
  const { world } = stage;
  let owner: TestPlayer;
  let mod: TestPlayer;
  let helper: TestPlayer;
  let a: TestPlayer;
  let b: TestPlayer;
  beforeAll(async () => {
    await stage.open();
    owner = await stage.prepare();
    await stage.giveAccess({ 'dev-2': 'moderator', 'dev-3': 'helper' });
    [mod, helper, a, b] = await Promise.all([
      stage.player('Moddy', '2'), stage.player('Helpy', '3'), stage.player('Alpha', '101'), stage.player('Bravo', '102'),
    ]) as [TestPlayer, TestPlayer, TestPlayer, TestPlayer];
    await Promise.all([a, b].map(stage.inServer));
  });
  afterAll(async () => {
    await stage.close();
    rmSync(mapFolder, { recursive: true, force: true });
  });

  const notices = (p: TestPlayer) => p.log.flatMap((m) => (m.t === 'notice' ? [m.notice.title] : []));
  const told = (p: TestPlayer, title: string | RegExp) =>
    p.until(() => notices(p).some((n) => (typeof title === 'string' ? n.includes(title) : title.test(n))), 10_000);
  const see = async (p: TestPlayer, view: string) => p.get(`/v1/admin/see/${view}`);

  it('takes a report after a match, with the match', async () => {
    for (const p of [a, b]) await p.ask({ t: 'queue.join', modes: ['1v1'], ranked: true });
    await stage.play(a, b);
    await expect.poll(async () => (await b.get(`/v1/players/${b.id}/matches`)).matches.length).toBe(1);
    const [match] = (await b.get(`/v1/players/${b.id}/matches`)).matches;
    await expect(b.post('/v1/reports', { playerId: b.id, kind: 'toxic' })).rejects.toMatchObject({ code: 'report_self' });
    await expect(b.post('/v1/reports', { playerId: helper.id, matchId: match.id, kind: 'toxic' })).rejects.toMatchObject({ code: 'no_match' });
    await b.post('/v1/reports', { playerId: a.id, matchId: match.id, kind: 'cheating', text: 'Never missed' });
    await expect(b.post('/v1/reports', { playerId: a.id, matchId: match.id, kind: 'toxic' })).rejects.toMatchObject({ code: 'report_open' });
    await told(mod, 'Bravo reported Alpha');
    expect(notices(helper)).toEqual([]);

    expect((await see(helper, 'overview')).open).toEqual({ reports: 1, appeals: 0 });
    const [report] = (await see(helper, 'reports')).reports;
    expect(report).toMatchObject({
      source: 'app', kind: 'cheating', text: 'Never missed', from: { name: 'Bravo' }, about: [{ name: 'Alpha' }],
      match: { id: match.id, mode: '1v1', ranked: true, score: expect.arrayContaining([1, 0]) },
    });
    await expect(helper.do('closeReport', { id: report.id, outcome: 'acted' })).rejects.toMatchObject({ status: 403 });
    await mod.do('closeReport', { id: report.id, outcome: 'nothing', answer: 'We watched it' });
    await told(b, 'Staff looked at your report about Alpha');
    await expect(mod.do('closeReport', { id: report.id, outcome: 'acted' })).rejects.toMatchObject({ status: 409 });
    expect((await see(helper, 'reports')).reports).toEqual([]);
    expect((await see(helper, 'reports?open=false')).reports).toHaveLength(1);
  });

  it('shows the map, and only owners draw on it', async () => {
    const county = await see(helper, 'county');
    expect(county.tiles).toMatch(/\/map\/$/);
    // The postal code 100 px into the source's map lies 100 / 5.5 units from its corner.
    expect(county.places).toEqual([
      { kind: 'postal', name: '101', x: -4.7, z: -4.9 },
      { kind: 'atm', name: 'ATM', x: 977.1, z: 976.9 },
    ]);
    const tile = (path: string) => fetch(`${stage.base}/map/${path}`);
    const picture = await tile('1/1_0.webp');
    expect([picture.status, picture.headers.get('content-type'), await picture.text()]).toEqual([200, 'image/webp', 'z1/1_0.webp']);
    await tile('1/1_0.webp');
    for (const none of ['1/0_0.webp', '1/2_0.webp', '9/0_0.webp', '1/..%2f..%2fmeta.json']) expect((await tile(none)).status).toBe(404);
    expect(asked.filter((url) => url.includes('/z'))).toEqual(['https://erlc-tools.com/map-tiles/summer/z1/1_0.webp']);

    const zone = { name: 'Bank', color: '#ff0000', points: [{ x: 1, z: 1 }, { x: 5, z: 1 }, { x: 5, z: 5 }] };
    await expect(mod.do('saveMark', { id: null, mark: zone })).rejects.toMatchObject({ status: 403 });
    await expect(owner.do('saveMark', { id: null, mark: { ...zone, points: zone.points.slice(1) } })).rejects.toMatchObject({ status: 400 });
    const { id } = await owner.do('saveMark', { id: null, mark: zone });
    const spots = await see(helper, 'spots');
    expect(spots.marks).toEqual([{ id, ...zone }]);
    expect(spots.arenas[0]).toMatchObject({ name: expect.any(String), x: expect.any(Number), z: expect.any(Number) });
    // A Player gets the Arenas and nothing of the staff.
    const mine = await a.get('/v1/map');
    expect(mine.spots).toMatchObject({ hub: null, marks: [] });
    expect(mine.spots.arenas.length).toBeGreaterThan(0);
    await owner.do('deleteMark', { id });
    expect((await see(helper, 'spots')).marks).toEqual([]);
    await expect(see(a, 'spots')).rejects.toMatchObject({ status: 403 });
  });

  it('finds any player by where they are', async () => {
    const names = async (query: string) => (await see(mod, `players?${query}`)).players.map((p: { name: string }) => p.name).sort();
    expect(await names('filter=staff')).toEqual(expect.arrayContaining(['Helpy', 'Moddy']));
    expect(await names('filter=staff')).not.toContain('Alpha');
    expect(await names('filter=server')).toEqual(expect.arrayContaining(['Alpha', 'Bravo']));
    await stage.player('Zulu', '150', false);
    expect(await names('filter=server')).not.toContain('Zulu');
    expect(await names('filter=app')).toContain('Zulu');
    expect(await names('filter=match')).toEqual([]);
    expect(await names('q=alph')).toEqual(['Alpha']);
    const { players, more } = await see(mod, 'players?skip=1');
    expect(more).toBe(false);
    expect(players).toHaveLength((await see(mod, 'players')).players.length - 1);
    const [alpha] = (await see(mod, 'players?q=alph')).players;
    expect(alpha).toMatchObject({ inServer: true, staffRole: null, banned: false });
  });

  it('remembers who changed a setting', async () => {
    const { settings } = await see(owner, 'overview');
    await owner.do('settings', { maxMatches: settings.maxMatches + 1, queueOpen: settings.queueOpen });
    const { changes } = await see(owner, 'settingChanges');
    expect(changes.maxMatches).toMatchObject({ by: expect.any(String), at: expect.any(Number) });
    expect(changes.queueOpen).toBeUndefined();
    await expect(see(helper, 'settingChanges')).rejects.toMatchObject({ status: 403 });
    await owner.do('settings', { maxMatches: settings.maxMatches });
  });

  it('bans for a day at three warnings, and an appeal can end it', async () => {
    await expect(helper.do('warn', { playerId: b.id, reason: 'Spam' })).rejects.toMatchObject({ status: 403 });
    await expect(mod.do('warn', { playerId: helper.id, reason: 'Spam' })).rejects.toMatchObject({ status: 403 });
    expect(await mod.do('warn', { playerId: b.id, reason: 'Wrong one' })).toEqual({ points: 1, banHours: null });
    const { warnings } = await see(mod, `file?playerId=${b.id}`);
    await mod.do('removeWarning', { id: warnings[0].id });
    expect(await mod.do('warn', { playerId: b.id, reason: 'Spam', points: 2 })).toEqual({ points: 2, banHours: null });
    await told(b, 'You got a warning');
    expect(await b.get('/v1/record')).toMatchObject({ points: 2, limit: 3, appeal: null });
    await expect(b.post('/v1/appeals', { text: 'I did nothing wrong' })).rejects.toMatchObject({ code: 'not_banned' });

    expect(await mod.do('warn', { playerId: b.id, reason: 'Spam again' })).toEqual({ points: 3, banHours: 24 });
    await b.until(() => !!b.last('me')?.me.banned);
    expect(await b.get('/v1/record')).toMatchObject({ points: 0 });
    await expect(b.post('/v1/reports', { playerId: a.id, kind: 'toxic' })).rejects.toMatchObject({ code: 'banned' });
    // A ban also puts them out of the Game Server.
    await b.until(() => stage.backend.presence(b.id) === 'app', 10_000);

    await b.post('/v1/appeals', { text: 'My brother was playing' });
    await expect(b.post('/v1/appeals', { text: 'Please, my brother' })).rejects.toMatchObject({ code: 'appeal_sent' });
    await expect(see(helper, 'appeals')).rejects.toMatchObject({ status: 403 });
    const [appeal] = (await see(mod, 'appeals')).appeals;
    expect(appeal).toMatchObject({ player: { name: 'Bravo' }, ban: { reason: expect.stringContaining('Spam again') } });
    await expect(mod.do('closeAppeal', { id: appeal.id, accepted: true })).rejects.toMatchObject({ status: 403 });
    await owner.do('closeAppeal', { id: appeal.id, accepted: true, answer: 'Last chance' });
    await told(b, 'Your appeal was accepted');
    await b.until(() => b.last('me')!.me.banned === null);
    world.join('102', 'Bravo');
    await stage.inServer(b);

    const file = await see(mod, `file?playerId=${b.id}`);
    expect(file).toMatchObject({ ban: null, points: 0, bans: [{ by: 'Moddy', lifted: { by: 'HardOwner' } }], appeals: [{ closed: { accepted: true } }] });
    expect(file.warnings.map((w: { state: string }) => w.state).sort()).toEqual(['paid', 'paid', 'removed']);
    expect(file.matches).toHaveLength(1);
  });

  it('keeps notes, which only their writer or staff with the right to delete them', async () => {
    await mod.do('addNote', { playerId: a.id, text: 'Second account of someone' });
    await expect(a.do('addNote', { playerId: b.id, text: 'Hello' })).rejects.toMatchObject({ status: 403 });
    const { notes, log } = await see(helper, `file?playerId=${a.id}`);
    expect(notes).toMatchObject([{ by: { name: 'Moddy' }, text: 'Second account of someone' }]);
    expect(log).toEqual([]);
    await expect(helper.do('deleteNote', { id: notes[0].id })).rejects.toMatchObject({ code: 'not_allowed' });
    await owner.do('deleteNote', { id: notes[0].id });
    expect((await see(helper, `file?playerId=${a.id}`)).notes).toEqual([]);
  });

  it('writes down who came, what staff typed and who asked for help', async () => {
    world.type('2', ':pm all Welcome');
    world.callMod('101');
    await told(helper, 'Alpha asks for a moderator');
    expect((await see(helper, 'overview')).calls).toMatchObject([{ caller: { name: 'Alpha', playerId: a.id }, answeredBy: null }]);
    world.answerCall('2');
    await expect.poll(async () => (await see(helper, 'overview')).calls[0].answeredBy).toBe('Moddy');
    world.join('90', 'Visitor');
    await mod.until(() => stage.backend.poller!.latest!.players.some((p) => p.id === '90'));
    world.leave('90');
    await expect.poll(async () => (await see(mod, 'log?robloxId=90')).rows.map((r: { kind: string }) => r.kind).sort()).toEqual(['join', 'leave']);
    expect((await see(mod, 'log?kind=command')).rows).toMatchObject([{ text: ':pm all Welcome', player: { name: 'Moddy', playerId: mod.id } }]);
    expect((await see(mod, 'log?kind=call')).rows).toMatchObject([{ text: 'Moddy', player: { name: 'Alpha' } }]);
    await expect(see(helper, 'log')).rejects.toMatchObject({ status: 403 });

    const { rows } = await see(owner, 'activity');
    expect(rows.map((r: any) => [r.player.name, r.staffRole.name])).toEqual([['HardOwner', null], ['Moddy', 'Role 10001'], ['Helpy', 'Role 10000']]);
    expect(rows[1]).toMatchObject({ reports: 1, warnings: 3, commands: 1 });
    await expect(see(mod, 'activity')).rejects.toMatchObject({ status: 403 });
  });

  it('notices impossible kills and traded wins, and only tells staff', async () => {
    for (let i = 0; i < 5; i++) world.join(`20${i}`, `Target${i}`);
    for (let i = 0; i < 5; i++) world.kill('101', `20${i}`);
    await told(mod, /Alpha: \d kills/);
    const match = (await stage.backend.store.matches.findOne({}))!;
    const now = Date.now();
    await stage.backend.store.matches.insertMany([1, 2, 3, 4].map((i) => ({ ...match, _id: `copy-${i}`, endedAt: now - i })));
    await stage.backend.watch.match(match);
    await stage.backend.watch.match(match);
    const { reports } = await see(helper, 'reports');
    expect(reports.map((r: any) => [r.source, r.kind])).toEqual([['watch', 'trading'], ['watch', 'cheating']]);
    expect((await see(mod, `file?playerId=${a.id}`)).ban).toBeNull();
    for (let i = 0; i < 5; i++) world.leave(`20${i}`);
  });

  const hook = (payload: unknown, { key = privateKey, at = Math.floor(Date.now() / 1000) } = {}) => {
    const body = JSON.stringify(payload);
    const timestamp = String(at);
    return fetch(`${stage.base}/erlc/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-signature-timestamp': timestamp,
        'x-signature-ed25519': sign(null, Buffer.from(timestamp + body), key).toString('hex'),
      },
      body,
    });
  };

  it('answers what players type in the game, when ER:LC signed it', async () => {
    const rank = { event: 'CustomCommand', data: { player: 'Alpha:101', command: ';rank' } };
    expect((await hook(rank, { key: generateKeyPairSync('ed25519').privateKey })).status).toBe(401);
    expect((await hook(rank, { at: Math.floor(Date.now() / 1000) - 3_600 })).status).toBe(401);
    expect((await fetch(`${stage.base}/erlc/webhook`, { method: 'POST', body: '{}' })).status).toBe(401);
    expect(stage.backend.links.chat).toBe(false);
    expect((await hook(rank)).status).toBe(200);
    await told(a, /^Alpha: 1v1 Not placed yet/);
    expect(stage.backend.links.chat).toBe(true);
    await expect.poll(() => stage.backend.store.loadChatSeen()).toBe(true);

    await hook({ player: 'Alpha:101', command: ';report brav pushed me off' });
    await told(mod, 'Alpha reported Bravo');
    expect((await see(mod, 'reports')).reports[0]).toMatchObject({ source: 'game', kind: 'other', text: 'pushed me off' });

    // The same words in the command log and by the webhook are one message.
    world.type('101', ';queue 1v1 unranked');
    await hook({ player: 'Alpha:101', command: ';queue 1v1 unranked' });
    await a.until(() => a.last('queue')?.queue?.modes.join() === '1v1');
    await hook({ player: 'Alpha:101', command: ';queue leave' });
    await a.until(() => a.last('queue')!.queue === null);
    await expect((await hook({ something: ['else', 1] })).status).toBe(200);
    expect(stage.logged.at(-1)).toContain('{something: [string]}');
  });

  it('does not listen to another server, whose webhooks ER:LC signs with the same key', async () => {
    await hook({ player: 'Stranger:999', command: ';rank' });
    await hook({ player: 'Alpha:101', command: ';rank brav' });
    await told(a, /^Bravo: 1v1/);
    expect(stage.backend.commands.recent.map((job) => job.label)).not.toContain('Answer Stranger');
  });

  it('links Roblox when the code is typed in the game', async () => {
    const c = await new TestPlayer(stage.base, 'Newcomer', '300').signIn();
    await stage.backend.store.playerWrites.updateOne({ _id: c.id }, { $set: { roblox: null } });
    world.join('300', 'Newcomer');
    const { chat } = await c.post('/v1/auth/code/begin', { username: 'Newcomer' });
    expect(chat).toMatch(/^;link \d{4}$/);
    // The code sent into the game is not the one to type, and it only works for the account it was made for.
    expect(world.messages.get('Newcomer')!.at(-1)).not.toContain(chat.slice(6));
    await hook({ player: 'Bravo:102', command: chat });
    await told(b, 'Start linking in the HARDPVP app first');
    expect((await c.get('/v1/me')).me.roblox).toBeNull();
    await hook({ player: 'Newcomer:300', command: chat });
    await expect.poll(async () => (await c.get('/v1/me')).me.roblox?.id).toBe('300');
  });

  it('corrects kills and deaths, never below zero, and gives out IDs', async () => {
    const correct = (p: TestPlayer, input: object) => p.do('adjustStats', { playerId: b.id, stat: 'streetKills', reason: 'Lost in a crash', ...input });
    await expect(correct(mod, { amount: 5 })).rejects.toMatchObject({ status: 403 });
    await expect(correct(owner, { amount: 5, reason: '' })).rejects.toMatchObject({ status: 400 });
    const stats = async () => (await b.get(`/v1/players/${b.id}`)).profile.stats;
    const before = (await stats()).streetKills;
    await correct(owner, { amount: 5 });
    expect((await stats()).streetKills).toBe(before + 5);
    await correct(owner, { amount: -1_000 });
    expect((await stats()).streetKills).toBe(0);
    expect((await see(owner, 'audit')).rows[0]).toMatchObject({ action: 'adjustStats', detail: expect.stringContaining('Lost in a crash') });

    const old = b.last('me')!.me.number;
    const change = (p: TestPlayer, number: number) => owner.do('changeNumber', { playerId: p.id, number, reason: 'Asked for it' });
    await expect(change(b, a.last('me')!.me.number)).rejects.toMatchObject({ code: 'number_taken' });
    await change(b, 777);
    await b.until(() => b.last('me')!.me.number === 777);
    await expect(change(a, old)).rejects.toMatchObject({ code: 'number_taken' });
    for (const number of [777, old]) expect((await see(owner, `players?q=${number}`)).players[0]).toMatchObject({ id: b.id, number: 777 });
    // Going back to an ID of their own is fine.
    await change(b, old);
  });

  it('shows everyone the Discord role somebody is staff with', async () => {
    const role = async (p: TestPlayer) => (await a.get(`/v1/players/${p.id}`)).profile.staffRole;
    expect(await role(mod)).toEqual({ name: 'Role 10001', color: '#ffffff' });
    expect(await role(owner)).toEqual({ name: null, color: '' });
    expect(await role(b)).toBeNull();
  });

  it('keeps staff safe from staff, and hands out access only through owners', async () => {
    await stage.giveAccess({ 'dev-2': 'admin', 'dev-3': 'helper' });
    for (const target of [helper, mod, owner]) {
      await expect(mod.do('ban', { playerId: target.id, hours: 1, reason: 'No' })).rejects.toMatchObject({ code: 'staff_target' });
    }
    await expect(see(mod, 'access')).rejects.toMatchObject({ status: 403 });
    await expect(mod.do('saveAccess', { rules: {} })).rejects.toMatchObject({ status: 403 });
    const page = await see(owner, 'access');
    expect(page).toMatchObject({ connected: true });
    expect(page.people).toMatchObject([
      { owner: true, playerId: owner.id },
      { owner: false, name: 'Moddy', playerId: mod.id, roleIds: ['10002'] },
      { owner: false, name: 'Helpy', playerId: helper.id, roleIds: ['10000'] },
    ]);
    // A right brings its page along, and somebody without the live page sees nobody's match or commands.
    await owner.do('saveAccess', { rules: { '10002': ['closeReport'] } });
    await mod.until(() => mod.last('me')!.me.access.join() === 'reports,closeReport');
    expect(await see(mod, 'overview')).toMatchObject({ commands: { recent: [] }, calls: [], alerts: [] });
    await expect(see(helper, 'overview')).rejects.toMatchObject({ status: 403 });
    await stage.giveAccess({ 'dev-2': 'moderator', 'dev-3': 'helper' });
  });

  it('lets RockHard Bot act for whoever is signed in to the dashboard', async () => {
    const ask = async (body: unknown, key = 'bot-key') => {
      const response = await fetch(`${stage.base}/bot/staff`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: (await response.json()) as any };
    };
    expect((await ask({ discordId: '12345', ask: 'access' }, owner.token)).status).toBe(401);
    expect((await ask({ discordId: '12345', ask: 'access' })).body).toEqual({ access: [], robloxId: null });
    expect((await ask({ discordId: '12345', ask: 'see', name: 'overview' })).body.code).toBe('no_account');
    await stage.backend.people.update(mod.id, { $set: { 'discord.id': '12345' } });
    expect((await ask({ discordId: '12345', ask: 'see', name: 'overview' })).status).toBe(403);
    await stage.giveAccess({ '12345': 'moderator' });
    expect((await ask({ discordId: '12345', ask: 'access' })).body).toEqual({ access: ACCESS_PRESETS.moderator, robloxId: '2' });
    expect((await ask({ discordId: '12345', ask: 'see', name: 'overview', input: {} })).body.result.status).toBeDefined();
    expect((await ask({ discordId: '12345', ask: 'see', name: 'audit' })).status).toBe(403);
    expect((await ask({ discordId: '12345', ask: 'do', name: 'settings', input: { roundsToWin: 5 } })).status).toBe(403);
    expect((await ask({ discordId: '12345', ask: 'do', name: 'addNote', input: { playerId: a.id, text: 'From the browser' } })).status).toBe(200);
    expect((await see(owner, 'audit')).rows[0]).toMatchObject({ actor: 'Moddy', action: 'addNote', detail: 'Alpha' });
    expect((await ask({ discordId: '12345', ask: 'see', name: 'constructor' })).status).toBe(404);
    expect((await ask({ discordId: '12345', ask: 'see', name: 'audit', language: 'ar' })).body.message).toBe('صلاحياتك في الطاقم لا تسمح بذلك.');
  });

  it('speaks Arabic to an app that is in Arabic', async () => {
    const c = new TestPlayer(stage.base, 'Charlie', '103');
    c.language = 'ar';
    await c.signIn();
    await c.open();
    await expect(c.get('/v1/admin/see/audit')).rejects.toThrow('صلاحياتك في الطاقم لا تسمح بذلك.');
    expect(await c.ask({ t: 'match.rematch' })).toMatchObject({ ok: false, message: expect.stringMatching(/[\u0600-\u06ff]/) });
    await mod.do('warn', { playerId: c.id, reason: 'Spam' });
    await told(c, 'وصلك تحذير');
  });
});

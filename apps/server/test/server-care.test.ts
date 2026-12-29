import { settingsSchema, type Settings } from '@hardpvp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Snapshot, SnapshotPlayer } from '../src/erlc/client.ts';
import { Care } from '../src/services/care.ts';
import { Desk } from '../src/services/desk.ts';
import { Team, type TeamDeps } from '../src/services/team.ts';
import { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

const MINUTE = 60_000;
const row = (id: string, name: string, team = 'Civilian', x = 0) => ({ id, name, team, location: { x, z: 0 } }) as SnapshotPlayer;
const snapshot = (players: SnapshotPlayer[], vehicles: Snapshot['vehicles'] = []) => ({ players, vehicles }) as Snapshot;

describe('what the Game Server is told by itself', () => {
  function care(change: Partial<Settings>, roles: string[] | null = []) {
    let now = 0;
    const sent: string[] = [];
    const service = new Care({
      now: () => now,
      commands: { add: ({ command }: { command: string }) => void sent.push(command) } as never,
      settings: () => ({ ...settingsSchema.parse({}), ...change }),
      isStaff: (id) => id === '9',
      rolesOf: () => roles,
      teamBan: (id, team) => id === '5' && team === 'Police',
    });
    return { service, sent, wait: (ms: number) => (now += ms) };
  }

  it('kicks accounts that are called like a crowd, but not staff', () => {
    const { service, sent } = care({});
    service.onSnapshot(snapshot([row('1', 'Others'), row('2', 'Someone'), row('9', 'all')]));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^:kick Others /);
  });

  it('tells somebody to leave a team or vehicle first, and kicks them only when they stay', () => {
    const { service, sent, wait } = care({ limitSeconds: 30, limits: [{ kind: 'vehicle', name: 'Tank', roles: ['77777'] }] });
    const now = () => service.onSnapshot(snapshot([row('5', 'Banned', 'Police'), row('6', 'Driver')], [{ name: 'Big Tank', owner: 'Driver' }]));
    now();
    now();
    expect(sent.map((c) => c.split(' ').slice(0, 2).join(' '))).toEqual([':pm Banned', ':pm Driver']);
    wait(31_000);
    service.onSnapshot(snapshot([row('5', 'Banned'), row('6', 'Driver')], [{ name: 'Big Tank', owner: 'Driver' }]));
    expect(sent.slice(2).map((c) => c.split(' ').slice(0, 2).join(' '))).toEqual([':kick Driver']);
  });

  it('removes nobody for a role while RockHard Bot is silent, or who has it', () => {
    for (const roles of [null, ['77777']]) {
      const { service, sent } = care({ limits: [{ kind: 'team', name: 'Police', roles: ['77777'] }] }, roles);
      service.onSnapshot(snapshot([row('6', 'Someone', 'Police')]));
      expect(sent).toEqual([]);
    }
  });

  it('repeats messages, the time and the weather, only for somebody', () => {
    const { service, sent, wait } = care({ reminders: [{ text: 'Read the rules', minutes: 10 }], gameTime: 12, gameWeather: 'clear', skyMinutes: 5 });
    service.tick(0);
    expect(sent).toEqual([]);
    service.tick(3);
    expect(sent).toHaveLength(2);
    wait(11 * MINUTE);
    service.tick(3);
    expect(sent.slice(2)).toEqual([expect.stringContaining('Read the rules'), sent[0], sent[1]]);
  });
});

describe('Shifts of staff who do not move', () => {
  it('says it once, again later, and when they move, and never while on a break', async () => {
    let now = 0;
    const settings = settingsSchema.parse({ afkMinutes: 5, afkAgainMinutes: 5, shiftAwayMinutes: 5, posts: { afk: '12345' } });
    const desk = new Desk(() => settings, () => 1);
    const player = { _id: 'p', roblox: { id: '3', username: 'Helpy' }, discord: { id: 'd', username: 'Helpy' } };
    const told: string[] = [];
    const team = new Team({
      now: () => now,
      store: { shifts: { insertOne: async () => {}, updateOne: async () => {} } },
      people: { must: async () => player, card: () => ({ id: 'p', name: 'Helpy' }) },
      access: { of: () => ['live'] },
      settings: () => settings,
      desk,
      inServer: () => true,
      tell: (_: unknown, text: string) => void told.push(text),
      notify: (_: string, title: string) => void told.push(title),
    } as unknown as TeamDeps);
    const after = async (minutes: number, x: number | null) => {
      now += minutes * MINUTE;
      await team.onSnapshot(snapshot(x === null ? [] : [row('3', 'Helpy', 'Civilian', x)]));
      const { posts } = desk.answer(0, null);
      return posts.map((p) => p.text);
    };
    await team.start(player as never);
    expect(await after(0, 0)).toEqual([]);
    expect(await after(5, 1)).toEqual(['afk']);
    expect(team.shiftOf('p')!.afk).toBe(true);
    expect(await after(5, 1)).toEqual(['afk', 'afkStill']);
    expect(await after(5, 1)).toHaveLength(2);
    expect(await after(1, 500)).toEqual(['afk', 'afkStill', 'afkBack']);
    await team.pause(player as never);
    expect(await after(20, 500)).toHaveLength(3);
    await team.pause(player as never);
    await after(0, 500);
    // Gone for long enough: it ends when they were last seen.
    expect(team.shiftOf('p')!.workedMs).toBe(16 * MINUTE);
    await after(6, null);
    expect(team.shiftOf('p')).toBeNull();
    expect(told).toHaveLength(2);
  });
});

describe.skipIf(!process.env.TEST_MONGODB_URI)('the Game Server and the Staff Team', () => {
  const outside: typeof fetch = async (input, init) => {
    const url = String(input);
    if (new URL(url).hostname === '127.0.0.1') return fetch(input, init);
    if (url === 'https://users.roblox.com/v1/usernames/users') {
      const { usernames } = JSON.parse(String(init!.body));
      return Response.json({ data: usernames[0] === 'Raider' ? [{ id: 900, name: 'Raider', displayName: 'Raider' }] : [] });
    }
    if (url === 'https://users.roblox.com/v1/users/901') return Response.json({ created: new Date(Date.now() - 86_400_000).toISOString() });
    if (url === 'https://users.roblox.com/v1/users/902') return Response.json({ created: '2020-01-01T00:00:00Z' });
    if (url.startsWith('https://groups.roblox.com/v1/users/902/')) return Response.json({ data: [{ group: { id: 42 } }] });
    return new Response('', { status: 404 });
  };
  const stage = new Stage({ outside });
  const { world } = stage;
  let owner: TestPlayer;
  let boss: TestPlayer;
  let mod: TestPlayer;
  let helper: TestPlayer;
  let a: TestPlayer;
  let b: TestPlayer;
  const [HELPER, MOD, ADMIN] = ['10001', '10002', '10003'];
  const settings = (change: object) => owner.do('settings', change);
  const see = (p: TestPlayer, view: string) => p.get(`/v1/admin/see/${view}`);
  let got = 0;
  const desk = async () => {
    const response = await fetch(`${stage.base}/bot/desk`, {
      method: 'POST',
      headers: { authorization: 'Bearer bot-key', 'content-type': 'application/json' },
      body: JSON.stringify({ channels: [{ id: '55555', name: 'log' }], got }),
    });
    const answer = (await response.json()) as any;
    got = Math.max(got, ...answer.posts.map((p: any) => p.id), ...answer.moves.map((m: any) => m.id));
    return answer;
  };
  const commands = () => world.commands.filter((c) => c.ok).map((c) => c.command);
  const kicked = (name: string) => expect.poll(() => commands().some((c) => c.startsWith(`:kick ${name}`)), { timeout: 15_000 }).toBe(true);

  beforeAll(async () => {
    await stage.open();
    owner = await stage.prepare();
    [boss, mod, helper, a, b] = (await Promise.all([
      stage.player('Bossy', '4'), stage.player('Moddy', '2'), stage.player('Helpy', '3'), stage.player('Alpha', '101'), stage.player('Bravo', '102'),
    ])) as [TestPlayer, TestPlayer, TestPlayer, TestPlayer, TestPlayer];
    stage.backend.access.hear({
      roles: [[ADMIN, 'Admin'], [MOD, 'Mod'], [HELPER, 'Helper']].map(([id, name]) => ({ id: id!, name: name!, color: '' })),
      members: { 'dev-4': [ADMIN!], 'dev-2': [MOD!], 'dev-3': [HELPER!] },
    });
    await stage.backend.access.save({
      [HELPER!]: ['live', 'players', 'team'],
      [MOD!]: ['live', 'players', 'team', 'warn', 'kick', 'ban', 'punishMany', 'teamBan', 'bolo', 'undoPunishment', 'unban', 'removeWarning', 'decideLeave'],
      [ADMIN!]: ['live', 'players', 'team', 'log', 'infract', 'promote', 'manageShifts', 'decideLeave', 'rollback', 'settings', 'maps', 'saveZone', 'deleteFeedback'],
    });
    await settings({
      staffRanks: [HELPER, MOD, ADMIN],
      posts: Object.fromEntries(['call', 'kill', 'zone', 'punishment', 'shift', 'leave', 'infraction', 'promotion', 'feedback'].map((kind) => [kind, '55555'])),
      givenRoles: { inServer: '66666', onShift: '66667' },
      quotaMinutes: 60,
      quotas: { [MOD!]: 90 },
    });
    await Promise.all([a, b, helper, mod, boss].map(stage.inServer));
  });
  afterAll(() => stage.close());

  it('warns about a kill in a Safe Zone, shows it in the overlay, and then acts', async () => {
    await settings({ zoneWarnings: 1, zoneAction: 'kick' });
    const zone = { name: 'Spawn', on: true, areas: [[{ x: 100, z: 100 }, { x: 200, z: 100 }, { x: 200, z: 200 }, { x: 100, z: 200 }]] };
    await expect(mod.do('saveZone', { id: null, zone })).rejects.toMatchObject({ status: 403 });
    await boss.do('saveZone', { id: null, zone });
    expect((await a.get('/v1/map')).spots.zones).toMatchObject([{ name: 'Spawn' }]);
    world.move('101', 150, 150);
    await a.until(() => a.last('zone')?.zone?.name === 'Spawn');
    world.kill('101', '102');
    await a.until(() => a.last('zone')?.zone?.kill?.left === 0);
    expect(world.players.has('101')).toBe(true);
    // ER:LC names kills by the second, and two in the same one would be the same kill.
    const second = Math.floor(Date.now() / 1000);
    await a.until(() => world.isAlive('102') && Math.floor(Date.now() / 1000) > second);
    world.kill('101', '102');
    await kicked('Alpha');
    // The overlay already said it.
    expect((world.messages.get('Alpha') ?? []).filter((m) => m.includes('Safe Zone'))).toEqual([]);
    const { posts } = await desk();
    expect(posts.filter((p: any) => p.kind === 'zone').map((p: any) => p.text)).toEqual(['zoneKill', 'zoneAction']);
    expect(posts.filter((p: any) => p.kind === 'kill')).toHaveLength(2);
    world.join('101', 'Alpha');
    await stage.inServer(a);
    await a.until(() => a.last('zone')?.zone === null);
  });

  it('punishes several players at once, and says who could not be', async () => {
    const all = { kind: 'warn', playerIds: [a.id, b.id, owner.id], reason: 'Spawn killing', evidence: ['https://clips.test/1'], points: 1, hours: null };
    await expect(helper.do('punishMany', all)).rejects.toMatchObject({ status: 403 });
    await expect(mod.do('punishMany', { ...all, playerIds: ['1', '2', '3', '4', '5', '6'] })).rejects.toMatchObject({ status: 400 });
    const result = await mod.do('punishMany', all);
    expect(result.done).toHaveLength(2);
    expect(result.failed).toMatchObject([{ name: 'HardOwner' }]);
    const file = await see(mod, `file?playerId=${a.id}`);
    expect(file.warnings).toMatchObject([{ reason: 'Spawn killing', evidence: ['https://clips.test/1'] }]);
    await mod.do('removeWarning', { id: file.warnings[0].id, reason: 'Wrong one' });
    expect((await see(mod, `file?playerId=${a.id}`)).warnings).toMatchObject([{ removedWhy: 'Wrong one' }]);
  });

  it('keeps somebody off a team until it is taken back', async () => {
    await mod.do('teamBan', { playerId: b.id, team: 'Police', hours: 24, reason: 'Abuse', evidence: [] });
    await expect(mod.do('teamBan', { playerId: b.id, team: 'Police', hours: 24, reason: 'Abuse', evidence: [] })).rejects.toMatchObject({ message: 'They are already kept off that team.' });
    world.players.get('102')!.team = 'Police';
    await b.until(() => (world.messages.get('Bravo') ?? []).some((m) => m.includes('Police')));
    world.players.get('102')!.team = 'Civilian';
    const [ban] = (await see(mod, `file?playerId=${b.id}`)).punishments;
    await mod.do('undoPunishment', { id: ban.id, reason: 'Appeal' });
    await expect(mod.do('undoPunishment', { id: ban.id, reason: 'Appeal' })).rejects.toMatchObject({ message: 'That was already taken back.' });
    expect((await see(mod, `file?playerId=${b.id}`)).punishments[0].undone).toMatchObject({ by: 'Moddy', reason: 'Appeal' });
  });

  it('finds the account of a Bolo as soon as it joins', async () => {
    await mod.do('bolo', { username: 'Raider', hours: null, reason: 'Raided us', evidence: [] });
    expect((await see(mod, 'bolos')).bolos).toMatchObject([{ name: 'Raider', metAt: null }]);
    world.join('900', 'Raider');
    await kicked('Raider');
    await expect.poll(async () => (await see(mod, 'bolos')).bolos[0].metAt).not.toBeNull();
  });

  it('takes back what one account did with commands, once it was picked', async () => {
    world.type('2', ':ban Alpha');
    world.type('2', ':ban all');
    await expect.poll(async () => (await see(boss, 'raid?username=Moddy&minutes=10')).rows.length).toBe(1);
    const { rows } = await see(boss, 'raid?username=Moddy&minutes=10');
    expect(rows[0]).toMatchObject({ did: ':ban Alpha', undo: ':unban Alpha' });
    await boss.do('rollback', { username: 'Moddy', minutes: 10, ids: [rows[0].id] });
    await expect.poll(commands).toContain(':unban Alpha');
  });

  it('counts a Shift from the game, and gives its role', async () => {
    await expect(a.do('shift', { do: 'start' })).rejects.toMatchObject({ status: 403 });
    world.type('3', ';shift');
    await expect.poll(async () => (await see(helper, 'team')).me.shift).toMatchObject({ onBreak: false });
    const { roles, posts } = await desk();
    expect(roles['66667']).toEqual(['dev-3']);
    expect(roles['66666']).toEqual(expect.arrayContaining(['dev-101', 'dev-3']));
    expect(posts.map((p: any) => p.text)).toContain('shiftStart');
    await helper.do('shift', { do: 'break' });
    expect((await see(helper, 'team')).me.shift.onBreak).toBe(true);
    await expect(helper.do('endShift', { playerId: helper.id })).rejects.toMatchObject({ status: 403 });
    await boss.do('endShift', { playerId: helper.id });
    const { members, me } = await see(mod, 'team');
    expect(me.shift).toBeNull();
    const quota = (id: string) => members.find((m: any) => m.player.id === id).quotaMinutes;
    expect([quota(helper.id), quota(mod.id)]).toEqual([60, 90]);
  });

  it('excuses staff who are on Leave, once somebody else agreed', async () => {
    const [from, until] = [Date.now(), Date.now() + 3 * 86_400_000];
    await mod.do('askLeave', { from, until, reason: 'Exams' });
    await expect(mod.do('askLeave', { from, until, reason: 'Exams' })).rejects.toMatchObject({ status: 409 });
    const [leave] = (await see(boss, 'team')).leaves;
    await expect(mod.do('decideLeave', { id: leave.id, accepted: true })).rejects.toMatchObject({ code: 'own_leave' });
    await boss.do('decideLeave', { id: leave.id, accepted: true });
    const member = async () => (await see(boss, 'team')).members.find((m: any) => m.player.id === mod.id);
    expect(await member()).toMatchObject({ quota: 'leave', onLeaveUntil: until });
    await mod.do('endLeave', { id: leave.id });
    expect((await member()).onLeaveUntil).toBeNull();
  });

  it('moves Staff Ranks through RockHard Bot, never above your own', async () => {
    await desk();
    await expect(boss.do('promote', { playerId: helper.id, to: ADMIN, reason: 'Good' })).rejects.toMatchObject({ status: 403 });
    await boss.do('promote', { playerId: helper.id, to: MOD, reason: 'Good' });
    expect((await desk()).moves).toMatchObject([{ discordId: 'dev-3', give: MOD, take: [HELPER] }]);
    await expect(boss.do('infract', { playerId: owner.id, kind: 'strike', reason: 'No', evidence: [] })).rejects.toMatchObject({ status: 403 });
    await expect(mod.do('infract', { playerId: helper.id, kind: 'strike', reason: 'No', evidence: [] })).rejects.toMatchObject({ status: 403 });
    await boss.do('infract', { playerId: mod.id, kind: 'demotion', reason: 'Slept', evidence: [] });
    expect((await desk()).moves).toMatchObject([{ discordId: 'dev-2', give: HELPER, take: [MOD] }]);
    // Everybody sees their own Infractions, and only those who give them see the rest.
    expect((await see(mod, 'team')).infractions).toHaveLength(1);
    expect((await see(helper, 'team')).infractions).toEqual([]);
    await boss.do('voidInfraction', { id: (await see(boss, 'team')).infractions[0].id });
    expect((await see(boss, 'team')).members.find((m: any) => m.player.id === mod.id).infractions).toBe(0);
  });

  it('lets players rate staff once a day, and hides who did', async () => {
    await expect(a.post('/v1/feedback', { playerId: b.id, stars: 5, text: '' })).rejects.toMatchObject({ code: 'not_staff' });
    await a.post('/v1/feedback', { playerId: mod.id, stars: 4, text: 'Fast' });
    await expect(a.post('/v1/feedback', { playerId: mod.id, stars: 1, text: '' })).rejects.toMatchObject({ code: 'rated' });
    expect((await see(helper, 'team')).feedback).toMatchObject([{ stars: 4, text: 'Fast', from: null }]);
    expect((await see(boss, 'team')).feedback[0].from.name).toBe('Alpha');
  });

  it('starts a new Wave from zero', async () => {
    await expect(mod.do('endWave', {})).rejects.toMatchObject({ status: 403 });
    await boss.do('endWave', {});
    const { wave, members } = await see(boss, 'team');
    expect(Date.now() - wave.from).toBeLessThan(MINUTE);
    expect(members.every((m: any) => m.workedMs === 0)).toBe(true);
  });

  it('leaves Staff Ranks, given roles and channels to owners', async () => {
    await expect(boss.do('settings', { staffRanks: [ADMIN] })).rejects.toMatchObject({ status: 403 });
    await boss.do('settings', { quotaMinutes: 30 });
    expect((await see(boss, 'desk')).channels).toEqual([{ id: '55555', name: 'log' }]);
  });

  it('turns away Roblox accounts that are too new or not in the Group', async () => {
    await settings({ minAccountDays: 30, robloxGroup: '42' });
    const { auth } = stage.backend;
    const link = (id: string) => auth.link(a.id, { id, username: `User${id}`, displayName: '', avatar: null } as never);
    await expect(link('901')).rejects.toMatchObject({ code: 'young_account' });
    await settings({ robloxGroup: '43' });
    await expect(link('902')).rejects.toMatchObject({ code: 'not_in_group' });
    await settings({ minAccountDays: 0, robloxGroup: '' });
  });
});

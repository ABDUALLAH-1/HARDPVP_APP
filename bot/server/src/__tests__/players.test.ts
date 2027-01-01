/* eslint-disable @typescript-eslint/no-explicit-any -- a small in-memory Discord server */
import { readFileSync } from 'node:fs';
import { PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ cfg: null as any, records: new Map<string, any>() }));
vi.mock('../services/guildConfigCache.js', () => ({ getGuildConfig: async () => db.cfg, updateGuildConfig: vi.fn() }));
vi.mock('../db/models/Players.js', () => {
  const lean = (value: any) => ({ lean: async () => structuredClone(value) });
  return {
    PlayerRecordModel: {
      find: () => ({ ...lean([...db.records.values()]), select: () => lean([...db.records.values()]) }),
      findOne: (q: any) => lean(db.records.get(q.userId) ?? null),
      updateOne: async (q: any, u: any) =>
        void db.records.set(q.userId, {
          ...q,
          linkedRoleId: null,
          levelRoleId: null,
          bestLevel: null,
          ...db.records.get(q.userId),
          ...u.$set,
        }),
      deleteOne: async (q: any) => void db.records.delete(q.userId),
    },
  };
});

const { defaultSections } = await import('../db/models/GuildConfig.js');

/** The same file the backend's own test checks its answer against, so the two sides cannot drift apart. */
const roster = JSON.parse(
  readFileSync(new URL('../../../../apps/server/test/roster.json', import.meta.url), 'utf8')
) as { version: string; players: any[] };
const [ALPHA, BRAVO] = roster.players.map((p) => p.discordId) as [string, string];
const STRANGER = '200000000000000009';
const LINKED = '300000000000000001';
const PLATINUM = '300000000000000002';
const DIAMOND = '300000000000000003';
const GOLD = '300000000000000004';

let server: ReturnType<typeof fakeServer>;
let sync: () => Promise<void>;
let welcome: (member: any) => Promise<void>;
let answer: any;
let now = 1_800_000_000_000;
const asked: Array<{ url: string; key: string }> = [];

function fakeServer() {
  const roles = new Map<string, any>();
  const addRole = (id: string, position = 1, permissions = 0n) =>
    roles.set(id, { id, name: id, managed: false, position, permissions: new PermissionsBitField(permissions) });
  for (const id of [LINKED, PLATINUM, DIAMOND, GOLD]) addRole(id);
  const said: string[] = [];
  const members = new Map<string, any>();
  const guild: any = {
    id: '111111111111111111',
    memberCount: 0,
    roles: { cache: roles },
    channels: {
      fetch: async () => ({
        isTextBased: () => true,
        isDMBased: () => false,
        send: async (m: any) => void said.push(m.embeds[0].data.description),
      }),
    },
    members: {
      cache: members,
      fetch: async () => members,
      me: { roles: { highest: { position: 50 } }, permissions: new PermissionsBitField(P.ManageNicknames) },
    },
  };
  const join = (id: string, name: string) => {
    const held = new Set<string>();
    const refuse = { on: false };
    const member: any = {
      id,
      guild,
      displayName: name,
      manageable: true,
      user: { bot: false, username: name },
      refuse,
      roles: {
        cache: held,
        add: async (ids: string[]) => {
          if (refuse.on) throw new Error('Missing Permissions');
          ids.forEach((r) => held.add(r));
        },
        remove: async (ids: string[]) => ids.forEach((r) => held.delete(r)),
      },
      setNickname: async (nick: string) => void (member.displayName = nick),
    };
    members.set(id, member);
    guild.memberCount++;
    return member;
  };
  return { guild, roles, addRole, join, said, client: { guilds: { cache: new Map([[guild.id, guild]]) } } as any };
}

/** The game says something new, as it would after a Match or a new link. */
const game = (change: (players: any[]) => any[] | void) => {
  const players = structuredClone(roster.players);
  answer = { version: `v${Math.random()}`, players: change(players) ?? players };
};
const rolesOf = (member: any) => [...member.roles.cache].sort();

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv('GAME_URL', 'http://127.0.0.1:20049/');
  vi.stubEnv('GAME_KEY', 'secret');
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  asked.length = 0;
  answer = roster;
  vi.stubGlobal('fetch', async (url: string, init: any) => {
    asked.push({ url, key: init.headers.authorization });
    if (!answer) throw new Error('connect ECONNREFUSED');
    const same = url.endsWith(`since=${answer.version}`);
    return { ok: true, json: async () => ({ ...answer, players: same ? null : answer.players }) };
  });
  db.records.clear();
  db.cfg = structuredClone(defaultSections());
  db.cfg.core.language = 'en';
  db.cfg.players.linkedRoleId = LINKED;
  db.cfg.ranks = { roles: { platinum: PLATINUM, diamond: DIAMOND, gold: GOLD }, channelId: '400000000000000001' };
  server = fakeServer();
  const module = await import('../services/playerSync.js');
  sync = () => module.syncPlayers(server.client);
  welcome = (member) => module.welcomePlayer(member, db.cfg);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Players and Ranks', () => {
  it('gives Players their roles and Roblox name, and leaves everyone else alone', async () => {
    const alpha = server.join(ALPHA, 'some name');
    const bravo = server.join(BRAVO, 'Bravo');
    const stranger = server.join(STRANGER, 'stranger');
    stranger.roles.cache.add(LINKED);
    await sync();
    expect(asked[0]).toEqual({ url: 'http://127.0.0.1:20049/bot/players?since=', key: 'Bearer secret' });
    expect(rolesOf(alpha)).toEqual([LINKED, PLATINUM]);
    expect(alpha.displayName).toBe('[HARD] Alpha #7');
    // No role is set for HARDINET here.
    expect(rolesOf(bravo)).toEqual([LINKED]);
    expect(rolesOf(stranger)).toEqual([LINKED]);
    expect(stranger.displayName).toBe('stranger');
    expect(server.said).toEqual([]);
  });

  it('announces a new Level once, and never going down or coming back', async () => {
    const alpha = server.join(ALPHA, 'Alpha');
    await sync();
    const level = async (to: string | null) => {
      game((players) => void (players[0].level = to));
      await sync();
    };
    await level('diamond');
    expect(rolesOf(alpha)).toEqual([LINKED, DIAMOND]);
    expect(server.said).toEqual([`<@${ALPHA}> reached **Diamond**!`]);
    await level('gold');
    expect(rolesOf(alpha)).toEqual([LINKED, GOLD]);
    await level('diamond');
    expect(rolesOf(alpha)).toEqual([LINKED, DIAMOND]);
    expect(server.said).toHaveLength(1);
  });

  it('takes back what it gave when the link is gone, and nothing else', async () => {
    const alpha = server.join(ALPHA, 'Alpha');
    alpha.roles.cache.add('vip');
    await sync();
    game((players) => players.slice(1));
    await sync();
    expect(rolesOf(alpha)).toEqual(['vip']);
    expect(db.records.has(ALPHA)).toBe(false);
  });

  it('changes nothing while the app is down, and catches up when it is back', async () => {
    const alpha = server.join(ALPHA, 'Alpha');
    await sync();
    answer = null;
    await sync();
    expect(rolesOf(alpha)).toEqual([LINKED, PLATINUM]);
    game((players) => void (players[0].level = 'diamond'));
    await sync();
    expect(rolesOf(alpha)).toEqual([LINKED, DIAMOND]);
    expect(server.said).toHaveLength(1);
  });

  it('never gives a role that is powerful or above the bot', async () => {
    const alpha = server.join(ALPHA, 'Alpha');
    server.addRole(LINKED, 1, P.Administrator);
    server.addRole(PLATINUM, 60);
    await sync();
    expect(rolesOf(alpha)).toEqual([]);
  });

  it('gives new members everything at once', async () => {
    await sync();
    const bravo = server.join(BRAVO, 'y');
    await welcome(bravo);
    expect(rolesOf(bravo)).toEqual([LINKED]);
    expect(bravo.displayName).toBe('Bravo #8');
  });

  it('leaves a plugin that is off the way it is', async () => {
    const alpha = server.join(ALPHA, 'x');
    db.cfg.enabledPlugins.players = false;
    await sync();
    expect(rolesOf(alpha)).toEqual([PLATINUM]);
    expect(alpha.displayName).toBe('x');
    db.cfg.enabledPlugins = { ...db.cfg.enabledPlugins, players: true, ranks: false };
    game((players) => void (players[0].level = 'diamond'));
    await sync();
    expect(rolesOf(alpha)).toEqual([LINKED, PLATINUM]);
    expect(server.said).toEqual([]);
  });

  it('puts back what staff removed by hand, and stops asking when Discord refuses', async () => {
    const alpha = server.join(ALPHA, 'Alpha');
    await sync();
    alpha.roles.cache.clear();
    await sync();
    expect(rolesOf(alpha)).toEqual([]);
    now += 11 * 60_000;
    await sync();
    expect(rolesOf(alpha)).toEqual([LINKED, PLATINUM]);

    alpha.refuse.on = true;
    const add = vi.spyOn(alpha.roles, 'add');
    for (const level of ['diamond', 'gold', 'platinum']) {
      game((players) => void (players[0].level = level));
      await sync();
    }
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('changes a few members at a time, until everyone is done', async () => {
    const ids = Array.from({ length: 45 }, (_, i) => String(210000000000000000n + BigInt(i)));
    const members = ids.map((id) => server.join(id, 'x'));
    game(([first]) => ids.map((discordId) => ({ ...first, discordId })));
    const done = () => members.filter((m) => m.roles.cache.size > 0).length;
    await sync();
    expect(done()).toBe(20);
    await sync();
    await sync();
    expect(done()).toBe(45);
  });
});

describe('the member role', () => {
  const MEMBER = '300000000000000005';
  beforeEach(() => {
    server.addRole(MEMBER);
    db.cfg.players.memberRoleId = MEMBER;
  });
  const joined = (id: string, ago: number) => {
    const member = server.join(id, 'x');
    member.joinedTimestamp = now - ago;
    const add = member.roles.add;
    member.roles.add = async (ids: string | string[]) => add([ids].flat());
    return member;
  };

  it('goes to who just joined, and to everyone else only when owners say so', async () => {
    const fresh = joined(STRANGER, 60_000);
    const old = joined('200000000000000010', 48 * 60 * 60_000);
    await sync();
    expect(rolesOf(fresh)).toEqual([MEMBER]);
    expect(rolesOf(old)).toEqual([]);
    db.cfg.players.memberRoleExisting = true;
    await sync();
    expect(rolesOf(old)).toEqual([MEMBER]);
  });

  it('waits until the rules are accepted, unless owners turn that off', async () => {
    const waiting = joined(STRANGER, 0);
    waiting.pending = true;
    await sync();
    expect(rolesOf(waiting)).toEqual([]);
    db.cfg.players.memberRoleAfterRules = false;
    await sync();
    expect(rolesOf(waiting)).toEqual([MEMBER]);
  });
});

describe('the name of a Player', () => {
  it('follows the pattern and shortens only the Roblox name', async () => {
    const { playerName } = await import('../services/playerSync.js');
    const player = { ...roster.players[0], robloxName: 'ABCDEFGHIJKLMNOPQRST', number: 12345, tag: 'ABCDE' };
    expect(playerName(db.cfg, player)).toBe('[ABCDE] ABCDEFGHIJKLMNOPQ #12345');
    db.cfg.players.nameFormatNoTag = '{name}';
    expect(playerName(db.cfg, { ...player, tag: null })).toBe('ABCDEFGHIJKLMNOPQRST');
  });
});

describe('/profile', () => {
  const run = async (args: string[] = []) => {
    const { executePlayerCommand } = await import('../bot/commands/players.js');
    const replies: any[] = [];
    const member = server.guild.members.cache.get(ALPHA) ?? server.join(ALPHA, 'Alpha');
    for (const m of server.guild.members.cache.values()) m.displayAvatarURL = () => 'https://cdn.discordapp.com/a.png';
    const ctx: any = { commandName: 'profile', guild: server.guild, member, config: db.cfg, args };
    ctx.reply = async (r: any) => void replies.push(r);
    expect(await executePlayerCommand(ctx)).toBe(true);
    return replies[0];
  };

  it('shows both Ranks, or how to link', async () => {
    expect((await run()).content).toMatch(/cannot be reached/);
    await sync();
    const { data } = (await run()).embed;
    expect(data.title).toBe('Alpha · #7');
    expect(data.description).toBe('**1v1:** Placement Matches left: 4\n**2v2 · 3v3:** Platinum II');
    game((players) => players.slice(1));
    await sync();
    expect((await run()).content).toMatch(/not linked your accounts/);
  });
});

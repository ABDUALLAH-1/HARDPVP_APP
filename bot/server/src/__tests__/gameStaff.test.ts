import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import { DASHBOARD_PAGE_KEYS } from '@rockhard/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const GUILD_ID = '111111111111111111';
const KEY = 'key-of-the-bot';

const state = vi.hoisted(() => ({ user: 200000000000000000n, member: true, isAdmin: false, locked: false }));

vi.mock('../db/models/System.js', async (orig) => ({
  ...(await orig<object>()),
  UserSessionModel: {
    findById: () => ({
      lean: async () => ({
        _id: 'sess',
        userId: String(state.user),
        username: 'tester',
        accessToken: 't',
        expiresAt: new Date(Date.now() + 3_600_000),
      }),
    }),
  },
}));
vi.mock('../services/guildConfigCache.js', () => ({
  getGuildConfig: vi.fn(async () => ({
    _id: GUILD_ID,
    dashboardPermissions: { lockToOwnerOnly: state.locked, managerRoles: [], entries: [] },
    enabledPlugins: {},
    core: {},
  })),
  updateGuildConfig: vi.fn(),
  invalidateGuildConfig: vi.fn(),
}));

const { registerGameRoutes } = await import('../api/routes/game.js');
const { registerGuildRoutes } = await import('../api/routes/guilds.js');

/** What the bot asked the backend, and how the backend answers. */
let asked: Array<Record<string, unknown>> = [];
let role = 'player';
let answer: () => Response;

async function call(method: 'GET' | 'POST', path: string, payload?: object, headers: Record<string, string> = {}) {
  const guild = {
    id: GUILD_ID,
    ownerId: '999999999999999999',
    members: {
      fetch: async () => {
        if (!state.member) throw new Error('Unknown Member');
        return {
          permissions: { has: () => state.isAdmin },
          roles: { cache: new Map(), highest: { position: 1 } },
        };
      },
      me: null,
    },
    channels: { cache: new Map([['5', { id: '5', name: 'staff-only', type: 0, isTextBased: () => true }]]) },
    roles: { cache: new Map() },
    emojis: { cache: new Map() },
    stickers: { cache: new Map() },
    iconURL: () => null,
  };
  const app = Fastify();
  await app.register(cookie);
  const client = { guilds: { cache: new Map([[GUILD_ID, guild]]) } } as never;
  await registerGameRoutes(app, client);
  await registerGuildRoutes(app, client);
  const res = await app.inject({
    method,
    url: `/api/v1/guilds/${GUILD_ID}/${path}`,
    cookies: { rh_session: 'sess' },
    headers,
    ...(payload ? { payload } : {}),
  });
  return { status: res.statusCode, body: res.json() };
}

const viewable = async () => {
  const { status, body } = await call('GET', 'summary');
  if (status !== 200) return status;
  return DASHBOARD_PAGE_KEYS.filter((page) => body.permissionsByPage[page].view);
};

beforeEach(() => {
  state.user += 1n; // a new person each time, because the role of the last one is remembered
  Object.assign(state, { member: true, isAdmin: false, locked: false });
  asked = [];
  role = 'player';
  answer = () => Response.json({ result: { fine: true } });
  vi.stubEnv('GAME_URL', 'http://game.test');
  vi.stubEnv('GAME_KEY', KEY);
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe('http://game.test/bot/staff');
    expect(new Headers(init.headers).get('authorization')).toBe(`Bearer ${KEY}`);
    const question = JSON.parse(String(init.body));
    asked.push(question);
    return question.ask === 'role' ? Response.json({ role, robloxId: '77' }) : answer();
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('the dashboard for staff of the ER:LC server', () => {
  it('opens for a staff role, with the pages of that role', async () => {
    expect(await viewable()).toBe(403);
    for (const [next, pages] of [
      ['helper', ['overview']],
      ['moderator', ['overview']],
      ['admin', DASHBOARD_PAGE_KEYS.filter((page) => page !== 'settings' && page !== 'security')],
      ['owner', [...DASHBOARD_PAGE_KEYS]],
    ] as const) {
      state.user += 1n;
      role = next;
      expect(await viewable(), next).toEqual(pages);
    }
  });

  it('says the role, and keeps the channels from those who only have game pages', async () => {
    role = 'moderator';
    const { body } = await call('GET', 'summary');
    expect(body.game).toEqual({ role: 'moderator', robloxId: '77' });
    expect(body.channels).toEqual([]);

    state.user += 1n;
    role = 'admin';
    expect((await call('GET', 'summary')).body.channels).toHaveLength(1);
  });

  it('stays closed for someone who left the Discord server, and for everyone while the game is silent', async () => {
    role = 'owner';
    state.member = false;
    expect(await viewable()).toBe(403);
    expect(asked).toEqual([]);

    state.member = true;
    state.user += 1n;
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('no route')));
    expect(await viewable()).toBe(403);
  });

  it('a lock to the owner closes the Plugin pages, not the game', async () => {
    state.locked = true;
    role = 'owner';
    expect(await viewable()).toEqual(['overview']);
  });

  it('passes on who asks, what and in which language, and the answer', async () => {
    role = 'moderator';
    const seen = await call('GET', 'game/see/reports?open=false', undefined, { 'x-language': 'ar' });
    expect(seen).toEqual({ status: 200, body: { fine: true } });
    const discordId = String(state.user);
    expect(asked.at(-1)).toEqual({
      discordId,
      ask: 'see',
      name: 'reports',
      input: { open: 'false' },
      language: 'ar',
    });

    await call('POST', 'game/do/warn', { playerId: 'p', reason: 'Spam', discordId: '1' });
    expect(asked.at(-1)).toEqual({
      discordId,
      ask: 'do',
      name: 'warn',
      input: { playerId: 'p', reason: 'Spam', discordId: '1' },
      language: 'en',
    });
  });

  it('passes on a refusal, but never as a signed-out session', async () => {
    role = 'helper';
    answer = () => Response.json({ code: 'no_access', message: 'Only for moderators.' }, { status: 403 });
    expect(await call('POST', 'game/do/warn', {})).toEqual({
      status: 403,
      body: { error: 'no_access', message: 'Only for moderators.' },
    });
    answer = () => Response.json({ code: 'no_access', message: 'Only for RockHard Bot.' }, { status: 401 });
    expect((await call('GET', 'game/see/overview')).status).toBe(502);
  });

  it('asks nothing for people without a role', async () => {
    expect((await call('POST', 'game/do/kick', {})).status).toBe(403);
    expect(asked.map((question) => question.ask)).toEqual(['role']);
  });
});

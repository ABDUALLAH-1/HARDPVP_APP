/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for Discord and database objects */
import cookie from '@fastify/cookie';
import Fastify from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const GUILD = '111111111111111111';
const USER = '222222222222222222';
const TRAP = '333333333333333333';

const state = vi.hoisted(() => ({
  cfg: {} as any,
  posted: [] as any[],
  canPost: true,
  canBan: true,
  access: ['owner'],
}));
vi.mock('../services/game.js', async (orig) => ({
  ...(await orig<object>()),
  gameStanding: async () => ({ access: state.access, robloxId: null }),
}));
vi.mock('../db/models/System.js', async (orig) => ({
  ...(await orig<object>()),
  UserSessionModel: {
    findById: () => ({
      lean: async () => ({
        _id: 's',
        userId: USER,
        username: 'tester',
        accessToken: 't',
        expiresAt: new Date(Date.now() + 3_600_000),
      }),
    }),
  },
}));
vi.mock('../services/usageLogService.js', () => ({ recordUsageLog: async () => undefined, getUsageLogs: vi.fn() }));
vi.mock('../services/guildConfigCache.js', () => ({
  getGuildConfig: async () => state.cfg,
  updateGuildConfig: async (_id: string, u: any) => ({ ...state.cfg, ...u.$set }),
}));

const { withDefaultSections } = await import('../db/models/GuildConfig.js');
const { registerSecurityRoutes } = await import('../api/routes/security.js');
const { registerPluginRoutes } = await import('../api/routes/plugins.js');

async function app(isAdmin = true) {
  const channel = {
    isTextBased: () => true,
    isDMBased: () => false,
    send: async (m: any) => {
      if (!state.canPost) throw new Error('Missing Access');
      state.posted.push(m);
    },
  };
  const guild = {
    id: GUILD,
    ownerId: '999999999999999999',
    members: {
      fetch: async () => ({
        id: USER,
        user: { username: 'sam' },
        permissions: { has: () => isAdmin },
        roles: { cache: new Map(), highest: { position: 9 } },
      }),
      me: { permissions: { has: () => state.canBan }, roles: { cache: new Map(), highest: { position: 50 } } },
    },
    channels: { cache: new Map([[TRAP, channel]]), fetch: async () => channel },
    roles: { cache: new Map() },
  };
  const server = Fastify();
  await server.register(cookie);
  const client = { guilds: { cache: new Map([[GUILD, guild]]) } } as never;
  await registerSecurityRoutes(server, client);
  await registerPluginRoutes(server, client);
  return async (method: any, path: string, payload?: object) => {
    const res = await server.inject({
      method,
      url: `/api/v1/guilds/${GUILD}${path}`,
      cookies: { rh_session: 's' },
      ...(payload ? { payload } : {}),
    });
    return { status: res.statusCode, body: res.json() as any };
  };
}

beforeEach(() => {
  state.access = ['owner'];
  Object.assign(state, {
    posted: [],
    canPost: true,
    canBan: true,
    cfg: withDefaultSections({ _id: GUILD } as never),
  });
});

describe('the Security page', () => {
  it('says whether RockHard Bot may ban, which the Honeypot Channel needs', async () => {
    const call = await app();
    expect((await call('GET', '/security')).body).toEqual({ canBan: true });
    state.canBan = false;
    expect((await call('GET', '/security')).body).toEqual({ canBan: false });
  });

  it('is closed to members without access', async () => {
    state.access = [];
    const call = await app(false);
    expect((await call('GET', '/security')).status).toBe(403);
    expect((await call('POST', '/security/honeypot-notice')).status).toBe(403);
    expect((await call('PATCH', '/config/security', { alertRoles: [] })).status).toBe(403);
  });

  it('posts the warning in the trap, and explains what is missing', async () => {
    const call = await app();
    expect((await call('POST', '/security/honeypot-notice')).body.error).toBe('INVALID_CHANNEL');
    state.cfg.security.honeypot.channelId = TRAP;
    expect((await call('POST', '/security/honeypot-notice')).status).toBe(200);
    expect(state.posted).toHaveLength(1);
    state.canPost = false;
    expect((await call('POST', '/security/honeypot-notice')).body.error).toBe('CANNOT_POST');
  });

  it('saves its settings, and refuses ones that do not exist', async () => {
    const call = await app();
    const honeypot = { enabled: true, channelId: TRAP };
    expect((await call('PATCH', '/config/security', { honeypot, logChannelId: null })).status).toBe(200);
    expect((await call('PATCH', '/config/security', { honeypot: { ...honeypot, extra: 1 } })).status).toBe(400);
    expect((await call('PATCH', '/config/security', { raid: { enabled: true } })).status).toBe(400);
  });
});

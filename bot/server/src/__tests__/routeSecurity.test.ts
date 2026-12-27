import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const GUILD_ID = '111111111111111111';
const USER_ID = '222222222222222222';
const OWNER_ID = '999999999999999999';
const ROLE_ID = '333333333333333333';

const state = vi.hoisted(() => ({
  entries: [] as unknown[],
  isAdmin: false,
  access: [] as string[],
  updates: [] as unknown[],
}));

vi.mock('../db/models/System.js', async (orig) => ({
  ...(await orig<object>()),
  UserSessionModel: {
    findById: () => ({
      lean: async () => ({
        _id: 'sess',
        userId: USER_ID,
        username: 'tester',
        accessToken: 't',
        scopes: ['identify'],
        expiresAt: new Date(Date.now() + 3_600_000),
      }),
    }),
  },
}));

vi.mock('../services/usageLogService.js', () => ({
  recordUsageLog: vi.fn(async () => undefined),
  getUsageLogs: vi.fn(),
}));

vi.mock('../services/guildConfigCache.js', () => ({
  getGuildConfig: vi.fn(async () => ({
    _id: GUILD_ID,
    dashboardPermissions: { lockToOwnerOnly: false, managerRoles: [], entries: state.entries },
    players: { syncNames: true },
    enabledPlugins: {},
    core: {},
    commands: {},
  })),
  updateGuildConfig: vi.fn(async (_id: string, update: unknown) => {
    state.updates.push(update);
    return { players: { syncNames: false }, dashboardPermissions: {} };
  }),
  invalidateGuildConfig: vi.fn(),
}));

vi.mock('../services/game.js', async (orig) => ({
  ...(await orig<object>()),
  gameStanding: async () => ({ access: state.access, robloxId: null }),
}));

const { registerPluginRoutes } = await import('../api/routes/plugins.js');
const { registerSettingsRoutes } = await import('../api/routes/settings.js');

function fakeClient() {
  const member = {
    id: USER_ID,
    permissions: { has: () => state.isAdmin },
    roles: { cache: new Map(), highest: { position: 1 } },
  };
  const guild = {
    id: GUILD_ID,
    ownerId: OWNER_ID,
    members: { fetch: async () => member, me: { roles: { highest: { position: 50 } } } },
    channels: { cache: new Map() },
    roles: { cache: new Map([[ROLE_ID, { id: ROLE_ID, position: 0, permissions: { has: () => false } }]]) },
  };
  return { guilds: { cache: new Map([[GUILD_ID, guild]]) } } as never;
}

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  const client = fakeClient();
  await registerPluginRoutes(app, client);
  await registerSettingsRoutes(app, client);
  return app;
}

function grant(pages: Record<string, Record<string, boolean>>) {
  state.entries = [{ id: 'e1', targetType: 'user', targetId: USER_ID, pages }];
}

const cookies = { rh_session: 'sess' };

describe('dashboard route security', () => {
  beforeEach(() => {
    state.entries = [];
    state.isAdmin = false;
    state.access = [];
    state.updates = [];
  });

  it('plugin config uses the plugin page permission, not "overview"', async () => {
    const app = await buildApp();
    grant({ overview: { view: true, edit: true } });
    const read = await app.inject({ method: 'GET', url: `/api/v1/guilds/${GUILD_ID}/config/players`, cookies });
    expect(read.statusCode).toBe(403);
    const write = await app.inject({
      method: 'PATCH',
      url: `/api/v1/guilds/${GUILD_ID}/config/players`,
      cookies,
      payload: { syncNames: false },
    });
    expect(write.statusCode).toBe(403);
    expect(state.updates).toHaveLength(0);

    grant({ players: { view: true, edit: true } });
    const ok = await app.inject({
      method: 'PATCH',
      url: `/api/v1/guilds/${GUILD_ID}/config/players`,
      cookies,
      payload: { syncNames: false },
    });
    expect(ok.statusCode).toBe(200);
  });

  it('rejects unknown or wrongly typed config fields', async () => {
    const app = await buildApp();
    grant({ players: { edit: true } });
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/guilds/${GUILD_ID}/config/players`,
      cookies,
      payload: { syncNames: 'yes' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('only owners can change dashboard permissions', async () => {
    const app = await buildApp();
    grant({ settings: { view: true, edit: true } });
    const save = async () =>
      (
        await app.inject({
          method: 'PUT',
          url: `/api/v1/guilds/${GUILD_ID}/settings/permissions`,
          cookies,
          payload: { managerRoles: [], entries: [] },
        })
      ).statusCode;
    state.isAdmin = true;
    expect(await save()).toBe(403);
    state.access = ['owner'];
    expect(await save()).toBe(200);
  });

  it('requests without a session are rejected', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: `/api/v1/guilds/${GUILD_ID}/messages` });
    expect(res.statusCode).toBe(401);
  });
});

describe('saving plugin settings through the API', () => {
  it('a role can be picked for the first time and cleared again', async () => {
    const app = await buildApp();
    grant({ players: { view: true, edit: true } });
    state.updates = [];
    const save = (payload: Record<string, unknown>) =>
      app.inject({ method: 'PATCH', url: `/api/v1/guilds/${GUILD_ID}/config/players`, cookies, payload });

    expect((await save({ linkedRoleId: ROLE_ID })).statusCode).toBe(200);
    expect(state.updates.at(-1)).toMatchObject({ $set: { players: { linkedRoleId: ROLE_ID } } });

    expect((await save({ linkedRoleId: null })).statusCode).toBe(200);
    const cleared = (state.updates.at(-1) as { $set: { players: object } }).$set.players;
    expect(cleared).not.toHaveProperty('linkedRoleId');
  });
});

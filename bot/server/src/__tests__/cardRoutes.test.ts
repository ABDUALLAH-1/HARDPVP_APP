/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for Discord and database objects */
import cookie from '@fastify/cookie';
import { PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const GUILD = '111111111111111111';
const USER = '222222222222222222';

const state = vi.hoisted(() => ({
  cfg: {} as any,
  updates: [] as any[],
  drawn: [] as any[],
  card: null as Buffer | null,
  clean: null as any,
  count: 0,
  deleted: null as any,
  created: [] as any[],
}));
vi.mock('../db/models/System.js', async (orig) => ({
  ...(await orig<object>()),
  UserSessionModel: {
    findById: () => ({
      lean: async () => ({
        _id: 's',
        userId: '222222222222222222',
        username: 'tester',
        accessToken: 't',
        expiresAt: new Date(Date.now() + 3_600_000),
      }),
    }),
  },
}));
vi.mock('../db/models/Cards.js', () => ({
  CardBackgroundModel: {
    deleteMany: async (f: any) => void (state.deleted = f),
    countDocuments: async () => state.count,
    create: async (d: any) => (state.created.push(d), { _id: 'b'.repeat(24) }),
  },
}));
vi.mock('../services/usageLogService.js', () => ({ recordUsageLog: async () => undefined, getUsageLogs: vi.fn() }));
vi.mock('../services/guildConfigCache.js', () => ({
  getGuildConfig: async () => state.cfg,
  updateGuildConfig: async (_id: string, u: any) => {
    state.updates.push(u.$set);
    return { ...state.cfg, ...u.$set };
  },
}));
vi.mock('../services/quarantineService.js', () => ({ isQuarantined: async () => false }));
vi.mock('../services/imageCard.js', () => ({
  renderWelcomeCard: async (i: any) => (state.drawn.push(i), state.card),
  cleanBackground: async () => state.clean,
}));

const { registerCardRoutes } = await import('../api/routes/cards.js');
const { registerPluginRoutes } = await import('../api/routes/plugins.js');
const { defaultSections } = await import('../db/models/GuildConfig.js');

let app: ReturnType<typeof Fastify>;
let memberBits = 0n;

beforeEach(async () => {
  Object.assign(state, { updates: [], drawn: [], card: Buffer.from('png'), clean: Buffer.from('jpg'), count: 0 });
  Object.assign(state, { deleted: null, created: [] });
  memberBits = P.Administrator;
  state.cfg = structuredClone(defaultSections());
  const member = {
    id: USER,
    displayName: 'Tester 🎮',
    displayAvatarURL: () => 'https://cdn.discordapp.com/a.png',
    user: { username: 'tester' },
    permissions: { has: (bit: bigint) => new PermissionsBitField(memberBits).has(bit) },
    roles: { cache: new Map(), highest: { position: 1 } },
  };
  const guild: any = {
    id: GUILD,
    ownerId: '9',
    name: 'Night Town',
    memberCount: 42,
    iconURL: () => null,
    roles: {
      cache: new Map([
        [
          '333333333333333333',
          {
            id: '333333333333333333',
            name: 'Boss',
            position: 9,
            permissions: new PermissionsBitField(P.Administrator),
          },
        ],
      ]),
    },
    channels: { cache: new Map() },
    members: { cache: new Map([[USER, member]]), fetch: async () => member },
  };
  app = Fastify();
  await app.register(cookie);
  const client: any = { guilds: { cache: new Map([[GUILD, guild]]) }, user: { id: '8' } };
  await registerCardRoutes(app, client);
  await registerPluginRoutes(app, client);
});
afterEach(() => app.close());

const call = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: any) =>
  app.inject({ method, url: `/api/v1/guilds/${GUILD}${url}`, cookies: { nb_session: 's' }, payload });
const style = { backgroundColor: '#112233', accentColor: '#3b82f6', textColor: '#ffffff' };
const card = { enabled: true, title: 'Hi {user}', subtitle: '#{server.members}', style };

describe('card previews', () => {
  it('show the person who edits, with the real text', async () => {
    const res = await call('POST', '/cards/welcome/preview', card);
    expect(res.json().image).toBe(`data:image/png;base64,${Buffer.from('png').toString('base64')}`);
    expect(state.drawn[0]).toMatchObject({ name: 'Tester', style, title: 'Hi Tester', subtitle: '#42' });
  });

  it('refuse strangers and nonsense, and say when cards cannot be drawn', async () => {
    expect(
      (await call('POST', '/cards/welcome/preview', { ...card, style: { ...style, textColor: 'red' } })).statusCode
    ).toBe(400);
    expect((await call('POST', '/cards/welcome/preview', { ...card, url: 'http://x' })).statusCode).toBe(400);
    state.card = null;
    expect((await call('POST', '/cards/welcome/preview', card)).json().error).toBe('CARDS_UNAVAILABLE');
    memberBits = 0n;
    expect((await call('POST', '/cards/welcome/preview', card)).statusCode).toBe(403);
    expect((await call('POST', '/cards/welcome/backgrounds', { image: 'aGk=' })).statusCode).toBe(403);
  });
});

describe('backgrounds', () => {
  it('are stored cleaned, and ones no card uses are removed', async () => {
    state.cfg.welcome.messages = ['a', 'c']
      .map((id) => ({ card: { style: { backgroundId: id.repeat(24) } } }))
      .concat({} as never);
    expect((await call('POST', '/cards/welcome/backgrounds', { image: 'aGk=' })).json()).toEqual({
      id: 'b'.repeat(24),
    });
    expect(state.created[0]).toEqual({ guildId: GUILD, data: Buffer.from('jpg') });
    expect(state.deleted._id.$nin).toEqual(['a'.repeat(24), 'c'.repeat(24)]);
    expect(state.deleted.guildId).toBe(GUILD);
  });

  it('are refused when wrong, too big, or too many', async () => {
    state.count = 10;
    expect((await call('POST', '/cards/welcome/backgrounds', { image: 'aGk=' })).json().error).toBe(
      'TOO_MANY_PICTURES'
    );
    state.count = 0;
    const big = Buffer.alloc(700 * 1024).toString('base64');
    for (const image of [undefined, 5, big]) {
      expect((await call('POST', '/cards/welcome/backgrounds', { image })).json().error).toBe('INVALID_PICTURE');
    }
    state.clean = 'not_a_card_picture';
    expect((await call('POST', '/cards/welcome/backgrounds', { image: 'aGk=' })).json().error).toBe('INVALID_PICTURE');
    expect(state.created).toEqual([]);
  });
});

describe('saving Welcome settings', () => {
  it('checks the card of a Welcome message', async () => {
    const message = { id: 'w', type: 'join', message: { mode: 'text' } };
    expect((await call('PATCH', '/config/welcome', { messages: [{ ...message, card }, message] })).statusCode).toBe(
      200
    );
    const wrong = { ...card, style: { ...style, backgroundId: '../x' } };
    expect((await call('PATCH', '/config/welcome', { messages: [{ ...message, card: wrong }] })).statusCode).toBe(400);
  });
});

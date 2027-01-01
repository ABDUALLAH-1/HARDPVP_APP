/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for Discord and the database */
import { PermissionFlagsBits, PermissionsBitField } from 'discord.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  cfg: null as any,
  game: null as any,
  state: null as any,
  subs: new Map<string, any>(),
  suggestion: null as any,
}));
const lean = (value: any) => ({ lean: async () => structuredClone(value) });
vi.mock('../services/guildConfigCache.js', () => ({ getGuildConfig: async () => db.cfg, updateGuildConfig: vi.fn() }));
vi.mock('../services/game.js', () => ({ gameStatus: async () => db.game }));
vi.mock('../db/models/Community.js', () => ({
  StatusStateModel: {
    findOne: () => lean(db.state),
    updateOne: async (_q: any, u: any) => {
      db.state ??= { guildId: 'g', channelId: null, messageId: null, sessionOn: false, vote: null };
      if (u.$set) Object.assign(db.state, u.$set);
      if (u.$addToSet) db.state.vote.voters.push(u.$addToSet['vote.voters']);
      if (u.$pull) db.state.vote.voters = db.state.vote.voters.filter((id: string) => id !== u.$pull['vote.voters']);
      return { modifiedCount: 1 };
    },
  },
  SubscriptionModel: {
    find: (q: any) => lean([...db.subs.values()].filter((s) => s.kinds.includes(q.kinds))),
    updateOne: async (q: any, u: any) => {
      for (const [key, value] of Object.entries(u.$set)) {
        const [field, kind] = key.split('.') as [string, string];
        db.subs.get(q.userId)[field][kind] = value;
      }
    },
    deleteOne: async (q: any) => void db.subs.delete(q.userId),
  },
  SuggestionModel: { findOne: () => lean(db.suggestion) },
  PanelModel: {},
}));

const { defaultSections } = await import('../db/models/GuildConfig.js');
const { statusMessage, updateStatus, runSession, forgetStatus } = await import('../services/serverStatus.js');
const { suggestionCard, cannotSuggest } = await import('../services/suggestions.js');

const game = (change: object = {}) => ({
  state: 'online',
  name: 'HARDPVP',
  code: 'HARD',
  players: 3,
  maxPlayers: 40,
  waiting: 0,
  joinUrl: 'https://policeroleplay.community/join/HARD',
  liveMatches: 1,
  searching: [] as object[],
  queueOpen: true,
  serverOpen: true,
  events: [],
  ...change,
});

const said: string[] = [];
const dms: string[] = [];
let closed = false;
const channel = {
  isSendable: () => true,
  send: async (m: any) => {
    said.push(m.content ?? 'status');
    return { id: 'm1' };
  },
  messages: { fetch: async () => ({ edit: async () => undefined }) },
};
const person = (id: string, roles: string[] = [], permissions = 0n): any => ({
  id,
  guild,
  roles: { cache: new Set(roles) },
  permissions: new PermissionsBitField(permissions),
  send: async (text: string) => {
    if (closed) throw new Error('Cannot send messages to this user');
    dms.push(`${id}: ${text}`);
    return {};
  },
});
const guild: any = {
  id: 'g',
  name: 'HARDPVP',
  ownerId: 'owner',
  channels: { cache: new Map([['c', channel]]) },
  members: { fetch: async (id: string) => person(id) },
};
const client: any = { guilds: { cache: new Map([['g', guild]]) } };
const text = () => statusMessage(db.cfg, db.game, db.state ?? { sessionOn: false, vote: null }).embeds[0]!.data;

beforeEach(() => {
  forgetStatus();
  said.length = 0;
  dms.length = 0;
  closed = false;
  db.cfg = structuredClone(defaultSections());
  db.cfg.core.language = 'en';
  db.cfg.status.channelId = 'c';
  db.game = game();
  db.state = null;
  db.subs.clear();
});

describe('the status message', () => {
  it('shows what owners left on, in their words or the bot’s', () => {
    expect(text().title).toBe('Sessions');
    expect(text().description).toContain('**Players:** 3/40');
    expect(text().description).toContain('**Code:** `HARD`');
    Object.assign(db.cfg.status, { title: 'Ours', showServer: false });
    expect(text().title).toBe('Ours');
    expect(text().description).not.toContain('HARD`');
  });

  it('says so when the game server cannot be reached', () => {
    db.game = null;
    expect(text().description).toContain('cannot be reached');
  });
});

describe('notifications', () => {
  beforeEach(() => db.subs.set('u', { userId: 'u', kinds: ['queue1v1', 'players'], sentAt: {} }));

  it('tells only what is new, and not again for a while', async () => {
    db.game = game({ searching: [{ mode: '1v1', players: 1 }] });
    await updateStatus(client);
    expect(dms).toEqual([]);
    db.game = game();
    await updateStatus(client);
    db.game = game({ searching: [{ mode: '1v1', players: 1 }] });
    await updateStatus(client);
    expect(dms).toHaveLength(1);
    db.game = game();
    await updateStatus(client);
    db.game = game({ searching: [{ mode: '1v1', players: 1 }] });
    await updateStatus(client);
    expect(dms).toHaveLength(1);
  });

  it('forgets somebody whose DMs are closed', async () => {
    await updateStatus(client);
    closed = true;
    db.game = game({ players: 12 });
    await updateStatus(client);
    expect(db.subs.size).toBe(0);
  });
});

describe('sessions', () => {
  it('are run by staff only', async () => {
    expect(await runSession(person('x'), db.cfg, 'start')).toBe('Only staff can do this.');
    db.cfg.status.staffRoles = ['mod'];
    expect(await runSession(person('x', ['mod']), db.cfg, 'vote')).toContain('open');
    expect(db.state.vote.voters).toEqual([]);
  });

  it('start, are announced once and end', async () => {
    const admin = person('a', [], PermissionFlagsBits.Administrator);
    await runSession(admin, db.cfg, 'start');
    expect(await runSession(admin, db.cfg, 'start')).toBe('A session is already running.');
    await runSession(admin, db.cfg, 'end');
    expect(said.filter((s) => s.includes('session'))).toHaveLength(2);
  });
});

describe('suggestions', () => {
  const suggestion: any = {
    title: 'A map',
    text: 'Please',
    authorId: '1',
    up: ['2'],
    down: [],
    status: null,
    createdAt: new Date(0),
  };

  it('close the votes once denied or done', () => {
    const buttons = (status: string | null) =>
      suggestionCard(db.cfg, { ...suggestion, status }).components[0]!.toJSON().components as any[];
    expect(buttons(null).map((b) => b.disabled ?? false)).toEqual([false, false, false]);
    expect(buttons('done').map((b) => b.disabled ?? false)).toEqual([true, true, false]);
  });

  it('keep members to one in a while, and to the roles owners picked', async () => {
    db.suggestion = null;
    expect(await cannotSuggest(person('x'), db.cfg)).toBeNull();
    db.suggestion = { createdAt: new Date() };
    expect(await cannotSuggest(person('x'), db.cfg)).toContain('again');
    db.cfg.suggestions.allowedRoles = ['vip'];
    expect(await cannotSuggest(person('x'), db.cfg)).toBe('You cannot make suggestions here.');
  });
});

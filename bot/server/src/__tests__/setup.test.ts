/* eslint-disable @typescript-eslint/no-explicit-any -- a small in-memory Discord server */
import { ChannelType, PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ cfg: null as any, forms: [] as any[], messages: [] as any[], posted: [] as string[] }));
vi.mock('../services/guildConfigCache.js', () => ({
  getGuildConfig: async () => structuredClone(db.cfg),
  updateGuildConfig: async (_id: string, u: any) => {
    Object.assign(db.cfg, structuredClone(u.$set));
    return structuredClone(db.cfg);
  },
}));
vi.mock('../db/models/Community.js', async (orig) => ({
  ...(await orig<object>()),
  FormModel: {
    exists: async (q: any) => db.forms.some((f) => f._id === q._id),
    create: async (d: any) => {
      db.forms.push({ ...d, _id: 'form1' });
      return db.forms.at(-1);
    },
  },
}));
vi.mock('../db/models/Automation.js', async (orig) => ({
  ...(await orig<object>()),
  SavedMessageModel: {
    findOne: async (q: any) => db.messages.find((m) => m.name === q.name) ?? null,
    create: async (d: any) => {
      db.messages.push(d);
      return d;
    },
  },
}));
vi.mock('../services/savedMessages.js', () => ({
  publishSavedMessage: async (_g: any, doc: any) => {
    db.posted.push(`message ${doc.channelId}`);
    return { messageId: `m-${doc.channelId}`, edited: false };
  },
}));
vi.mock('../bot/plugins/joinVerification.js', () => ({
  postJoinPrompt: async (_g: any, ch: any) => void db.posted.push(`door ${ch.id}`),
}));
vi.mock('../bot/plugins/tickets.js', () => ({
  postTicketPanel: async (_g: any, ch: any, _c: any, panel: any) => {
    db.posted.push(`panel ${ch.id}`);
    db.cfg.ticketPanelPosts = { [panel.id]: {} };
  },
}));
vi.mock('../config/env.js', () => ({ loadEnv: () => ({ publicUrl: 'https://hardpvp.awtadlabs.com' }) }));

const { defaultSections } = await import('../db/models/GuildConfig.js');
const { CHANNELS, plainName, ROLES } = await import('../setup/blueprint.js');
const { choiceProblem, orderStaff, planSetup } = await import('../setup/plan.js');
const { accessRules, getSetupJob, startSetup } = await import('../setup/run.js');
const { originalSettings } = await import('../setup/wire.js');

let nextGuild = 0;
function fakeServer() {
  let next = 100;
  const id = `11111111111111${String(nextGuild++).padStart(4, '0')}`;
  const newId = () => `2222222222222${id.slice(-2)}${next++}`;
  const roles = new Map<string, any>();
  const channels = new Map<string, any>();
  const refuse = new Set<string>();
  const addRole = (o: any) => {
    const role = { id: newId(), managed: false, position: 1, ...o };
    role.permissions = new PermissionsBitField(o.permissions ?? 0n);
    roles.set(role.id, role);
    return role;
  };
  const addChannel = (o: any) => {
    const channel = {
      id: newId(),
      type: ChannelType.GuildText,
      parentId: o.parent ?? null,
      lastMessageId: null,
      isThread: () => false,
      ...o,
    };
    channel.isTextBased = () => channel.type !== ChannelType.GuildCategory;
    channels.set(channel.id, channel);
    return channel;
  };
  const make = (add: (o: any) => any) => async (o: any) => {
    if (refuse.has(o.name)) throw new Error('Missing Permissions');
    return add(o);
  };
  addRole({ id, name: '@everyone', position: 0 });
  const bot = addRole({ name: 'RockHard Bot', position: 50, managed: true });
  const people = new Map<string, any>();
  const addMember = (name: string, isBot = false) => {
    const held = new Set<string>();
    people.set(name, {
      user: { username: name, bot: isBot },
      roles: { cache: held, add: async (r: string) => void held.add(r) },
    });
    return held;
  };
  const guild: any = {
    id,
    client: { user: { id: 'bot' } },
    members: { me: { roles: { highest: bot } }, fetch: async () => people },
    roles: {
      cache: roles,
      create: make(addRole),
      setPositions: async (list: any[]) => list.forEach((l) => (roles.get(l.role).position = l.position)),
    },
    channels: { cache: channels, create: make(addChannel) },
  };
  return { guild, roles, channels, addRole, addChannel, addMember, refuse };
}

const makeAll = () => Object.fromEntries([...ROLES, ...CHANNELS].map((i) => [i.key, 'make']));
async function runSetup(guild: any, choices: any, giveMemberRole = false) {
  await startSetup(guild, choices, giveMemberRole);
  await vi.waitFor(() => expect(getSetupJob(guild.id)?.state).toBe('done'));
  return getSetupJob(guild.id)!;
}
const byName = (map: Map<string, any>, name: string) => [...map.values()].find((x) => x.name === name);

beforeEach(() => {
  Object.assign(db, { cfg: structuredClone(defaultSections()), forms: [], messages: [], posted: [] });
});

describe('what Setup would do', () => {
  it('finds channels and roles under the names servers usually give them', () => {
    const { guild, addChannel, addRole } = fakeServer();
    const rules = addChannel({ name: '│📜・القوانين' });
    const chat = addChannel({ name: '💬-general-chat' });
    addChannel({ name: 'clips', type: ChannelType.GuildForum });
    const mod = addRole({ name: '⚡ Moderators' });
    const found = Object.fromEntries(planSetup(guild).map((i) => [i.key, i.foundId]));
    expect(found).toMatchObject({ rules: rules.id, chat: chat.id, moderator: mod.id, clips: null, welcome: null });
    expect(plainName('『 Mod-Log 』')).toBe('modlog');
  });

  it('never gives members a role that is powerful, managed or above the bot', () => {
    const { guild, addRole } = fakeServer();
    const strong = addRole({ name: 'Member', permissions: P.Administrator });
    const high = addRole({ name: 'Members', position: 60 });
    const managed = addRole({ name: 'Verified', managed: true });
    expect(planSetup(guild).find((i) => i.key === 'member')!.foundId).toBeNull();
    for (const role of [strong, high, managed]) expect(choiceProblem(guild, { member: role.id })).toMatch(/cannot/);
    // A staff role is only named in the settings and never given, so it may sit above the bot.
    expect(choiceProblem(guild, { admin: high.id })).toBeNull();
  });

  it('refuses picks that make no sense', () => {
    const { guild, addChannel } = fakeServer();
    const one = addChannel({ name: 'one' });
    expect(choiceProblem(guild, { chat: one.id, clips: one.id })).toMatch(/twice/);
    expect(choiceProblem(guild, { 'create-room': one.id })).toMatch(/cannot/);
    expect(choiceProblem(guild, { chat: '999999999999999999' })).toMatch(/cannot/);
    expect(choiceProblem(guild, { nothing: 'make' } as never)).toMatch(/changed/);
  });
});

describe('running Setup', () => {
  it('builds an empty server and fills in every setting', async () => {
    const { guild, roles, channels } = fakeServer();
    const job = await runSetup(guild, makeAll());
    expect(job.failed).toEqual([]);
    expect(job.done).toBe(job.total);
    expect([...channels.values()].filter((c) => c.type === ChannelType.GuildCategory)).toHaveLength(5);

    const channel = (name: string) => byName(channels, name).id;
    const role = (name: string) => byName(roles, name).id;
    const { cfg } = db;
    expect(cfg.joinVerification).toMatchObject({ channelId: channel('rules'), verifiedRoleId: role('Member') });
    expect(cfg.logging.defaultChannelId).toBe(channel('mod-log'));
    expect(cfg.report.queueChannelId).toBe(channel('reports'));
    expect(cfg.voice.creators[0].channelId).toBe(channel('Create a room'));
    expect(cfg.welcome.messages[0].channelId).toBe(channel('welcome'));
    expect(cfg.tickets.types.every((t: any) => t.categoryId === byName(channels, 'Help').id)).toBe(true);
    expect(cfg.tickets.types[0].staffRoles).toHaveLength(4);
    expect(cfg.moderation.moderatorRoles).not.toContain(role('Helper'));
    expect(db.forms[0].questions).toHaveLength(5);
    expect(db.forms[0].submissionSettings.channelId).toBe(channel('applications'));
    expect(db.posted).toEqual([
      `message ${channel('rules')}`,
      `message ${channel('link-account')}`,
      `door ${channel('rules')}`,
      `panel ${channel('support')}`,
    ]);
  });

  it('makes no role that can take over the server, and keeps the staff in order', async () => {
    const { guild, roles, addRole } = fakeServer();
    addRole({ name: 'VIP', position: 5 });
    await runSetup(guild, makeAll());
    for (const { name } of ROLES) {
      expect(byName(roles, name).permissions.any([P.Administrator, P.ManageGuild]), name).toBe(false);
    }
    const place = (name: string) => byName(roles, name).position;
    expect(['Owner', 'Admin', 'Moderator', 'Helper', 'VIP'].map(place)).toEqual(
      ['Owner', 'Admin', 'Moderator', 'Helper', 'VIP'].map(place).sort((a, b) => b - a)
    );
    expect(byName(roles, 'Moderator').permissions.has(P.BanMembers)).toBe(false);
  });

  it('gives each staff role the pages of docs/BOT.md', async () => {
    const { guild, roles } = fakeServer();
    await runSetup(guild, makeAll());
    const { managerRoles, entries } = db.cfg.dashboardPermissions;
    expect(managerRoles).toEqual([byName(roles, 'Owner').id]);
    const [admin, moderator, helper] = entries.map((e: any) => e.pages);
    expect(admin.tickets.edit).toBe(true);
    for (const page of ['security', 'settings', 'server-backup']) expect(admin[page]).toBeUndefined();
    expect(Object.keys(moderator).sort()).toEqual(['overview', 'report', 'tickets']);
    expect(helper.tickets).toEqual({ view: true });
  });

  it('uses what exists without touching it, and keeps what staff already set', async () => {
    const { guild, channels, addChannel } = fakeServer();
    const rules = addChannel({ name: 'rules', lastMessageId: '5' });
    db.cfg.logging.defaultChannelId = 'their-own-log';
    await runSetup(guild, { ...makeAll(), rules: rules.id, clips: 'skip' });
    expect(rules.permissionOverwrites).toBeUndefined();
    expect(byName(channels, 'clips')).toBeUndefined();
    expect(db.cfg.logging.defaultChannelId).toBe('their-own-log');
    // Their channel has rules already, so only the button is added.
    expect(db.posted).toContain(`door ${rules.id}`);
    expect(db.posted).not.toContain(`message ${rules.id}`);
  });

  it('posts and makes nothing twice when it runs again', async () => {
    const { guild, channels } = fakeServer();
    await runSetup(guild, makeAll());
    const before = channels.size;
    const posted = db.posted.length;
    const again = Object.fromEntries(planSetup(guild, db.cfg.setup).map((i) => [i.key, i.foundId]));
    expect(Object.values(again).every(Boolean)).toBe(true);
    await runSetup(guild, again);
    expect(channels.size).toBe(before);
    expect(db.posted).toHaveLength(posted);
    expect(db.forms).toHaveLength(1);
  });

  it('offers again what failed or is new, not what staff left out or deleted', async () => {
    const { guild, channels, refuse } = fakeServer();
    refuse.add('clips');
    await runSetup(guild, { ...makeAll(), giveaways: 'skip' });
    channels.delete(byName(channels, 'chat').id);
    const plan = Object.fromEntries(planSetup(guild, db.cfg.setup).map((i) => [i.key, i]));
    expect(plan.clips).toMatchObject({ foundId: null, leftOut: false });
    expect(plan.giveaways!.leftOut).toBe(true);
    expect(plan.chat!.leftOut).toBe(true);
    expect(plan.rules!.leftOut).toBe(false);
  });

  it('goes on when Discord refuses something, and says what', async () => {
    const { guild, channels, refuse } = fakeServer();
    refuse.add('clips');
    refuse.add('Helper');
    const job = await runSetup(guild, makeAll());
    expect(job.failed).toEqual(['@Helper', 'clips']);
    expect(byName(channels, 'transcripts')).toBeDefined();
  });

  it('gives members the Member role only when asked, and never bots', async () => {
    const { guild, roles, addMember } = fakeServer();
    const sara = addMember('sara');
    const music = addMember('music', true);
    await runSetup(guild, makeAll(), true);
    expect([...sara]).toEqual([byName(roles, 'Member').id]);
    expect(music.size).toBe(0);
  });

  it('does not start twice at the same time', async () => {
    const { guild } = fakeServer();
    const both = await Promise.all([startSetup(guild, makeAll(), false), startSetup(guild, makeAll(), false)]);
    expect(both.filter(Boolean)).toHaveLength(1);
    await vi.waitFor(() => expect(getSetupJob(guild.id)?.state).toBe('done'));
  });
});

describe('who sees a channel Setup makes', () => {
  const roles = { owner: 'o', admin: 'a', moderator: 'm', helper: 'h', member: 'u' };
  const rule = (access: any, id: string, given: object = roles) =>
    accessRules(access, 'all', 'bot', given).find((r) => r.id === id) as any;

  it('hides staff channels from members, and the ones for admins from moderators', () => {
    expect(rule('staff', 'all').deny).toContain(P.ViewChannel);
    expect(rule('staff', 'h').allow).toContain(P.ViewChannel);
    expect(rule('moderators', 'h')).toBeUndefined();
    expect(rule('admins', 'm')).toBeUndefined();
    expect(rule('staff', 'u')).toBeUndefined();
  });

  it('shows new members only the start until they have the Member role', () => {
    expect(rule('everyone-read', 'all').allow).toContain(P.ViewChannel);
    expect(rule('everyone-read', 'all').deny).toContain(P.SendMessages);
    expect(rule('members', 'all').deny).toContain(P.ViewChannel);
    expect(rule('members', 'u').allow).toContain(P.SendMessages);
    expect(rule('members-read', 'u').deny).toContain(P.SendMessages);
  });

  it('locks nobody out when there is no Member role', () => {
    expect(rule('members', 'all', { owner: 'o' }).allow).toContain(P.ViewChannel);
  });
});

describe('back to original', () => {
  it('has the default texts in the bot language and the channels of the last Setup', async () => {
    const { guild, channels } = fakeServer();
    await runSetup(guild, makeAll());
    db.cfg.tickets.types = [];
    db.cfg.suggestions.modalTitle = 'x';
    const original = originalSettings(db.cfg);
    expect(original.tickets.types).toHaveLength(4);
    expect(original.tickets.transcriptChannelId).toBe(byName(channels, 'transcripts').id);
    expect(original.suggestions.modalTitle).toBe('إرسال اقتراح');
    db.cfg.core.language = 'en';
    expect(originalSettings(db.cfg).suggestions.modalTitle).toBe('Submit a Suggestion');
    expect(db.cfg.tickets.types).toEqual([]);
  });

  it('puts new staff roles around the ones that are there', () => {
    expect(orderStaff(['vip', 'admin', 'dj'], ['owner', 'admin', 'mod'], new Set(['owner', 'mod']))).toEqual([
      'vip',
      'mod',
      'admin',
      'owner',
      'dj',
    ]);
  });
});

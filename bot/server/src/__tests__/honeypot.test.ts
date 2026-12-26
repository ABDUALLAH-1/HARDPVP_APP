/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for Discord objects */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ cfg: {} as any, saved: [] as any[] }));
vi.mock('../services/guildConfigCache.js', () => ({
  getGuildConfig: async () => state.cfg,
  updateGuildConfig: async (_id: string, u: any) => void state.saved.push(u.$set),
}));

const { handleHoneypotMessage } = await import('../bot/plugins/honeypot.js');

let nextGuild = 100000000000000000n;
beforeEach(() => {
  state.saved = [];
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

function setup(honeypot: object = {}) {
  const posts: any[] = [];
  const ownerDms: string[] = [];
  state.cfg = {
    core: { language: 'en' },
    enabledPlugins: { security: true },
    security: {
      logChannelId: 'log',
      alertRoles: ['555555555555555555'],
      honeypot: { enabled: true, channelId: 'trap', ...honeypot },
    },
  };
  const log = {
    isTextBased: () => true,
    isDMBased: () => false,
    send: async (m: any) =>
      void posts.push({ ...m, text: `${m.embeds[0].data.title}\n${m.embeds[0].data.description}` }),
  };
  const removed: any[] = [];
  const guild: any = {
    id: String(nextGuild++),
    name: 'Town',
    ownerId: '900000000000000000',
    client: {
      users: { fetch: async () => ({ send: async (m: any) => void ownerDms.push(m.embeds[0].data.description) }) },
    },
    members: {
      ban: vi.fn(async (id: string, o: any) => void removed.push(['ban', id, o.deleteMessageSeconds])),
      unban: vi.fn(async (id: string) => void removed.push(['unban', id])),
    },
    channels: { fetch: async (c: string) => (c === 'log' ? log : null) },
  };
  const member = (id: string, o: any = {}) => ({
    id,
    guild,
    bannable: true,
    permissions: { has: () => false },
    ...o,
  });
  return { guild, posts, ownerDms, member, removed };
}

describe('Honeypot Channel', () => {
  const write = async (s: any, o: any = {}) => {
    const member = o.member ?? s.member('20');
    const message: any = {
      guild: s.guild,
      member,
      channel: { id: o.channel ?? 'trap' },
      content: 'free nitro',
      author: { id: member.id, bot: Boolean(o.bot), username: 'x', send: async () => void s.removed.push(['dm']) },
      delete: vi.fn(async () => null),
    };
    const caught = await handleHoneypotMessage(message, state.cfg);
    return { caught, message };
  };

  it('tells the account why, removes it so that it can join again, and logs it', async () => {
    const s = setup();
    const { caught } = await write(s);
    expect(caught).toBe(true);
    // The message has to go first: afterwards RockHard Bot shares no server with the account.
    expect(s.removed).toEqual([['dm'], ['ban', '20', 86_400], ['unban', '20']]);
    expect(s.posts[0].text).toContain('free nitro');
    expect(s.posts[0].content).toBeUndefined();
  });

  it('leaves staff, bots and other channels alone', async () => {
    const s = setup();
    const mod = s.member('21', { permissions: { has: () => true } });
    expect((await write(s, { member: mod })).caught).toBe(false);
    expect((await write(s, { bot: true })).caught).toBe(false);
    expect((await write(s, { channel: 'chat' })).caught).toBe(false);
    state.cfg.security.honeypot.enabled = false;
    expect((await write(s)).caught).toBe(false);
    state.cfg.security.honeypot.enabled = true;
    state.cfg.enabledPlugins.security = false;
    expect((await write(s)).caught).toBe(false);
    expect(s.removed).toEqual([]);
  });

  it('switches itself off when it removes too many people: it is probably the wrong channel', async () => {
    const s = setup();
    for (let i = 0; i < 10; i++) await write(s, { member: s.member(`5${i}`) });
    expect(s.guild.members.ban).toHaveBeenCalledTimes(10);
    expect(state.saved).toEqual([{ 'security.honeypot.enabled': false }]);
    expect(s.ownerDms).toHaveLength(1);
    expect(s.ownerDms[0]).toContain('<#trap>');
  });

  it('removes at least the message and calls staff when it cannot remove the account', async () => {
    const s = setup();
    const above = await write(s, { member: s.member('30', { bannable: false }) });
    s.guild.members.ban.mockRejectedValueOnce(new Error('Missing Permissions'));
    const refused = await write(s, { member: s.member('31') });
    for (const [i, { message }] of [above, refused].entries()) {
      expect(message.delete).toHaveBeenCalled();
      expect(s.posts[i].content).toBe('<@&555555555555555555>');
    }
  });
});

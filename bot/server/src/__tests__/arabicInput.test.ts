/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for Discord objects */
import { ARABIC_COMMAND_NAMES, BUILT_IN_COMMANDS, CustomCommandSchema, findArabicCommand } from '@rockhard/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ cfg: {} as any, custom: null as string | null }));
vi.mock('../services/guildConfigCache.js', () => ({ getGuildConfig: async () => state.cfg }));
vi.mock('../bot/plugins/customCommands.js', () => ({
  handleCustomCommand: async (_m: unknown, name: string) => name === state.custom,
}));
vi.mock('../services/usageLogService.js', () => ({ recordUsageLog: async () => null }));

const { handlePrefixMessage } = await import('../bot/commands/dispatcher.js');

describe('Arabic names for typed commands', () => {
  it('every name belongs to one real command', () => {
    const commands = new Set(BUILT_IN_COMMANDS.map((c) => c.name));
    const names = Object.entries(ARABIC_COMMAND_NAMES).flatMap(([command, list]) => {
      expect(commands.has(command as never), command).toBe(true);
      for (const name of list) expect(findArabicCommand(name), name).toBe(command);
      return list;
    });
    expect(new Set(names).size).toBe(names.length);
  });

  it('forgives spelling differences', () => {
    expect(findArabicCommand('مساعده')).toBe('help');
    expect(findArabicCommand('لوحة_التحكم')).toBe('dashboard');
    expect(findArabicCommand('شيء')).toBeNull();
    expect(findArabicCommand('help')).toBeNull();
  });

  const say = async (content: string) => {
    const replies: string[] = [];
    const guild: any = {
      id: '1',
      name: 'Test',
      ownerId: '2',
      client: { ws: { ping: 40 }, guilds: { cache: new Map() } },
      members: { me: null },
      roles: { cache: new Map() },
    };
    const member: any = {
      id: '3',
      guild,
      permissions: { has: () => false },
      roles: { cache: new Map(), highest: { position: 1 } },
    };
    const channel: any = { id: 'c', send: async (p: any) => void replies.push(p.content), parentId: null };
    await handlePrefixMessage({
      content,
      guild,
      member,
      channel,
      author: { id: '3', username: 'sam', bot: false },
      reference: null,
    } as any);
    return replies;
  };

  beforeEach(() => {
    state.custom = null;
    state.cfg = {
      core: { prefix: '!', enablePrefixCommands: true, language: 'ar', ignoredChannels: [], ignoredRoles: [] },
      commands: {},
      enabledPlugins: {},
    };
  });

  it('runs the command', async () => {
    expect((await say('!بينج'))[0]).toContain('بونق');
  });

  it('a custom command with the same name keeps working', async () => {
    state.custom = 'بينج';
    expect(await say('!بينج')).toEqual([]);
  });

  it('custom commands can have Arabic names', () => {
    const name = (value: string) => CustomCommandSchema.shape.name.safeParse(value).success;
    expect(name('قوانين')).toBe(true);
    expect(name('قوانين-السيرفر')).toBe(true);
    expect(name('two words')).toBe(false);
    expect(name('<script>')).toBe(false);
  });
});

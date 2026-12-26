/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for Discord and database objects */
import { CustomCommandSchema } from '@rockhard/shared';
import { Collection } from 'discord.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ cfg: {} as any, commands: [] as any[] }));
vi.mock('../db/models/Automation.js', () => ({
  CustomCommandModel: { find: () => ({ lean: async () => db.commands }) },
}));
vi.mock('../services/guildConfigCache.js', () => ({ getGuildConfig: async () => db.cfg }));

const { cooldownKey } = await import('../bot/plugins/customCommands.js');
let slash: typeof import('../services/tools/slashCustom.js');

beforeEach(async () => {
  db.commands = [];
  vi.resetModules();
  slash = await import('../services/tools/slashCustom.js');
});

describe('custom command cooldowns', () => {
  it('a server-wide cooldown is shared by everyone', () => {
    expect(cooldownKey('g', 'hi', 'a', 'global')).toBe(cooldownKey('g', 'hi', 'b', 'global'));
  });
  it('a member cooldown is personal', () => {
    expect(cooldownKey('g', 'hi', 'a', 'user')).not.toBe(cooldownKey('g', 'hi', 'b', 'user'));
  });
  it('the server-wide choice can be saved', () => {
    const cooldown = { seconds: 5, type: 'global', message: '' };
    expect(CustomCommandSchema.safeParse({ name: 'hi', response: { mode: 'text' }, cooldown }).success).toBe(true);
  });
});

describe('slash custom commands', () => {
  it('never take the name of a built-in command, and have a limit', () => {
    expect(slash.slashNameProblem('help')).toContain('already');
    expect(slash.slashNameProblem('Rules')).toContain('small letters');
    expect(slash.slashNameProblem('قوانين')).toBeNull();
    const many = Array.from({ length: 70 }, (_, i) => ({ name: `c${i}` }));
    expect(slash.slashBody([...many, { name: 'help' }])).toHaveLength(50);
  });

  it('are given to Discord only when something changed, and tried again after a failure', async () => {
    const set = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(null);
    const guild = { id: 'g', commands: { set, fetch: async () => new Collection() } } as any;
    db.cfg = { enabledPlugins: { 'custom-commands': true } };
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await slash.syncSlashCommands(guild);
    expect(set).not.toHaveBeenCalled();
    db.commands = [{ name: 'rules' }];
    await slash.syncSlashCommands(guild);
    await slash.syncSlashCommands(guild);
    await slash.syncSlashCommands(guild);
    expect(set).toHaveBeenCalledTimes(2);
  });
});

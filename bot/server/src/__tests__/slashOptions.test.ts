import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILT_IN_COMMANDS, COMMAND_DURATION_BOUNDS, PLUGINS_REGISTRY } from '@rockhard/shared';

const guildConfig = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('../services/guildConfigCache.js', () => ({
  getGuildConfig: async () => guildConfig.value,
  updateGuildConfig: vi.fn(),
}));
vi.mock('../services/usageLogService.js', () => ({ recordUsageLog: vi.fn() }));

const { buildSlashCommandPayloads } = await import('../bot/client.js');
const { SLASH_COMMANDS, buildSlashArgs, suggestDurations, suggestFrom } =
  await import('../bot/commands/slashOptions.js');
const { routeInteraction } = await import('../bot/interactionRouter.js');

interface OptionJson {
  name: string;
  type: number;
  required?: boolean;
  options?: OptionJson[];
}

describe('lists that keep growing', () => {
  const plugins = PLUGINS_REGISTRY.map((p) => ({ name: p.defaultName, value: p.slug }));

  it('are suggestions, because Discord allows no more than 25 fixed choices', () => {
    expect(suggestFrom('', Array(9).fill(plugins).flat())).toHaveLength(25);
    expect(suggestFrom('custom', plugins)).toEqual([{ name: 'Custom Commands', value: 'custom-commands' }]);
  });

  it('are found by their Arabic name too', () => {
    const ar = { core: { language: 'ar' as const } };
    const found = [{ name: 'الأوامر المخصصة', value: 'custom-commands' }];
    expect(suggestFrom('المخصصة', plugins, ar)).toEqual(found);
    expect(suggestFrom('custom-commands', plugins, ar)).toEqual(found);
  });
});

describe('slash command registration', () => {
  // The builders validate names, lengths and choice counts, so building at all is already a check.
  const payloads = buildSlashCommandPayloads() as unknown as Array<{ name: string; options?: OptionJson[] }>;

  it('only defines options for commands that exist', () => {
    const known = new Set(BUILT_IN_COMMANDS.map((c) => c.name));
    expect(Object.keys(SLASH_COMMANDS).filter((name) => !known.has(name))).toEqual([]);
  });

  it('gives Discord every built-in command, and nothing else', () => {
    expect(payloads.map((p) => p.name).sort()).toEqual(BUILT_IN_COMMANDS.map((c) => c.name).sort());
  });

  it('lists required options before optional ones, as Discord demands', () => {
    for (const cmd of payloads) {
      const flags = (cmd.options ?? []).map((o) => Boolean(o.required));
      expect(flags, cmd.name).toEqual([...flags].sort((a, b) => Number(b) - Number(a)));
    }
  });
});

describe('buildSlashArgs', () => {
  const poll = (values: object) =>
    buildSlashArgs('poll', { question: 'Pizza | burger?', answer1: 'a', answer2: 'b', ...values }, {});

  it('keeps the duration apart from the texts', () => {
    expect(poll({ duration: '2d' })).toEqual({ args: ['Pizza / burger? | a | b'], duration: '2d' });
    expect(buildSlashArgs('ping', {}, {})).toEqual({ args: [] });
  });

  it('rejects durations that are invalid or out of bounds', () => {
    expect(poll({ duration: 'soon' })).toMatch(/not a duration/);
    expect(poll({ duration: '1h please' })).toMatch(/not a duration/);
    expect(poll({ duration: '90d' })).toMatch(/must be between/);
  });

  it('offers dashboard choices that each open their own plugin', () => {
    for (const plugin of PLUGINS_REGISTRY) {
      const found = PLUGINS_REGISTRY.find(
        (p) => p.slug.includes(plugin.slug) || p.defaultName.toLowerCase().includes(plugin.slug)
      );
      expect(found?.slug).toBe(plugin.slug);
    }
  });
});

describe('suggestDurations', () => {
  it('stays inside the bounds and offers what was typed first', () => {
    expect(suggestDurations('', COMMAND_DURATION_BOUNDS.poll).map((s) => s.value)).toContain('1d');
    expect(suggestDurations('5h', COMMAND_DURATION_BOUNDS.poll)[0]).toEqual({ name: '5h (5 hours)', value: '5h' });
    expect(suggestDurations('90d', COMMAND_DURATION_BOUNDS.poll)).toEqual([]);
    expect(suggestDurations('nonsense', COMMAND_DURATION_BOUNDS.poll)).toEqual([]);
  });
});

describe('running slash commands', () => {
  const run = async (commandName: string, options: Record<string, unknown>, isStaff: boolean) => {
    const guild = { id: 'g', name: 'Guild', ownerId: 'owner', client: { ws: { ping: 40 } }, members: {} };
    const member = { id: '6', guild, permissions: { has: () => isStaff }, roles: { cache: new Map() } };
    guild.members = { fetch: async () => member };
    const answers: Array<{ content?: string; poll?: unknown }> = [];
    const answer = async (body: string | object) =>
      void answers.push(typeof body === 'string' ? { content: body } : body);
    await routeInteraction({
      isChatInputCommand: () => true,
      isAutocomplete: () => false,
      guild,
      guildId: 'g',
      member: {},
      commandName,
      channelId: 'c',
      channel: { parentId: null },
      user: { id: '6', username: 'sam' },
      options: {
        getSubcommand: () => null,
        getBoolean: () => null,
        get: (name: string) => (name in options ? { value: options[name] } : null),
      },
      deferred: false,
      replied: false,
      reply: answer,
      deferReply: async function (this: { deferred: boolean }) {
        this.deferred = true;
      },
      editReply: answer,
      followUp: answer,
      deleteReply: async () => undefined,
    } as never);
    return answers;
  };

  beforeEach(() => {
    guildConfig.value = { core: { ignoredChannels: [], ignoredRoles: [] }, commands: {}, enabledPlugins: {} };
  });

  const question = { question: 'Now?', answer1: 'Yes', answer2: 'No' };

  it('posts a poll for staff, and tells everyone else they may not', async () => {
    expect((await run('poll', question, true))[0]!.poll).toMatchObject({ question: { text: 'Now?' } });
    const refused = await run('poll', question, false);
    expect(refused).toHaveLength(1);
    expect(refused[0]!.poll).toBeUndefined();
  });

  it('answers an invalid duration and posts nothing', async () => {
    const [first, ...rest] = await run('poll', { ...question, duration: 'forever' }, true);
    expect(first!.content).toContain('not a duration');
    expect(rest).toEqual([]);
  });

  it('opens the dashboard on the plugin that was asked for', async () => {
    expect(JSON.stringify(await run('dashboard', { plugin: 'ranks' }, true))).toContain('/ranks');
  });
});

/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for Discord objects */
import { COMMAND_DURATION_BOUNDS, SHARED_ARABIC } from '@rockhard/shared';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { allStrings, unwrappedBotTexts } from '../../../scripts/text-audit.mjs';

vi.mock('../services/guildConfigCache.js', () => ({ getGuildConfig: async () => ({}), updateGuildConfig: vi.fn() }));

const { BOT_ARABIC } = await import('../i18n/ar.js');
const { tr, trDuration, trListed } = await import('../i18n/index.js');
const { toReplyBody } = await import('../bot/commands/helpers.js');
const { executeInfoCommand } = await import('../bot/commands/info.js');
const { buildSlashArgs, suggestDurations } = await import('../bot/commands/slashOptions.js');

const arabic = { core: { language: 'ar', prefix: '!' } } as any;
const english = { core: { language: 'en', prefix: '!' } } as any;
const ARABIC_LETTERS = /[\u0621-\u064A]/;

describe('Bot Language', () => {
  it('every Arabic text keeps the values of the English one', () => {
    const values = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const [en, ar] of Object.entries({ ...SHARED_ARABIC, ...BOT_ARABIC })) {
      expect(values(ar), en).toEqual(values(en));
      expect(ar, en).toMatch(/[\u0621-\u064A]|RockHard Bot|\{\w+\}/);
    }
  });

  it('nothing goes to Discord without a translation, and no Arabic text is left over', () => {
    const SRC = path.resolve(import.meta.dirname, '..');
    expect(unwrappedBotTexts([path.join(SRC, 'bot'), path.join(SRC, 'scheduler')])).toEqual([]);
    const used = new Set(allStrings(SRC));
    expect(Object.keys(BOT_ARABIC).filter((key) => !used.has(key))).toEqual([]);
  });

  it('is English for servers that never chose one', () => {
    expect(tr({}, 'Done.')).toBe('Done.');
    expect(tr({ core: {} }, 'Done.')).toBe('Done.');
    expect(tr(arabic, 'Done.')).toBe('تم.');
  });

  it('names durations and plugins', () => {
    expect(trDuration(arabic, 7_200_000)).toBe('ساعتين');
    expect(trListed(arabic, 'Custom Commands')).toBe('الأوامر المخصصة');
  });

  const run = async (config: any, commandName: string, args: string[] = []) => {
    const replies: any[] = [];
    const ctx: any = {
      commandName,
      args,
      config: { enabledPlugins: {}, ...config },
      guild: {
        id: '1',
        name: 'Test',
        ownerId: '2',
        client: { ws: { ping: 40 }, guilds: { cache: new Map() } },
        members: { me: null },
        roles: { cache: new Map() },
      },
      member: {
        id: '3',
        guild: { ownerId: '2' },
        permissions: { has: () => false },
        roles: { highest: { position: 1 } },
      },
      reply: async (p: any) => void replies.push(toReplyBody(p, config)),
    };
    await executeInfoCommand(ctx);
    return replies[0]?.content ?? JSON.stringify(replies[0]?.embeds[0].data);
  };

  it('command replies follow the server, and so does the list of commands', async () => {
    for (const args of [[], ['ping'], ['utility'], ['plugins']]) {
      expect(await run(arabic, 'help', args)).toMatch(ARABIC_LETTERS);
    }
    expect(await run(arabic, 'plugins')).toContain('الأوامر المخصصة');
    expect(await run(arabic, 'help', ['بينج'])).toContain('ping');
    expect(await run(english, 'help')).not.toMatch(ARABIC_LETTERS);
  });

  it('errors and suggestions follow it too', () => {
    const poll = (config: any) => buildSlashArgs('poll', { question: 'a', duration: 'soon' }, config);
    expect(poll(english)).toBe('`soon` is not a duration. Try `10m`, `2h` or `7d`.');
    expect(poll(arabic)).toMatch(ARABIC_LETTERS);
    expect(suggestDurations('2h', COMMAND_DURATION_BOUNDS.poll, arabic)[0]).toEqual({
      name: '2h (ساعتين)',
      value: '2h',
    });
  });
});

import {
  AntiNukeConfigSchema,
  BanAppealConfigSchema,
  JoinVerificationConfigSchema,
  SecurityConfigSchema,
  TicketsConfigSchema,
} from '@rockhard/shared';
import { describe, expect, it } from 'vitest';
import { defaultSections, withDefaultSections, type GuildConfigDoc } from '../db/models/GuildConfig.js';

describe('default settings', () => {
  it('keep settings that start empty, so they can be shown and saved', () => {
    const { commands } = defaultSections() as unknown as GuildConfigDoc;
    expect(commands).toEqual({});
  });

  it('fill in what an older server does not have, without sharing it between servers', () => {
    const older = { _id: '1', tickets: { panels: ['mine'] } } as unknown as GuildConfigDoc;
    const [a, b] = [withDefaultSections(older), withDefaultSections(older)];
    expect(a.tickets).toEqual({ panels: ['mine'] });
    expect(a.moderation.autoPurge).toEqual([]);
    a.moderation.autoPurge.push({ id: 'x', channelId: '2', everyHours: 6 });
    expect(b.moderation.autoPurge).toEqual([]);
  });

  it('arrive ready, as agreed in docs/BOT.md', () => {
    const cfg = defaultSections() as unknown as GuildConfigDoc;
    const off = Object.entries(cfg.enabledPlugins).filter(([, on]) => !on);
    expect(off.map(([id]) => id).sort()).toEqual(['auto-reply', 'auto-slowmode']);
    const filtersOn = Object.entries(cfg.automod.filters).filter(([, f]) => f.action !== 'disabled');
    expect(filtersOn.map(([key]) => key).sort()).toEqual([
      'antiSpam',
      'files',
      'inviteLinks',
      'massMentions',
      'multiUserSpam',
      'scamPatterns',
    ]);
    expect(cfg.autoPunish.rules.map((r) => [r.threshold, r.action, r.durationMs])).toEqual([
      [3, 'temp_mute', 3_600_000],
      [5, 'temp_mute', 86_400_000],
    ]);
    expect(cfg.security.raid.enabled && cfg.antiNuke.enabled).toBe(true);
    expect(cfg.tickets.types).toHaveLength(4);
    expect(cfg.core.language).toBe('ar');
  });

  it('pass the same checks as settings saved from the dashboard', () => {
    const cfg = defaultSections() as unknown as GuildConfigDoc;
    TicketsConfigSchema.parse(cfg.tickets);
    BanAppealConfigSchema.parse(cfg.banAppeal);
    SecurityConfigSchema.parse(cfg.security);
    AntiNukeConfigSchema.parse(cfg.antiNuke);
    JoinVerificationConfigSchema.parse(cfg.joinVerification);
    // Discord takes at most 45 letters for the title of a form and for each question.
    for (const type of cfg.tickets.types) for (const q of type.questions) expect(q.label.length).toBeLessThan(46);
  });
});

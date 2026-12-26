import { describe, expect, it } from 'vitest';
import { defaultSections, withDefaultSections, type GuildConfigDoc } from '../db/models/GuildConfig.js';

describe('default settings', () => {
  it('keep settings that start empty, so they can be shown and saved', () => {
    const { commands } = defaultSections() as unknown as GuildConfigDoc;
    expect(commands).toEqual({});
  });

  it('fill in what an older server does not have, without sharing it between servers', () => {
    const older = { _id: '1', players: { syncNames: false } } as unknown as GuildConfigDoc;
    const [a, b] = [withDefaultSections(older), withDefaultSections(older)];
    expect(a.players).toEqual({ syncNames: false });
    expect(a.security.alertRoles).toEqual([]);
    a.security.alertRoles.push('2');
    expect(b.security.alertRoles).toEqual([]);
  });

  it('arrive ready, as agreed in docs/BOT.md', () => {
    const cfg = defaultSections() as unknown as GuildConfigDoc;
    expect(Object.values(cfg.enabledPlugins).every(Boolean)).toBe(true);
    // The trap needs a channel first.
    expect(cfg.security.honeypot.enabled).toBe(false);
    expect(cfg.core.language).toBe('ar');
  });
});

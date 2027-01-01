import { describe, it, expect } from 'vitest';
import { PLUGINS_REGISTRY, DASHBOARD_PAGE_KEYS } from '../constants/plugins.js';
import { BUILT_IN_COMMANDS } from '../constants/commands.js';
import { DISCORD_LIMITS } from '../constants/limits.js';

describe('the shared lists', () => {
  it('has 9 plugins, each once', () => {
    expect(PLUGINS_REGISTRY).toHaveLength(9);
    expect(new Set(PLUGINS_REGISTRY.map((p) => p.id)).size).toBe(9);
    expect(DASHBOARD_PAGE_KEYS).toHaveLength(12);
  });

  it('has 13 commands in three categories', () => {
    const counts = BUILT_IN_COMMANDS.reduce<Record<string, number>>((acc, cmd) => {
      acc[cmd.category] = (acc[cmd.category] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({ information: 8, admin: 1, utility: 4 });

    const alwaysOn = BUILT_IN_COMMANDS.filter((c) => !c.canDisable).map((c) => c.name);
    expect(alwaysOn.sort()).toEqual(['help', 'ping']);
  });

  it('pins Discord API limits accurately', () => {
    expect(DISCORD_LIMITS.COMPONENTS_V2_MAX_COMPONENTS).toBe(40);
    expect(DISCORD_LIMITS.COMPONENTS_V2_MAX_TEXT_CHARS).toBe(4000);
    expect(DISCORD_LIMITS.EMBED_MAX_FIELDS).toBe(25);
  });
});

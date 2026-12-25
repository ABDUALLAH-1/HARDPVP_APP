import { describe, it, expect } from 'vitest';
import { PLUGINS_REGISTRY, DASHBOARD_PAGE_KEYS } from '../constants/plugins.js';
import { BUILT_IN_COMMANDS, CONTEXT_MENU_COMMANDS } from '../constants/commands.js';
import { DISCORD_LIMITS } from '../constants/limits.js';

describe('the shared lists', () => {
  it('has 26 plugins, each once', () => {
    expect(PLUGINS_REGISTRY).toHaveLength(26);
    const ids = new Set(PLUGINS_REGISTRY.map((p) => p.id));
    expect(ids.size).toBe(26);
    expect(DASHBOARD_PAGE_KEYS.length).toBe(29);
  });

  it('has 66 commands in four categories, and 5 right-click ones', () => {
    const counts = BUILT_IN_COMMANDS.reduce<Record<string, number>>((acc, cmd) => {
      acc[cmd.category] = (acc[cmd.category] ?? 0) + 1;
      return acc;
    }, {});

    expect(counts.information).toBe(8);
    expect(counts.moderation).toBe(26);
    expect(counts.admin).toBe(14);
    expect(counts.utility).toBe(18);
    expect(BUILT_IN_COMMANDS).toHaveLength(66);
    expect(CONTEXT_MENU_COMMANDS).toHaveLength(5);

    const coreUncancellable = BUILT_IN_COMMANDS.filter((c) => !c.canDisable).map((c) => c.name);
    expect(coreUncancellable.sort()).toEqual(['diagnose', 'help', 'ping']);
  });

  it('pins Discord API limits accurately', () => {
    expect(DISCORD_LIMITS.COMPONENTS_V2_MAX_COMPONENTS).toBe(40);
    expect(DISCORD_LIMITS.COMPONENTS_V2_MAX_TEXT_CHARS).toBe(4000);
    expect(DISCORD_LIMITS.FORM_MAX_QUESTIONS).toBe(50);
    expect(DISCORD_LIMITS.FORM_MAX_PAGES).toBe(20);
    expect(DISCORD_LIMITS.EMBED_MAX_FIELDS).toBe(25);
  });
});

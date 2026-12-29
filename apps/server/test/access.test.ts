import { ACCESS_PRESETS, RIGHTS, accessRulesSchema } from '@hardpvp/shared';
import { describe, expect, it } from 'vitest';
import type { Store } from '../src/db/store.ts';
import { StaffAccess } from '../src/services/access.ts';

const open = async () => {
  let now = 0;
  let saved: unknown = {};
  let changes = 0;
  const store = { loadAccess: async () => saved, saveAccess: async (value: unknown) => void (saved = value) } as unknown as Store;
  const access = new StaffAccess({ now: () => now, store, ownerDiscordIds: ['1'], onChange: () => changes++, alsoWatched: () => ['77777'] });
  await access.open();
  return { access, later: (ms: number) => void (now += ms), changes: () => changes };
};

describe('Staff Access', () => {
  it('gives owners everything and everyone else the sum of their Discord roles', async () => {
    const { access, changes } = await open();
    await access.save({ '50000': ['warn', 'players'], '60000': ['clans'] });
    expect(access.hear({ roles: [], members: { '2': ['50000', '60000', '70000'], '3': ['70000'] } })).toEqual({ watched: ['50000', '60000', '77777'] });
    expect(access.of('1')).toEqual(['owner', ...RIGHTS]);
    expect(access.of('2')).toEqual(['players', 'warn', 'clans']);
    expect(access.of('3')).toEqual([]);
    expect(access.everyone).toEqual(['1', '2']);
    const before = changes();
    access.hear({ roles: [], members: { '2': ['50000', '60000', '70000'], '3': ['70000'] } });
    expect(changes()).toBe(before);
  });

  it('lets only owners in once the bot has been silent for two minutes', async () => {
    const { access, later } = await open();
    await access.save({ '50000': ['clans'] });
    access.hear({ roles: [], members: { '2': ['50000'] } });
    later(119_000);
    expect(access.of('2')).toEqual(['clans']);
    later(1_000);
    expect(access.of('2')).toEqual([]);
    expect(access.of('1')).toContain('owner');
    expect(access.page().connected).toBe(false);
  });

  it('never gives the owner right to a role', () => {
    expect(accessRulesSchema.safeParse({ '50000': ['owner'] }).success).toBe(false);
    expect(ACCESS_PRESETS.admin).not.toContain('setRank');
    expect(accessRulesSchema.parse({ '50000': ['ban'] })).toEqual({ '50000': ['players', 'ban'] });
  });
});

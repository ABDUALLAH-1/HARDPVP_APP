import { ACCESS_PRESETS, RIGHTS, accessRulesSchema } from '@hardpvp/shared';
import { describe, expect, it } from 'vitest';
import type { Store } from '../src/db/store.ts';
import { StaffAccess } from '../src/services/access.ts';

const open = async () => {
  let now = 0;
  let saved: unknown = {};
  let heard: unknown;
  let changes = 0;
  const store = { loadAccess: async () => saved, saveAccess: async (value: unknown) => void (saved = value),
    loadDiscordRoles: async () => heard, saveDiscordRoles: async (value: unknown) => void (heard = value) } as unknown as Store;
  const start = async () => {
    const access = new StaffAccess({ now: () => now, store, ownerDiscordIds: ['1'], onChange: () => changes++, alsoWatched: () => ['77777'] });
    await access.open();
    return access;
  };
  return { access: await start(), start, later: (ms: number) => void (now += ms), changes: () => changes };
};

describe('Staff Access', () => {
  it('gives owners everything and everyone else the sum of their Discord roles', async () => {
    const { access, changes } = await open();
    await access.save({ '50000': ['warn', 'players'], '60000': ['clans'] });
    expect(await access.hear({ roles: [], members: { '2': ['50000', '60000', '70000'], '3': ['70000'] } })).toEqual({ watched: ['50000', '60000', '77777'] });
    expect(access.of('1')).toEqual(['owner', ...RIGHTS]);
    expect(access.of('2')).toEqual(['players', 'warn', 'clans']);
    expect(access.of('3')).toEqual([]);
    expect(access.everyone).toEqual(['1', '2']);
    const before = changes();
    await access.hear({ roles: [], members: { '2': ['50000', '60000', '70000'], '3': ['70000'] } });
    expect(changes()).toBe(before);
  });

  it('lets only owners in once the bot has been silent for two minutes', async () => {
    const { access, later } = await open();
    await access.save({ '50000': ['clans'] });
    await access.hear({ roles: [], members: { '2': ['50000'] } });
    later(119_000);
    expect(access.of('2')).toEqual(['clans']);
    later(1_000);
    expect(access.of('2')).toEqual([]);
    expect(access.of('1')).toContain('owner');
    expect((await access.page(async () => new Map())).connected).toBe(false);
  });

  it('shows the highest role that has access, in the order of Discord', async () => {
    const { access } = await open();
    const roles = [['90000', 'Boss'], ['60000', 'Mods'], ['50000', 'Helpers']].map(([id, name]) => ({ id: id!, name: name!, color: '#ff0000' }));
    await access.save({ '50000': ['players'], '60000': ['ban'] });
    await access.hear({ roles, members: { '1': ['50000'], '2': ['50000'], '3': ['50000', '60000', '90000'], '4': ['90000'] }, names: { '3': 'Sam' } });
    expect(access.roleOf('3')).toEqual({ name: 'Mods', color: '#ff0000' });
    expect(access.roleOf('4')).toBeNull();
    expect(access.roleOf('1')?.name).toBe('Helpers');
    expect(access.everyone).toEqual(['1', '3', '2']);
    expect((await access.page(async () => new Map())).people[1]).toEqual({ discordId: '3', name: 'Sam', playerId: null, owner: false, roleIds: ['60000', '50000'] });
    expect(await access.save({ '50000': ['players', 'warn'] })).toEqual(['Helpers: +warn', 'Mods: -ban']);
  });

  it('remembers who is staff over a restart, but lets them in only once the bot spoke', async () => {
    const { access, start } = await open();
    await access.save({ '50000': ['clans'] });
    const said = { roles: [{ id: '50000', name: 'Mods', color: '' }], members: { '20000': ['50000'] } };
    await access.hear(said);
    const again = await start();
    expect(again.isStaff('20000')).toBe(true);
    expect(again.roleOf('20000')?.name).toBe('Mods');
    expect(again.of('20000')).toEqual([]);
    await again.hear(said);
    expect(again.of('20000')).toEqual(['clans']);
  });

  it('never gives the owner right to a role', () => {
    expect(accessRulesSchema.safeParse({ '50000': ['owner'] }).success).toBe(false);
    expect(ACCESS_PRESETS.admin).not.toContain('setRank');
    expect(accessRulesSchema.parse({ '50000': ['ban'] })).toEqual({ '50000': ['players', 'ban'] });
  });
});

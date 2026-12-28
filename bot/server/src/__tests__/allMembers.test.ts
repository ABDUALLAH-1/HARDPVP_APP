import type { Guild } from 'discord.js';
import { describe, expect, it } from 'vitest';
import { allMembers } from '../services/allMembers.js';

function guildOf(id: string, fetch: () => Promise<void>) {
  const cache = new Map<string, unknown>();
  return { guild: { id, memberCount: 2, members: { cache, fetch } } as unknown as Guild, cache };
}

describe('allMembers', () => {
  it('asks Discord once for everybody who waits, and not again once they are known', async () => {
    let asked = 0;
    let answer = () => {};
    const { guild, cache } = guildOf('one', () => {
      asked += 1;
      return new Promise((resolve) => (answer = resolve));
    });
    const both = Promise.all([allMembers(guild), allMembers(guild)]);
    cache.set('a', {}).set('b', {});
    answer();
    await both;
    await allMembers(guild);
    expect(asked).toBe(1);
  });

  it('asks again after a refusal', async () => {
    let asked = 0;
    const { guild } = guildOf('two', async () => {
      asked += 1;
      if (asked === 1) throw new Error('refused');
    });
    await expect(allMembers(guild)).rejects.toThrow('refused');
    await allMembers(guild);
    expect(asked).toBe(2);
  });
});

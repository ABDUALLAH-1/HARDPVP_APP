import { describe, expect, it } from 'vitest';
import { UserError } from '../src/services/errors.ts';
import { ProfileCodes } from '../src/services/profile-codes.ts';
import { Clock } from './clock.ts';

function setup() {
  const clock = new Clock();
  const taken = new Set<string>();
  const about = new Map<string, string>();
  const accounts = [
    { id: '1', username: 'Alpha', displayName: 'The first' },
    { id: '2', username: 'Beta', displayName: 'Beta' },
  ];
  const codes = new ProfileCodes({
    now: clock.now,
    find: async (name) => {
      const found = accounts.find((a) => a.username.toLowerCase() === name.toLowerCase());
      if (!found) throw new UserError('roblox_missing', 'There is no Roblox account with that username.', 404);
      return found;
    },
    about: async (id) => about.get(id) ?? '',
    isTaken: async (id) => taken.has(id),
  });
  return { clock, codes, taken, about };
}

describe('words on the Roblox profile', () => {
  it('proves the account they are on', async () => {
    const { codes, about } = setup();
    const { words, ...rest } = await codes.begin('me', 'alpha');
    expect(rest).toEqual({ robloxId: '1', username: 'Alpha' });
    expect(words).toMatch(/^[a-z]+( [a-z]+){3}$/);
    // People keep what they had, and phones change capitals and add line breaks.
    about.set('1', `ER:LC player since 2021!\n${words.toUpperCase().replace(' ', '\n')}. Bye`);
    expect(await codes.finish('me')).toEqual({ id: '1', username: 'Alpha', displayName: 'The first' });
    await expect(codes.finish('me')).rejects.toThrow('expired');
  });

  it('says what is missing and lets the player check again', async () => {
    const { codes, about } = setup();
    const { words } = await codes.begin('me', 'Alpha');
    await expect(codes.finish('me')).rejects.toThrow('is empty');
    about.set('1', words.split(' ').slice(1).join(' '));
    await expect(codes.finish('me')).rejects.toThrow('not on the profile');
    about.set('1', words);
    expect((await codes.finish('me')).id).toBe('1');
  });

  it('is worthless to anyone else', async () => {
    const { codes, about } = setup();
    about.set('1', (await codes.begin('me', 'Alpha')).words);
    await expect(codes.finish('thief')).rejects.toThrow('expired');
    await codes.begin('thief', 'Alpha');
    await expect(codes.finish('thief')).rejects.toThrow('not on the profile');
  });

  it('keeps the words until others are asked for or half an hour has passed', async () => {
    const { clock, codes, about } = setup();
    const { words } = await codes.begin('me', 'Alpha');
    expect((await codes.begin('me', 'Alpha')).words).toBe(words);
    expect((await codes.begin('me', 'Beta')).words).not.toBe(words);
    const other = (await codes.begin('me', 'Alpha', true)).words;
    expect(other).not.toBe(words);
    about.set('1', other);
    clock.time += 31 * 60_000;
    await expect(codes.finish('me')).rejects.toThrow('expired');
  });

  it('stops asking Roblox after too many checks', async () => {
    const { codes } = setup();
    await codes.begin('me', 'Alpha');
    for (let i = 0; i < 20; i++) await expect(codes.finish('me')).rejects.toThrow('is empty');
    await expect(codes.finish('me')).rejects.toThrow('too many checks');
    await expect(codes.finish('me')).rejects.toThrow('expired');
  });

  it('refuses unknown and taken accounts at once', async () => {
    const { codes, taken } = setup();
    await expect(codes.begin('me', 'Nobody')).rejects.toThrow('no Roblox account');
    taken.add('1');
    await expect(codes.begin('me', 'Alpha')).rejects.toThrow('already linked');
  });
});

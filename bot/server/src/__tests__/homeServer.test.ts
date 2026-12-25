import type { Client } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import { leaveIfStranger, leaveStrangers } from '../bot/homeServer.js';

const HOME = '100000000000000001';
const guild = (id: string) => ({ id, name: id, leave: vi.fn(async () => undefined) });
const clientIn = (...guilds: ReturnType<typeof guild>[]) =>
  ({ guilds: { cache: new Map(guilds.map((g) => [g.id, g])) } }) as unknown as Client;

describe('the one server of the bot', () => {
  it('leaves any other server and stays in its own', async () => {
    const home = guild(HOME);
    const other = guild('100000000000000002');
    await leaveStrangers(clientIn(home, other), HOME);
    expect(other.leave).toHaveBeenCalledOnce();
    expect(home.leave).not.toHaveBeenCalled();
  });

  it('leaves nothing when the id in the settings is wrong or missing', async () => {
    const real = guild(HOME);
    await leaveStrangers(clientIn(real), '999999999999999999');
    await leaveStrangers(clientIn(real), '');
    expect(await leaveIfStranger(real as never, '')).toBe(false);
    expect(real.leave).not.toHaveBeenCalled();
  });
});

/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for Discord objects */
import { Status } from 'discord.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let sent: any[] = [];
let watched: string[] = [];
let tellRoles: (client: any) => Promise<void>;

const member = (id: string, bot = false) => [id, { id, displayName: `Name ${id}`, user: { bot } }] as const;
const role = (id: string, name: string, position: number, members: Array<readonly [string, object]> = []) =>
  [id, { id, name, position, managed: false, hexColor: '#ff0000', members: new Map(members) }] as const;
const fetchMembers = vi.fn(async () => undefined);
const client = (status = Status.Ready) => ({
  isReady: () => true,
  ws: { status },
  guilds: {
    cache: new Map([
      [
        '1',
        {
          id: '1',
          memberCount: 3,
          members: { cache: new Map([member('10')]), fetch: fetchMembers },
          roles: {
            cache: new Map([
              role('1', '@everyone', 0, [member('10'), member('11')]),
              role('2', 'Mods', 5, [member('10'), member('12', true)]),
              role('3', 'Players', 1, [member('11')]),
              role('4', 'Boss', 9, [member('10')]),
            ]),
          },
        },
      ],
    ]),
  },
});

beforeEach(async () => {
  vi.resetModules();
  fetchMembers.mockClear();
  sent = [];
  watched = ['2', '4'];
  vi.stubEnv('GAME_URL', 'http://game.test');
  vi.stubEnv('GAME_KEY', 'secret');
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe('http://game.test/bot/roles');
    sent.push(JSON.parse(String(init.body)));
    return Response.json({ watched });
  });
  ({ tellRoles } = await import('../services/staffRoles.js'));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('names every role, and only the members of roles that give access', async () => {
  await tellRoles(client());
  expect(sent[0].roles.map((r: any) => r.name)).toEqual(['Boss', 'Mods', 'Players']);
  expect(sent[0].members).toEqual({});
  // Asked for just now, so they follow at once.
  expect(sent[1].members).toEqual({ '10': ['2', '4'] });
  expect(sent[1].names).toEqual({ '10': 'Name 10' });
  await tellRoles(client());
  expect(sent).toHaveLength(3);
  expect(fetchMembers).toHaveBeenCalledTimes(1);
});

it('says nothing while Discord is out of reach or its members are unknown', async () => {
  await tellRoles(client(Status.Reconnecting));
  fetchMembers.mockRejectedValueOnce(new Error('too slow'));
  await expect(tellRoles(client())).rejects.toThrow('too slow');
  expect(sent).toEqual([]);
});

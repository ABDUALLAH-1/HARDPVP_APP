/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for Discord objects */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Collection } from 'discord.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let records: Array<{ guildId: string; userId: string; roleId: string }> = [];
let answers: any[] = [];
const asked: any[] = [];
const same = (a: any, b: any) => a.userId === b.userId && a.roleId === b.roleId;
vi.mock('../services/guildConfigCache.js', () => ({ getGuildConfig: async () => ({ core: { language: 'en' } }) }));
vi.mock('../services/allMembers.js', () => ({ allMembers: async () => undefined }));
vi.mock('../services/game.js', () => ({
  askDesk: async (body: any) => {
    asked.push(body);
    return answers.shift() ?? null;
  },
}));
vi.mock('../db/models/Desk.js', () => ({
  GivenRoleModel: {
    find: () => ({ lean: async () => [...records] }),
    updateOne: async (r: any) => void (records.some((o) => same(o, r)) || records.push(r)),
    deleteOne: async (r: any) => void (records = records.filter((o) => !same(o, r))),
  },
}));

const { SENTENCES, describePost, carryOut } = await import('../services/desk.js');
const cfg = { core: { language: 'en' } } as any;

const role = (id: string, position: number, admin = false) => ({
  id,
  name: id,
  position,
  managed: false,
  permissions: { has: () => admin },
});
function world() {
  const sent: any[] = [];
  const roles = new Collection(
    [role('low', 1), role('mid', 2), role('boss', 3, true), role('above', 20), role('shift', 4)].map((r) => [r.id, r])
  );
  const member = (id: string, has: string[]) => {
    const cache = new Collection(has.map((r) => [r, roles.get(r)!]));
    return {
      id,
      guild: null as any,
      roles: {
        cache,
        add: vi.fn(async (r: string) => void cache.set(r, roles.get(r)!)),
        remove: vi.fn(async (r: string | string[]) => [r].flat().forEach((one) => cache.delete(one))),
      },
    };
  };
  const members = new Collection([member('1', ['low']), member('2', ['shift'])].map((m) => [m.id, m]));
  const guild: any = {
    id: 'g',
    roles: { cache: roles },
    members: {
      cache: members,
      fetch: async (id: string) => members.get(id),
      me: { roles: { highest: { position: 10 } }, permissions: { has: () => true } },
    },
  };
  members.forEach((m) => (m.guild = guild));
  const channel = {
    id: 'c',
    name: 'log',
    guild,
    isDMBased: () => false,
    isThread: () => false,
    isSendable: () => true,
    send: async (m: any) => void sent.push(m),
  };
  const client: any = {
    isReady: () => true,
    channels: { cache: new Collection([['c', channel]]) },
    guilds: { cache: new Collection([['g', guild]]) },
  };
  const has = (id: string) => [...members.get(id)!.roles.cache.keys()].sort();
  return { client, sent, has };
}
const answer = (part: object) => ({ posts: [], moves: [], roles: null, ...part });

beforeEach(() => {
  records = [];
  answers = [];
  asked.length = 0;
});

describe('the desk', () => {
  it('has words for everything the backend can ask for', () => {
    const file = path.resolve(import.meta.dirname, '../../../../packages/shared/src/server-care.ts');
    const list = /DESK_TEXTS = \[([^\]]*)\]/.exec(readFileSync(file, 'utf8'))![1]!;
    expect(Object.keys(SENTENCES).sort()).toEqual([...list.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort());
  });

  it('writes names as they are, says how long, and shows the evidence', () => {
    const { body } = describePost(cfg, 'ban', {
      who: '**x**',
      by: 'Mod',
      reason: '@everyone',
      until: '',
      evidence: 'https://a.test/1\njavascript:no',
    })!;
    expect(body).toBe('**Mod** banned **\\*\\*x\\*\\***.\nReason: \\@everyone\nFor good\nhttps://a.test/1');
    expect(describePost(cfg, 'infraction', { who: 'a', by: 'b', kind: 'strike', reason: 'c' })!.body).toContain(
      ': Strike'
    );
    expect(describePost(cfg, 'something new', {})).toBeNull();
  });

  it('puts lines of one sort together, pings nobody, and then says what it did', async () => {
    const { client, sent } = world();
    const kill = (id: number) => ({ id, channel: 'c', text: 'kill', data: { who: 'a', victim: `v${id}` } });
    answers = [answer({ posts: [kill(5), kill(6), { id: 7, channel: 'gone', text: 'kill', data: {} }] }), answer({})];
    await carryOut(client);
    await carryOut(client);
    expect(sent).toHaveLength(1);
    expect(sent[0].embeds[0].data.description).toBe('**a** killed **v5**\n**a** killed **v6**');
    expect(sent[0].allowedMentions).toEqual({ parse: [] });
    expect(asked.at(-1)).toEqual({ channels: [{ id: 'c', name: 'log' }], got: 7 });
  });

  it('moves a Staff Rank, but never gives one that is not safe', async () => {
    const { client, has } = world();
    answers = [answer({ moves: [{ id: 8, discordId: '1', give: 'mid', take: ['low'] }] })];
    await carryOut(client);
    expect(has('1')).toEqual(['mid']);
    answers = [answer({ moves: [{ id: 9, discordId: '1', give: 'boss', take: [] }] })];
    await carryOut(client);
    answers = [answer({ moves: [{ id: 10, discordId: '1', give: 'above', take: [] }] })];
    await carryOut(client);
    expect(has('1')).toEqual(['mid']);
  });

  it('gives roles for a while and only takes back its own', async () => {
    const { client, has } = world();
    answers = [answer({ roles: { shift: ['1', '2'] } })];
    await carryOut(client);
    expect(has('1')).toEqual(['low', 'shift']);
    // While the game is silent nobody loses anything.
    answers = [answer({ roles: null })];
    await carryOut(client);
    expect(has('1')).toEqual(['low', 'shift']);
    answers = [answer({ roles: { shift: [] } })];
    await carryOut(client);
    expect(has('1')).toEqual(['low']);
    // They had it before, by hand.
    expect(has('2')).toEqual(['shift']);
    expect(records).toEqual([]);
  });
});

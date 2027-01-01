/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for Discord and the database */
import { PermissionsBitField } from 'discord.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ cfg: null as any, members: new Set<string>(), job: null as any }));
const lean = (value: () => any) => ({ lean: async () => structuredClone(value()) });
vi.mock('../services/guildConfigCache.js', () => ({ getGuildConfig: async () => db.cfg }));
vi.mock('../services/usageLogService.js', () => ({ recordUsageLog: async () => undefined }));
vi.mock('../db/models/Community.js', () => ({
  BroadcastMemberModel: {
    find: () => lean(() => [...db.members].map((userId) => ({ userId }))),
    countDocuments: async () => db.members.size,
    exists: async (q: any) => db.members.has(q.userId),
    deleteOne: async (q: any) => ({ deletedCount: db.members.delete(q.userId) ? 1 : 0 }),
  },
  BroadcastModel: {
    findOne: (q: any) => lean(() => (db.job && (!q.status || q.status === db.job.status) ? db.job : null)),
    updateOne: async (q: any, u: any) => {
      if (q.status && q.status !== db.job.status) return { modifiedCount: 0 };
      if (u.$pull) {
        if (!db.job.pending.includes(q.pending)) return { modifiedCount: 0 };
        db.job.pending = db.job.pending.filter((id: string) => id !== u.$pull.pending);
      }
      for (const [key, n] of Object.entries(u.$inc ?? {})) db.job[key] += n as number;
      Object.assign(db.job, u.$set);
      return { modifiedCount: 1 };
    },
    findOneAndUpdate: (_q: any, u: any) => lean(() => Object.assign(db.job, u.$set)),
  },
}));

const { defaultSections, withDefaultSections } = await import('../db/models/GuildConfig.js');
const { recipients, sendBroadcasts, broadcastPanel } = await import('../services/broadcast.js');

const dms: Array<[string, string]> = [];
const refusing = new Map<string, number>();
const person = (id: string, permissions = 0n): any => ({
  id,
  guild,
  user: { bot: false, username: id },
  roles: { cache: new Set() },
  permissions: new PermissionsBitField(permissions),
  send: async (m: any) => {
    const code = refusing.get(id);
    if (code) throw Object.assign(new Error('refused'), { code });
    dms.push([id, typeof m === 'string' ? m : m.content]);
    return {};
  },
});
let intents = true;
const cache = new Map<string, any>();
const presences = new Map<string, any>();
const guild: any = {
  id: 'g',
  name: 'HARDPVP',
  ownerId: 'owner',
  get memberCount() {
    return cache.size;
  },
  members: { cache, fetch: async (id: string) => cache.get(id) ?? Promise.reject(new Error('gone')) },
  presences: { cache: presences },
  client: { options: { intents: { has: () => intents } } },
};
const client: any = { guilds: { cache: new Map([['g', guild]]) } };
const job = (pending: string[]) => ({
  _id: 'j',
  authorId: 'boss',
  text: 'Match night',
  status: 'sending',
  pending: [...pending],
  total: pending.length,
  sent: 0,
  failed: 0,
});

beforeEach(() => {
  db.cfg = structuredClone(defaultSections());
  db.cfg.core.language = 'en';
  db.job = null;
  db.members = new Set();
  dms.length = 0;
  refusing.clear();
  cache.clear();
  presences.clear();
  intents = true;
  cache.set('boss', person('boss', PermissionsBitField.Flags.Administrator));
});

const join = (...ids: string[]) =>
  ids.forEach((id) => {
    cache.set(id, person(id));
    db.members.add(id);
  });

describe('who a broadcast reaches', () => {
  it('only members who signed up, by whether they are online', async () => {
    join('a', 'b', 'c');
    cache.set('stranger', person('stranger'));
    db.members.add('left');
    presences.set('a', { status: 'idle' });
    presences.set('stranger', { status: 'online' });
    presences.set('c', { status: 'offline' });
    expect(await recipients(guild, 'all')).toEqual(['a', 'b', 'c']);
    expect(await recipients(guild, 'online')).toEqual(['a']);
    expect(await recipients(guild, 'offline')).toEqual(['b', 'c']);
  });
});

describe('the panel', () => {
  it('is for staff only', async () => {
    expect((await broadcastPanel(person('a'), db.cfg)).content).toBe('Only staff can do this.');
  });

  it('offers online and offline only when Discord tells who is online', async () => {
    const disabled = async () =>
      (await broadcastPanel(cache.get('boss'), db.cfg)).components![0]!.components.map((b) => !!b.data.disabled);
    expect(await disabled()).toEqual([false, false, false]);
    intents = false;
    expect(await disabled()).toEqual([false, true, true]);
  });
});

describe('sending', () => {
  it('goes out a few at a time, once each, and tells the author at the end', async () => {
    const ids = Array.from({ length: 12 }, (_, i) => `m${i}`);
    join(...ids);
    db.job = job(ids);
    await sendBroadcasts(client);
    expect(dms).toHaveLength(10);
    expect(dms[0]![1]).toContain('Match night');
    await sendBroadcasts(client);
    await sendBroadcasts(client);
    expect(dms.filter(([id]) => id !== 'boss').map(([id]) => id)).toEqual(ids);
    expect(db.job.status).toBe('done');
    expect(dms.at(-1)).toEqual(['boss', 'Your broadcast ended. Sent: **12**. Not delivered: **0**.']);
  });

  it('skips who stopped, and forgets who has closed DMs', async () => {
    join('a', 'b', 'c');
    db.job = job(['a', 'b', 'c']);
    db.members.delete('a');
    refusing.set('b', 50007);
    await sendBroadcasts(client);
    expect(dms.filter(([id]) => id !== 'boss').map(([id]) => id)).toEqual(['c']);
    expect([...db.members]).toEqual(['c']);
    expect(db.job).toMatchObject({ sent: 1, failed: 1 });
  });

  it('stops at once when Discord says the bot sends too much', async () => {
    join('a', 'b');
    db.job = job(['a', 'b']);
    refusing.set('a', 20026);
    await sendBroadcasts(client);
    expect(db.job.status).toBe('stopped');
    expect(dms.map(([id]) => id)).toEqual(['boss']);
    expect([...db.members]).toEqual(['a', 'b']);
  });
});

describe('a server saved before the Plugin existed', () => {
  it('has it on, and keeps what it turned off', () => {
    const saved = { enabledPlugins: { status: false } } as any;
    expect(withDefaultSections(saved).enabledPlugins).toMatchObject({ broadcast: true, status: false });
  });
});

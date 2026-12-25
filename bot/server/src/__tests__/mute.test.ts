import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ tasks: [] as Array<{ kind: string }>, cases: 0 }));
vi.mock('../db/models/System.js', async (orig) => ({
  ...(await orig<object>()),
  ScheduledTaskModel: { create: async (t: { kind: string }) => void db.tasks.push(t) },
}));
vi.mock('../services/caseService.js', async (orig) => ({
  ...(await orig<object>()),
  createModCase: async () => ({ caseNumber: ++db.cases }),
}));
vi.mock('../services/quarantineService.js', async (orig) => ({
  ...(await orig<object>()),
  isQuarantined: async () => false,
}));
vi.mock('../services/punishmentService.js', async (orig) => ({
  ...(await orig<object>()),
  punishForPoints: async () => undefined,
}));

const { executeModerationCommand } = await import('../bot/commands/moderation.js');
const { defaultSections } = await import('../db/models/GuildConfig.js');

const TARGET = '222222222222222222';
const DAY = 86_400_000;

beforeEach(() => {
  db.tasks.length = 0;
  db.cases = 0;
});

async function mute(duration: string, mutedRoleId?: string, refuse = false) {
  const sections = defaultSections() as unknown as { core: object; moderation: object };
  const config = {
    ...sections,
    core: { ...sections.core, language: 'en' },
    moderation: { ...sections.moderation, useTimeoutsForMute: true, mutedRoleId, dmOnModAction: false },
  };
  const act = async () => {
    if (refuse) throw new Error('Missing Permissions');
  };
  const timeout = vi.fn<(ms: number, reason: string) => Promise<void>>(act);
  const add = vi.fn<(role: string, reason: string) => Promise<void>>(act);
  const target = {
    id: TARGET,
    moderatable: true,
    manageable: true,
    timeout,
    send: async () => null,
    roles: { highest: { position: 1 }, cache: new Map(), add },
    user: { username: 'x', send: async () => null },
  };
  const guild = {
    id: '1',
    ownerId: '9',
    name: 'g',
    client: { user: { id: '8' } },
    channels: { cache: new Map(), fetch: async () => null },
    roles: { cache: new Map(mutedRoleId ? [[mutedRoleId, {}]] : []) },
    members: { me: { roles: { highest: { position: 5 } } }, fetch: async () => target },
  };
  const replies: Array<string | { content: string }> = [];
  await executeModerationCommand({
    commandName: 'mute',
    args: [TARGET, duration],
    rawArgs: `${TARGET} ${duration}`,
    guild,
    member: { id: '3', guild, client: guild.client, roles: { highest: { position: 3 } } },
    authorId: '3',
    channelId: 'c',
    config,
    reply: async (p: string | { content: string }) => void replies.push(p),
  } as never);
  const [first] = replies;
  return { said: typeof first === 'string' ? first : first?.content, timeout, add };
}

describe('mute', () => {
  it('uses a timeout for what a timeout can hold', async () => {
    const { said, timeout, add } = await mute('28d', '5');
    expect(said).toMatch(/^Muted/);
    expect(timeout.mock.calls[0][0]).toBe(28 * DAY);
    expect(add).not.toHaveBeenCalled();
    expect(db.tasks).toEqual([]);
  });

  it('uses the muted role for longer, and ends it', async () => {
    const { said, timeout, add } = await mute('30d', '5');
    expect(said).toMatch(/^Muted/);
    expect(add.mock.calls[0][0]).toBe('5');
    expect(timeout).not.toHaveBeenCalled();
    expect(db.tasks.map((t) => t.kind)).toEqual(['temp_mute_expire']);
  });

  it('says no when nobody was muted', async () => {
    expect((await mute('30d')).said).toMatch(/28 days at most/);
    expect((await mute('1h', undefined, true)).said).toMatch(/cannot mute this member/);
    expect(db.cases).toBe(0);
  });
});

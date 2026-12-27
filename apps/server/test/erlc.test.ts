import { toMapPosition, toWorldPosition } from '@hardpvp/shared';
import { describe, expect, it, vi } from 'vitest';
import { ErlcClient, ErlcError, parsePlayer, type KillLog } from '../src/erlc/client.ts';
import { CommandQueue, PRIORITY } from '../src/erlc/command-queue.ts';
import { refresh, refreshPlan, kick, teleportPlan } from '../src/erlc/commands.ts';
import { Poller } from '../src/erlc/poller.ts';
import { SimWorld, type SimOptions } from '../src/sim/world.ts';
import { Clock } from './clock.ts';

function setup(options: SimOptions = {}) {
  const clock = new Clock();
  const world = new SimWorld({ now: clock.now, ...options });
  const client = new ErlcClient({ baseUrl: 'http://sim', serverKey: 'k', fetch: world.fetch, now: clock.now });
  const queue = new CommandQueue({ send: (c) => client.command(c), now: clock.now });
  return { clock, world, client, queue };
}
const cmd = (command: string, priority: number = PRIORITY.round, owner?: string) => ({
  command,
  label: command,
  priority,
  ...(owner ? { owner } : {}),
});

describe('reading ER:LC', () => {
  it('splits players into name and id', () => {
    expect(parsePlayer('Shawnyg:123')).toEqual({ id: '123', name: 'Shawnyg' });
    expect(parsePlayer('Remote Server')).toBeNull();
  });

  it('reports refusals, empty servers and rate limits differently', async () => {
    const { world, client } = setup();
    await expect(client.command(':h hi')).rejects.toMatchObject({ kind: 'empty' });
    world.join('1', 'Alpha');
    await client.command(':h hi');
    await expect(client.command(':h hi')).rejects.toMatchObject({ kind: 'rate', retryAfterMs: 5_000 });
  });

  it('survives an answer that is not JSON', async () => {
    const client = new ErlcClient({
      baseUrl: 'http://x',
      serverKey: 'k',
      fetch: async () => new Response('<html>Bad gateway</html>', { status: 502 }),
    });
    await expect(client.snapshot()).rejects.toMatchObject({ kind: 'upstream' });
  });
});

describe('command queue', () => {
  it('never breaks the five second limit and keeps match commands first', async () => {
    const { clock, world, queue } = setup();
    world.join('1', 'Alpha');
    queue.add(cmd(':kick Zed no app', PRIORITY.kick), cmd(':refresh Alpha'), cmd(':h later', PRIORITY.notice));
    await clock.run(1_000, () => queue.tick());
    queue.add(cmd(':refresh Alpha,Beta'));
    await clock.run(30_000, () => queue.tick());
    expect(world.commands.every((c) => c.ok)).toBe(true);
    expect(world.commands.map((c) => c.command)).toEqual([
      ':refresh Alpha',
      ':refresh Alpha,Beta',
      ':kick Zed no app',
      ':h later',
    ]);
    const gaps = world.commands.slice(1).map((c, i) => c.at - world.commands[i]!.at);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(5_000);
  });

  it('knows when a command will go out', async () => {
    const { clock, world, queue } = setup();
    world.join('1', 'Alpha');
    const [, last] = queue.add(cmd(':refresh A1x'), cmd(':refresh B1x'), cmd(':refresh C1x')).slice(1);
    const promised = queue.expectedAt(last!);
    await clock.run(20_000, () => queue.tick());
    expect(Math.abs(last!.sentAt! - promised)).toBeLessThanOrEqual(300);
  });

  it('joins refreshes of different matches into one command', async () => {
    const { clock, world, queue } = setup();
    for (const [i, name] of ['Alpha', 'Beta', 'Gamma'].entries()) world.join(String(i), name);
    const refreshes = (names: string[], owner: string) => ({
      ...cmd(refreshPlan(names, true)[0]!, PRIORITY.round, owner),
      group: { kind: 'refresh', names, build: refresh },
    });
    const [, move, second] = queue.add(
      refreshes(['Alpha'], 'm1'),
      cmd(':tpc Alpha 0.1,0.1', PRIORITY.round, 'm1'),
      refreshes(['Beta', 'Gamma'], 'm2'),
    );
    expect(queue.expectedAt(second!)).toBeLessThan(queue.expectedAt(move!));
    await clock.run(20_000, () => queue.tick());
    expect(world.commands.map((c) => c.command)).toEqual([':refresh Alpha,Beta,Gamma', ':tpc Alpha 0.1,0.1']);
    expect([move!.state, second!.state]).toEqual(['sent', 'sent']);
  });

  it('sends joined refreshes one by one when the joined one is refused', async () => {
    const clock = new Clock();
    const sent: string[] = [];
    const queue = new CommandQueue({
      now: clock.now,
      send: async (c) => {
        sent.push(c);
        if (c.includes('Gone')) throw new ErlcError('refused', 'No such player');
        return 'Success';
      },
    });
    const group = (names: string[]) => ({ ...cmd(refresh(names)), group: { kind: 'refresh', names, build: refresh } });
    const [good, bad] = queue.add(group(['Alpha']), group(['Gone']));
    await clock.run(20_000, () => queue.tick());
    expect(sent).toEqual([':refresh Alpha,Gone', ':refresh Alpha', ':refresh Gone']);
    expect([good!.state, bad!.state]).toEqual(['sent', 'failed']);
  });

  it('waits as long as ER:LC asks and then sends the same command', async () => {
    const { clock, world, client, queue } = setup();
    world.join('1', 'Alpha');
    await client.command(':h someone else used the slot');
    const [job] = queue.add(cmd(':refresh Alpha'));
    await clock.run(12_000, () => queue.tick());
    expect(job!.state).toBe('sent');
    expect(world.commands.filter((c) => !c.ok)).toHaveLength(1);
  });

  it('retries lost commands but gives up on refused ones', async () => {
    const clock = new Clock();
    const send = vi
      .fn<(c: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('socket closed'))
      .mockResolvedValue('Success');
    const queue = new CommandQueue({ send, now: clock.now });
    const [ok] = queue.add(cmd(':refresh Alpha'));
    await clock.run(11_000, () => queue.tick());
    expect(ok!.state).toBe('sent');
    expect(send).toHaveBeenCalledTimes(2);
    const [once] = queue.add({ ...cmd(':h hello'), retryable: false });
    send.mockRejectedValueOnce(new Error('socket closed'));
    await clock.run(11_000, () => queue.tick());
    expect(once!.state).toBe('failed');
  });

  it('drops what a cancelled match still had waiting', async () => {
    const { clock, world, queue } = setup();
    world.join('1', 'Alpha');
    queue.add(cmd(':refresh A1x', 0, 'm1'), cmd(':refresh B1x', 0, 'm2'), cmd(':refresh C1x', 0, 'm1'));
    queue.cancel('m1');
    await clock.run(12_000, () => queue.tick());
    expect(world.commands.map((c) => c.command)).toEqual([':refresh B1x']);
  });
});

describe('command text', () => {
  const ground = { kind: 'map', x: 0.25, y: 0.75 } as const;
  it('lands on the reported spot with either form of :tpc', () => {
    const spot = { x: 1695.2, z: 3500 };
    for (const to of [toMapPosition(spot, 5355)!, toWorldPosition(spot, 56)]) {
      const world = new SimWorld({ commandEveryMs: 0 });
      const player = world.join('1', 'Alpha');
      world.handle('POST', '/v2/server/command', JSON.stringify({ command: teleportPlan([{ name: 'Alpha', to }], true)[0] }));
      expect(Math.hypot(player.x - spot.x, player.z - spot.z)).toBeLessThan(0.2);
    }
  });

  it('uses one command when several players can be named', () => {
    expect(refreshPlan(['Alpha', 'Beta_1'], true)).toEqual([':refresh Alpha,Beta_1']);
    expect(refreshPlan(['Alpha', 'Beta_1'], false)).toHaveLength(2);
    expect(refreshPlan([], true)).toEqual([]);
    const travellers = [
      { name: 'Alpha', to: ground },
      { name: 'Beta_1', to: { kind: 'world', x: 1, y: 60, z: -5 } as const },
    ];
    expect(teleportPlan(travellers, true)).toEqual([':tpc Alpha,Beta_1 0.25,0.75']);
    expect(teleportPlan(travellers, false)).toEqual([':tpc Alpha 0.25,0.75', ':tpc Beta_1 1,60,-5']);
  });
  it('refuses a name that could smuggle in a second command', () => {
    expect(() => kick('Bob\n:shutdown', 'x')).toThrow();
    expect(kick('Bob', 'line one\n:shutdown')).toBe(':kick Bob line one :shutdown');
  });
});

describe('polling', () => {
  function polling(options: SimOptions = {}, wanted = 2_000) {
    const base = setup(options);
    const kills: KillLog[] = [];
    const poller = new Poller({
      client: base.client,
      now: base.clock.now,
      wantedEvery: () => wanted,
      onSnapshot: (_, fresh) => kills.push(...fresh),
    });
    return { ...base, kills, poller };
  }

  it('reports each kill once and ignores the ones from before it started', async () => {
    const { clock, world, poller, kills } = polling();
    world.join('1', 'Alpha');
    world.join('2', 'Beta');
    world.kill('1', '2');
    await clock.run(10_000, () => poller.tick());
    expect(kills).toHaveLength(0);
    world.kill('2', '1');
    await clock.run(10_000, () => poller.tick());
    expect(kills.map((k) => k.killer.name)).toEqual(['Beta']);
  });

  it('treats a server that shut down as empty and keeps looking for players', async () => {
    const { clock, world, poller } = polling();
    world.join('1', 'Alpha');
    await clock.run(5_000, () => poller.tick());
    world.leave('1');
    world.offline = true;
    await clock.run(60_000, () => poller.tick());
    expect(poller.latest).toMatchObject({ players: [], currentPlayers: 0, joinKey: 'HARDPVP' });
    world.offline = false;
    world.join('1', 'Alpha');
    await clock.run(3_000, () => poller.tick());
    expect(poller.latest!.players).toHaveLength(1);
  });

  it('slows down to fit a small allowance instead of getting blocked', async () => {
    const { clock, poller, client } = polling({ readsPerWindow: 3, readWindowMs: 10_000 }, 500);
    const errors: string[] = [];
    const spy = vi.spyOn(client, 'snapshot');
    await clock.run(60_000, () => {
      poller.tick();
      if (poller.lastError) errors.push(poller.lastError.kind);
    });
    expect(errors).toEqual([]);
    expect(spy.mock.calls.length).toBeGreaterThan(10);
  });

  it('stops hammering when the key is rejected', async () => {
    const clock = new Clock();
    const fetch = vi.fn(async () => Response.json({ code: 2002, message: 'Invalid server-key' }, { status: 403 }));
    const client = new ErlcClient({ baseUrl: 'http://x', serverKey: 'k', fetch, now: clock.now });
    const poller = new Poller({ client, now: clock.now, wantedEvery: () => 2_000, onSnapshot: () => {} });
    await clock.run(120_000, () => poller.tick());
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(poller.lastError?.kind).toBe('auth');
  });
});

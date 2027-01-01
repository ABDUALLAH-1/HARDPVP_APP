import { defaultSettings, toPoint, type Arena, type Mode, type PlayerCard, type Settings } from '@hardpvp/shared';
import { rankOf } from '@hardpvp/shared';
import { describe, expect, it } from 'vitest';
import { Director } from '../src/engine/director.ts';
import type { Match } from '../src/engine/match.ts';
import { matchCost, Matchmaker } from '../src/engine/matchmaker.ts';
import { ErlcClient } from '../src/erlc/client.ts';
import { CommandQueue } from '../src/erlc/command-queue.ts';
import { Poller } from '../src/erlc/poller.ts';
import { SimWorld, type SimOptions } from '../src/sim/world.ts';
import { Clock } from './clock.ts';

const arena = (id: string, x: number, y: number): Arena => ({
  id,
  name: `Arena ${id}`,
  imageUrl: '',
  modes: ['1v1', '2v2', '3v3'],
  enabled: true,
  boundary: null, apart: false, switchEvery: 0, radius: 150,
  spawns: [
    [0, 1, 2].map((i) => ({ kind: 'map' as const, x: x - 0.01, y: y + i * 0.002 })),
    [0, 1, 2].map((i) => ({ kind: 'map' as const, x: x + 0.01, y: y + i * 0.002 })),
  ],
});
const card = (id: string): PlayerCard => {
  const rank = rankOf({ bars: 13, played: 0 });
  return { id, number: Number(id), name: `Player${id}`, discordName: `P${id}`, avatarUrl: '', bodyUrl: '', ranks: { solo: rank, team: rank }, clan: null };
};

function game(players: number, sim: SimOptions = {}, change: Partial<Settings> = {}, places: Partial<Arena> = {}) {
  const clock = new Clock();
  const world = new SimWorld({ now: clock.now, ...sim });
  const settings: Settings = { ...defaultSettings(), multiTarget: true, hub: { kind: 'map', x: 0.5, y: 0.5 }, ...change };
  const client = new ErlcClient({ baseUrl: 'http://sim', serverKey: 'k', fetch: world.fetch, now: clock.now });
  const commands = new CommandQueue({ send: (c) => client.command(c), now: clock.now });
  const log = {
    finished: [] as { match: Match; winner: number | null; reason: string }[],
    forfeits: [] as string[],
    declined: [] as string[],
    alerts: [] as string[],
    gaveWay: [] as string[],
    street: 0,
    /** How many were alive each time players were told about a change. */
    changes: [] as number[],
  };
  let ids = 0;
  const director = new Director({
    now: clock.now,
    random: () => 0.4,
    newId: () => `m${++ids}`,
    commands,
    settings: () => settings,
    arenas: () => [arena('a', 0.2, 0.2), arena('b', 0.8, 0.2), arena('c', 0.2, 0.8), arena('d', 0.8, 0.8)].map((a) => ({ ...a, ...places })),
    canPlay: () => true,
    fighter: (playerId, team) => ({ playerId, robloxId: playerId, robloxName: `Player${playerId}`, card: card(playerId), team }),
    onQueueChange: () => {},
    onMatchChange: (match) => void log.changes.push(match.fighters.filter((f) => f.alive).length),
    onMatchGone: () => {},
    onFinish: (match, winner, reason) => log.finished.push({ match, winner, reason }),
    onDeclined: (list) => log.declined.push(...list),
    onForfeit: (_, fighter) => log.forfeits.push(fighter.playerId),
    onStreetKill: () => log.street++,
    onMatchKill: () => {},
    onAlert: (text) => log.alerts.push(text),
    onGaveWay: (match) => log.gaveWay.push(match.id),
  });
  const poller = new Poller({ client, now: clock.now, wantedEvery: () => 2_000, onSnapshot: (s, k) => director.onSnapshot(s, k) });
  const tick = () => {
    world.advance();
    poller.tick();
    director.tick();
    commands.tick();
  };
  const ids_ = Array.from({ length: players }, (_, i) => String(i + 1));
  for (const id of ids_) world.join(id, `Player${id}`);
  const join = (who: string[], modes: Mode[] = ['1v1'], ranked = true) =>
    director.queue.join({
      id: who.join('+'),
      playerIds: who,
      ratings: { solo: who.map(() => 1500), team: who.map(() => 1500) },
      met: { lately: new Set(), before: new Set() },
      modes,
      ranked,
      since: clock.now(),
      holding: false,
    });
  const wait = (done: () => boolean, limit?: number) => clock.until(done, tick, limit);
  const run = (ms: number) => clock.run(ms, tick);
  /** Everyone accepts and votes for the first Arena on offer. */
  const begin = async () => {
    await run(200);
    for (const m of director.liveMatches) for (const f of m.fighters) m.accept(f.playerId);
    for (const m of director.liveMatches) for (const f of m.fighters) m.vote(f.playerId, m.options[0]!.id);
    return [...director.matches.values()];
  };
  const live = (m: Match) => wait(() => m.phase === 'live' || m.over);
  const insideArena = (m: Match, id: string) => {
    const p = world.players.get(id)!;
    const f = m.byRoblox(id)!;
    const spot = toPoint(m.arena!.spawns[f.team][0]!, settings.mapSize);
    return Math.hypot(p.x - spot.x, p.z - spot.z) < 30;
  };
  return { clock, world, settings, commands, director, log, tick, join, wait, run, begin, live, insideArena };
}

describe('a 1v1 match', () => {
  it('goes from the queue to a best of 5 result', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    const gaps: number[] = [];
    for (const [killer, victim] of [['1', '2'], ['2', '1'], ['1', '2'], ['1', '2']] as const) {
      gaps.push(await g.live(match!));
      expect(match!.phase).toBe('live');
      expect(g.insideArena(match!, '1') && g.insideArena(match!, '2')).toBe(true);
      expect(g.world.players.get('1')!.health).toBe(100);
      g.world.hurt(killer, 60);
      await g.run(4_000);
      g.world.kill(killer, victim);
      const before = match!.rounds.length;
      await g.wait(() => match!.rounds.length > before);
    }
    expect(match!.score).toEqual([3, 1]);
    expect(g.log.finished).toMatchObject([{ winner: 0, reason: 'score' }]);
    expect(match!.fighter('1')).toMatchObject({ kills: 3, deaths: 1 });
    // A refresh and two teleports, five seconds apart, plus the landing time.
    for (const gap of gaps.slice(1)) expect(gap).toBeLessThan(13_500);
    expect(g.world.commands.every((c) => c.ok)).toBe(true);
    await g.run(8_000);
    const { x, z } = g.world.players.get('1')!;
    const hub = toPoint(g.settings.hub!, g.settings.mapSize);
    expect(Math.hypot(x - hub.x, z - hub.z)).toBeLessThan(5);
  });

  it('costs the same three commands when group commands do not work', async () => {
    const g = game(2, { multiTarget: false }, { multiTarget: false });
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    await g.live(match!);
    const used = g.world.commands.length;
    await g.run(3_000);
    g.world.kill('1', '2');
    await g.wait(() => match!.rounds.length === 1);
    await g.live(match!);
    expect(g.world.commands.length - used).toBe(3);
    expect(g.insideArena(match!, '2')).toBe(true);
  });

  it('keeps the countdown honest: it ends when the fight starts', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    await g.wait(() => match!.phase === 'transition');
    const promised = match!.endsAt!;
    expect(match!.blackoutAt!).toBeLessThanOrEqual(promised - 6_000);
    await g.live(match!);
    expect(match!.liveSince! - promised).toBeLessThan(700);
    const firstMove = g.world.commands.find((c) => c.command.startsWith(':tpc'))!;
    expect(firstMove.at).toBeGreaterThanOrEqual(match!.startedAt);
  });

  it('replays the round when both die in the same second', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    await g.live(match!);
    await g.run(3_000);
    g.world.trade('1', '2');
    await g.wait(() => match!.phase === 'transition');
    expect(match!.score).toEqual([0, 0]);
    expect(match!.round).toBe(1);
    await g.live(match!);
    expect(match!.fighters.every((f) => f.alive)).toBe(true);
  });

  it('notices a death that ER:LC never logs', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    await g.live(match!);
    await g.run(8_000);
    g.world.fall('2');
    await g.wait(() => match!.rounds.length === 1, 30_000);
    expect(match!.rounds[0]!.winner).toBe(match!.fighter('1')!.team);
  });

  describe('with a drawn boundary', () => {
    const drawn = [
      { x: 0.185, y: 0.19 },
      { x: 0.215, y: 0.19 },
      { x: 0.215, y: 0.215 },
      { x: 0.185, y: 0.215 },
    ];
    const start = async () => {
      const g = game(2, {}, {}, { boundary: drawn, spawns: arena('a', 0.2, 0.2).spawns });
      g.join(['1']);
      g.join(['2']);
      const [match] = await g.begin();
      await g.live(match!);
      await g.run(8_000);
      return { g, match: match! };
    };
    const at = (x: number, y: number) => [x * 5355, y * 5355] as const;

    it('loses the round for whoever stays outside, although the circle would still allow it', async () => {
      const { g, match } = await start();
      g.world.move('2', ...at(0.22, 0.2));
      await g.wait(() => match.rounds.length === 1, 30_000);
      expect(match.rounds[0]!.winner).toBe(match.fighter('1')!.team);
    });

    it('forgives whoever comes back in time', async () => {
      const { g, match } = await start();
      g.world.move('2', ...at(0.22, 0.2));
      await g.wait(() => match.fighter('2')!.outsideSince !== null, 10_000);
      g.world.move('2', ...at(0.21, 0.2));
      await g.run(15_000);
      expect(match.fighter('2')).toMatchObject({ alive: true, outsideSince: null });
      expect(match.rounds).toHaveLength(0);
    });
  });

  it('does not punish someone whose teleport failed, and tries again', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    await g.wait(() => match!.phase === 'transition');
    // Dead for the whole transition, so the first teleport does nothing.
    g.world.players.get('2')!.deadUntil = g.clock.now() + 14_000;
    await g.live(match!);
    expect(g.insideArena(match!, '2')).toBe(false);
    await g.run(25_000);
    expect(match!.phase).toBe('live');
    expect(match!.fighter('2')!.alive).toBe(true);
    expect(g.insideArena(match!, '2')).toBe(true);
  });

  it('copes with positions that arrive very late once that is known', async () => {
    const g = game(2, { positionLagMs: 9_000 }, { positionLagMs: 12_000 });
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    for (const round of [1, 2, 3]) {
      await g.live(match!);
      await g.run(35_000);
      // Nobody was hurt, so nobody may be declared dead or moved again.
      expect(match!.round).toBe(round);
      expect(match!.fighters.every((f) => f.alive)).toBe(true);
      expect(g.world.commands.length % 3).toBe(0);
      g.world.kill('1', '2');
      await g.wait(() => match!.rounds.length === round);
    }
    expect(match!.score).toEqual([3, 0]);
  });

  it('gives a player who left 60 seconds, then ends the match', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    await g.live(match!);
    g.world.leave('2');
    await g.wait(() => match!.phase === 'waiting');
    expect(match!.score[0]).toBe(1);
    await g.run(40_000);
    expect(match!.over).toBe(false);
    g.world.join('2', 'Player2');
    await g.wait(() => match!.phase === 'live');
    expect(match!.round).toBe(2);
    g.world.leave('2');
    await g.wait(() => match!.over, 80_000);
    expect(g.log.finished).toMatchObject([{ winner: 0, reason: 'forfeit' }]);
    expect(g.log.forfeits).toEqual(['2']);
  });

  describe('after a restart of the backend', () => {
    /** The first Round is won, and the second one is interrupted after a kill in 2v2. */
    const interrupted = async () => {
      const g = game(4);
      g.join(['1', '2'], ['2v2']);
      g.join(['3', '4'], ['2v2']);
      const [before] = await g.begin();
      await g.live(before!);
      for (const id of ['3', '4']) g.world.kill('1', id);
      await g.wait(() => before!.round === 2 && before!.phase === 'live');
      g.world.kill('2', '3');
      await g.wait(() => before!.fighters.some((f) => f.kills === 1 && f.playerId === '2'));
      const saved = JSON.parse(JSON.stringify(before!.save()));
      g.director.matches.clear();
      return { g, saved, match: g.director.restore(saved) };
    };

    it('plays the interrupted round again with the same score', async () => {
      const { g, match } = await interrupted();
      await g.run(30_000);
      expect(match.phase).toBe('waiting');
      for (const id of ['1', '2', '3']) match.setConnected(id, true);
      await g.run(5_000);
      expect(match.phase).toBe('waiting');
      expect(match.view(0).resuming).toBe(true);
      match.setConnected('4', true);
      await g.live(match);
      expect(match.view(0).resuming).toBe(false);
      expect(match.score).toEqual([1, 0]);
      expect(match.round).toBe(2);
      expect(match.rounds).toHaveLength(1);
      expect(match.fighters.map((f) => f.kills)).toEqual([2, 0, 0, 0]);
      expect(match.fighters.every((f) => f.alive)).toBe(true);
    });

    it('cancels without punishing anyone when somebody does not come back', async () => {
      const { g, match } = await interrupted();
      for (const id of ['1', '2', '3']) match.setConnected(id, true);
      await g.wait(() => match.over, 130_000);
      expect(g.log.finished.at(-1)).toMatchObject({ winner: null, reason: 'void' });
      expect(g.log.forfeits).toEqual([]);
    });
  });

  it('forgives a short app disconnect without costing the round', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    await g.live(match!);
    match!.setConnected('2', false);
    await g.run(20_000);
    match!.setConnected('2', true);
    await g.run(60_000);
    expect(match!.phase).toBe('live');
    expect(match!.fighter('2')!.alive).toBe(true);
  });

  it('does not wait forever for someone who accepted and then vanished', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    await g.run(200);
    const [match] = g.director.liveMatches;
    match!.accept('2');
    match!.setConnected('2', false);
    match!.accept('1');
    await g.wait(() => match!.over, 100_000);
    expect(g.log.finished).toMatchObject([{ winner: match!.fighter('1')!.team, reason: 'forfeit' }]);
  });

  it('puts ready players back in the queue when someone does not accept', async () => {
    const g = game(3);
    g.join(['1']);
    g.join(['2']);
    await g.run(200);
    const [match] = g.director.liveMatches;
    match!.accept('1');
    await g.run(16_000);
    expect(match!.phase).toBe('cancelled');
    expect(g.log.declined).toEqual(['2']);
    expect(g.director.queue.of('1')).not.toBeNull();
    expect(g.director.queue.of('2')).toBeNull();
    g.join(['3']);
    await g.run(300);
    expect(g.director.liveMatches).toHaveLength(1);
  });

  it('cancels without a winner when ER:LC goes silent', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    await g.live(match!);
    const real = g.world.handle.bind(g.world);
    g.world.handle = (m, p, b) => (m === 'GET' ? { status: 500, headers: {}, body: { code: 1001 } } : real(m, p, b));
    await g.run(100_000);
    expect(g.log.finished).toMatchObject([{ winner: null, reason: 'void' }]);
  });

  it('replays the round only when both players ask', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    await g.live(match!);
    match!.requestReplay('1');
    expect(match!.phase).toBe('live');
    match!.requestReplay('2');
    expect(match!.phase).toBe('transition');
    expect(match!.score).toEqual([0, 0]);
  });
});

describe('team matches', () => {
  it('ends the round only when the whole team is dead', async () => {
    const g = game(4);
    g.join(['1', '2'], ['2v2']);
    g.join(['3'], ['2v2']);
    g.join(['4'], ['2v2']);
    const [match] = await g.begin();
    expect(match!.fighter('1')!.team).toBe(match!.fighter('2')!.team);
    await g.live(match!);
    await g.run(3_000);
    g.world.kill('1', '3');
    await g.run(4_000);
    expect(match!.phase).toBe('live');
    expect(g.log.changes.at(-1)).toBe(3);
    g.world.kill('4', '1');
    await g.run(4_000);
    g.world.kill('2', '4');
    await g.wait(() => match!.rounds.length === 1);
    expect(match!.rounds[0]!.winner).toBe(match!.fighter('1')!.team);
    expect(match!.rounds[0]!.kills).toHaveLength(3);
  });

  it('plays on short-handed after someone leaves', async () => {
    const g = game(4);
    g.join(['1', '2'], ['2v2']);
    g.join(['3', '4'], ['2v2']);
    const [match] = await g.begin();
    await g.live(match!);
    g.world.leave('4');
    await g.wait(() => match!.fighter('4')!.forfeited, 90_000);
    expect(match!.over).toBe(false);
    g.world.kill('1', '3');
    await g.wait(() => match!.rounds.length === 1);
    await g.live(match!);
    expect(match!.round).toBe(2);
    expect(g.log.forfeits).toEqual(['4']);
  });

  it('counts a team kill as a death but not as a kill', async () => {
    const g = game(4);
    g.join(['1', '2'], ['2v2']);
    g.join(['3', '4'], ['2v2']);
    const [match] = await g.begin();
    await g.live(match!);
    await g.run(3_000);
    g.world.kill('1', '2');
    await g.run(4_000);
    expect(match!.fighter('1')!.kills).toBe(0);
    expect(match!.fighter('2')!.alive).toBe(false);
  });

  it('needs three commands for a 3v3 round when group commands work', async () => {
    const g = game(6);
    g.join(['1', '2', '3'], ['3v3']);
    g.join(['4', '5', '6'], ['3v3']);
    const [match] = await g.begin();
    await g.live(match!);
    expect(g.world.commands).toHaveLength(3);
  });

  it('moves everyone in a 3v3 one by one when they do not', async () => {
    const g = game(6, { multiTarget: false }, { multiTarget: false });
    g.join(['1', '2', '3'], ['3v3']);
    g.join(['4', '5', '6'], ['3v3']);
    const [match] = await g.begin();
    await g.live(match!);
    expect(g.world.commands).toHaveLength(12);
    expect(['1', '2', '3', '4', '5', '6'].every((id) => g.insideArena(match!, id))).toBe(true);
  });
});

it('gives every player their own place in an arena with that switch', async () => {
  const g = game(4, {}, {}, { apart: true });
  g.join(['1', '2'], ['2v2']);
  g.join(['3', '4'], ['2v2']);
  const [match] = await g.begin();
  await g.live(match!);
  // One refresh for all, and a teleport for each.
  expect(g.world.commands).toHaveLength(5);
  const places = ['1', '2', '3', '4'].map((id) => g.world.players.get(id)!).map(({ x, z }) => `${Math.round(x)} ${Math.round(z)}`);
  expect(new Set(places).size).toBe(4);
});

it('switches the start positions of the teams after as many rounds as the arena says', async () => {
  const g = game(2, {}, { roundsToWin: 5 }, { switchEvery: 2 });
  g.join(['1']);
  g.join(['2']);
  const [match] = await g.begin();
  /** Which Team's Spawn Slot the Player stands on. */
  const side = (id: string) => {
    const { x } = g.world.players.get(id)!;
    const xs = match!.arena!.spawns.map((spots) => toPoint(spots[0]!, g.settings.mapSize).x);
    return Math.abs(x - xs[0]!) < Math.abs(x - xs[1]!) ? 0 : 1;
  };
  const sides: number[][] = [];
  for (const round of [1, 2, 3, 4, 5]) {
    await g.live(match!);
    sides.push([side('1'), side('2')]);
    await g.run(4_000);
    g.world.kill('1', '2');
    await g.wait(() => match!.rounds.length === round);
  }
  expect(sides).toEqual([[0, 1], [0, 1], [1, 0], [1, 0], [0, 1]]);
  expect(match!.rounds.map((r) => !!r.switched)).toEqual([false, false, true, true, false]);
});

describe('Practice', () => {
  const practise = (g: ReturnType<typeof game>, ...teams: [string[], string[]]) =>
    g.director.arrange({ mode: '1v1', friendly: true, practice: true, teams });

  it('goes on for as long as both want, with no vote and no result', async () => {
    const g = game(2, {}, { roundsToWin: 1 });
    practise(g, ['1'], ['2']);
    const [match] = await g.begin();
    expect(match!.phase).toBe('transition');
    for (const round of [1, 2, 3]) {
      await g.live(match!);
      expect(match!.round).toBe(round);
      g.world.kill('1', '2');
      await g.wait(() => match!.round > round);
    }
    expect(match!.save()).toBeNull();
    g.world.leave('2');
    await g.wait(() => match!.over);
    expect(match!.phase).toBe('cancelled');
    expect(g.log).toMatchObject({ finished: [], forfeits: [], alerts: [] });
  });

  it('gives way to a match from the queue, but only when it has to', async () => {
    const g = game(6, {}, { maxMatches: 2 });
    practise(g, ['1'], ['2']);
    const [practice] = await g.begin();
    await g.live(practice!);
    g.join(['3']);
    g.join(['4']);
    await g.begin();
    expect(g.log.gaveWay).toEqual([]);
    g.join(['5']);
    g.join(['6']);
    await g.wait(() => g.director.busyWith('5') !== null);
    expect(g.log.gaveWay).toEqual([practice!.id]);
    expect(practice!.phase).toBe('cancelled');
    practise(g, ['1'], ['2']);
    await g.run(3_000);
    expect(g.director.busyWith('1')).toBeNull();
  });
});

describe('several matches at once', () => {
  it('gives every match its own arena and never overruns the command limit', async () => {
    const g = game(8);
    for (let i = 1; i <= 8; i++) g.join([String(i)]);
    let peak = 0;
    const seen = new Set<Match>();
    for (let second = 0; second < 1_200 && g.log.finished.length < 4; second++) {
      await g.run(1_000);
      for (const m of g.director.liveMatches) {
        seen.add(m);
        if (m.phase === 'accept') for (const f of m.fighters) m.accept(f.playerId);
        if (m.phase === 'vote') for (const f of m.fighters) m.vote(f.playerId, m.options[0]!.id);
        if (m.phase === 'live' && g.clock.now() - m.liveSince! > 15_000) {
          const [a, b] = m.fighters;
          if (g.world.isAlive(a!.robloxId) && g.world.isAlive(b!.robloxId)) g.world.kill(a!.robloxId, b!.robloxId);
        }
      }
      const arenas = g.director.liveMatches.filter((m) => m.arena).map((m) => m.arena!.id);
      expect(new Set(arenas).size).toBe(arenas.length);
      peak = Math.max(peak, g.director.liveMatches.length);
    }
    expect(g.log.finished).toHaveLength(4);
    expect(g.log.finished.every((f) => f.reason === 'score')).toBe(true);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(4);
    expect(g.world.commands.every((c) => c.ok)).toBe(true);
    expect(g.log.alerts).toEqual([]);
  });

  it('keeps street kills away from matches', async () => {
    const g = game(4);
    g.join(['1']);
    g.join(['2']);
    const [match] = await g.begin();
    await g.live(match!);
    g.world.kill('3', '4');
    await g.run(4_000);
    expect(g.log.street).toBe(1);
    expect(match!.phase).toBe('live');
  });
});

describe('matchmaking', () => {
  it('never mixes ranked and unranked players', async () => {
    const g = game(2);
    g.join(['1'], ['1v1'], true);
    g.join(['2'], ['1v1'], false);
    await g.run(90_000);
    expect(g.director.liveMatches).toHaveLength(0);
  });

  it('waits for a close opponent but not forever', async () => {
    const g = game(2);
    g.join(['1']);
    g.join(['2']);
    g.director.queue.entries[1]!.ratings.solo = [1750];
    await g.run(20_000);
    expect(g.director.liveMatches).toHaveLength(0);
    await g.run(12_000);
    expect(g.director.liveMatches).toHaveLength(1);
  });

  it('picks the closest skill of everyone who is searching', async () => {
    const g = game(16);
    for (let i = 1; i <= 14; i++) {
      g.join([String(i)]);
      // Everyone is close enough to play at once, and the last to join is the closest to the first.
      g.director.queue.entries.at(-1)!.ratings.solo = [i === 1 ? 1500 : i === 14 ? 1510 : 1420 + i];
    }
    await g.run(200);
    expect(g.director.liveMatches[0]!.fighters.map((f) => f.playerId)).toEqual(['1', '14']);
  });

  it('splits solo players into the fairest teams', async () => {
    const g = game(4);
    for (const [id, rating] of [['1', 1560], ['2', 1550], ['3', 1510], ['4', 1500]] as const) {
      g.join([id], ['2v2']);
      g.director.queue.entries.at(-1)!.ratings.team = [rating];
    }
    await g.run(200);
    const [match] = g.director.liveMatches;
    expect(match!.fighter('1')!.team).toBe(match!.fighter('4')!.team);
    expect(match!.fighter('2')!.team).toBe(match!.fighter('3')!.team);
  });

  it('gives a teammate to somebody who searches 2v2 alone', async () => {
    const g = game(4);
    g.join(['1', '2'], ['2v2']);
    g.join(['3'], ['2v2']);
    g.join(['4'], ['2v2']);
    await g.run(5_000);
    const [match] = g.director.liveMatches;
    expect(match!.fighter('3')!.team).toBe(match!.fighter('4')!.team);
  });

  it('prefers somebody new over somebody just met, and still plays the same two again when nobody else is there', async () => {
    const g = game(3);
    const met = { lately: new Set(['2']), before: new Set<string>() };
    g.join(['1']);
    g.director.queue.entries[0]!.met = met;
    g.join(['2']);
    await g.run(2_000);
    expect(g.director.liveMatches).toHaveLength(0);
    g.join(['3']);
    g.director.queue.entries.at(-1)!.ratings.solo = [1580];
    await g.run(500);
    expect(g.director.liveMatches[0]!.fighters.map((f) => f.playerId)).toEqual(['1', '3']);

    const alone = game(2);
    alone.join(['1']);
    alone.director.queue.entries[0]!.met = met;
    alone.join(['2']);
    await alone.run(6_000);
    expect(alone.director.liveMatches).toHaveLength(1);
  });

  it('counts a Party as stronger than the same players alone', () => {
    const entry = (ids: string[], ratings: number[]) => ({
      id: ids.join(),
      playerIds: ids,
      ratings: { solo: ratings, team: ratings },
      met: { lately: new Set<string>(), before: new Set<string>() },
      modes: ['2v2' as const],
      ranked: true,
      since: 0,
      holding: false,
    });
    const solos = [entry(['3'], [1500]), entry(['4'], [1500])];
    expect(matchCost([[entry(['1', '2'], [1500, 1500])], solos], 'team')).toBe(40);
    // The better of two friends carries: 1500 on average, a quarter of the way to 1700 more, and what a wide gap costs.
    expect(matchCost([[entry(['1', '2'], [1300, 1700])], solos], 'team')).toBe(40 + 50 + 20);
  });
});

describe('a full server', () => {
  it('searches quickly while everybody waits for an Arena, and says so to all of them', () => {
    const queue = new Matchmaker();
    for (let i = 0; i < 60; i++) {
      const ratings = [1200 + ((i * 37) % 600)];
      queue.join({
        id: String(i), playerIds: [String(i)], ratings: { solo: ratings, team: ratings },
        met: { lately: new Set(), before: new Set() }, modes: ['3v3'], ranked: true, since: 0, holding: false,
      });
    }
    const started = performance.now();
    for (let i = 0; i < 10; i++) expect(queue.next(70_000, () => false)).toBeNull();
    // It runs ten times a second. Checking every combination from the start took over a second each.
    expect((performance.now() - started) / 10).toBeLessThan(60);
    expect(queue.entries.every((e) => e.holding)).toBe(true);
    expect(queue.next(70_000, () => true)?.teams.flat()).toHaveLength(6);
  });
});

describe('chaos', () => {
  it.each([1, 2, 3, 4, 5, 6])('always finishes matches, whatever players do (seed %i)', async (seed) => {
    let state = seed * 7_919;
    const chance = () => ((state = (state * 16_807) % 2_147_483_647) / 2_147_483_647);
    const pick = <T,>(list: readonly T[]) => list[Math.floor(chance() * list.length)]!;
    const multi = seed % 2 === 0;
    const count = 8;
    const g = game(count, { multiTarget: multi, positionLagMs: 1_000 + chance() * 3_000 }, { multiTarget: multi });
    const ids = Array.from({ length: count }, (_, i) => String(i + 1));
    const lastSeen = new Map<Match, { mark: string; at: number }>();
    for (let step = 0; step < 3_000; step++) {
      await g.run(500);
      for (const id of ids) {
        const free = !g.director.queue.of(id) && !g.director.busyWith(id) && g.world.players.has(id);
        if (free && chance() < 0.2) g.join([id], pick([['1v1'], ['2v2'], ['1v1', '2v2']] as Mode[][]), true);
        if (!g.world.players.has(id) && chance() < 0.05) g.world.join(id, `Player${id}`);
      }
      for (const m of g.director.liveMatches) {
        const someone = pick(m.fighters);
        if (m.phase === 'accept' && chance() < 0.9) m.accept(someone.playerId);
        if (m.phase === 'vote' && chance() < 0.7) m.vote(someone.playerId, pick(m.options).id);
        if (chance() < 0.004) g.world.leave(someone.robloxId);
        if (chance() < 0.006) m.setConnected(someone.playerId, false);
        if (chance() < 0.05) for (const f of m.fighters) m.setConnected(f.playerId, true);
        if (chance() < 0.002) m.surrender(someone.playerId);
        if (chance() < 0.002) m.requestReplay(someone.playerId);
        if (m.phase === 'live' && chance() < 0.08) {
          const foe = pick(m.fighters.filter((f) => f.team !== someone.team));
          const roll = chance();
          if (roll < 0.05) g.world.fall(someone.robloxId);
          else if (roll < 0.1 && g.world.isAlive(foe.robloxId) && g.world.isAlive(someone.robloxId)) {
            g.world.trade(someone.robloxId, foe.robloxId);
          } else g.world.kill(someone.robloxId, foe.robloxId);
        }
        // No match may sit in one state for long. Players fight here, so a round never lasts ten minutes.
        const mark = `${m.phase}:${m.round}:${m.score}:${m.fighters.filter((f) => f.alive).length}`;
        const last = lastSeen.get(m);
        if (last?.mark !== mark) lastSeen.set(m, { mark, at: g.clock.now() });
        else if (g.clock.now() - last.at > 600_000) throw new Error(`Stuck in ${mark}`);
        expect(Math.max(...m.score)).toBeLessThan(3);
      }
      const arenas = g.director.liveMatches.flatMap((m) => (m.arena ? [m.arena.id] : []));
      expect(new Set(arenas).size).toBe(arenas.length);
    }
    expect(g.log.finished.length).toBeGreaterThan(4);
    for (const { match, winner, reason } of g.log.finished) {
      if (reason === 'score') expect(match.score[winner as 0 | 1]).toBe(3);
      if (reason === 'forfeit') expect(match.team(winner === 0 ? 1 : 0).every((f) => f.forfeited)).toBe(true);
    }
    expect(g.world.commands.filter((c) => !c.ok)).toEqual([]);
  });
});

import type { Arena } from '@hardpvp/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Arranged } from '../src/engine/director.ts';
import { PrivateMatches } from '../src/services/private-matches.ts';
import type { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

describe('the room of a Private Match', () => {
  let now: number;
  let rooms: PrivateMatches;
  let calledOff: number;
  let blocked: [string, string][];
  beforeEach(() => {
    now = 1_000_000;
    calledOff = 0;
    blocked = [];
    rooms = new PrivateMatches({
      now: () => now,
      arenas: (mode) => ['x', 'y'].filter((id) => id === 'x' || mode === '1v1').map((id) => ({ id, name: id, imageUrl: '' }) as Arena),
      blocks: (a, b) => blocked.some(([x, y]) => x === a && y === b),
      member: (id) => ({ id, presence: 'ingame' }) as never,
      callOff: () => void calledOff++,
      onChange: () => {},
    });
    rooms.open('host', '1v1');
  });
  const code = () => rooms.of('host')!.code;
  const teams = () => Object.fromEntries(rooms.of('host')!.members);
  const start = () => rooms.starting(rooms.ready('host').room, {} as Arranged);

  it('lets in whoever has the code, written in any way', () => {
    rooms.join('a', ` ${code().toLowerCase()} `);
    expect(teams()).toEqual({ host: null, a: null });
    expect(() => rooms.join('b', 'NOPE')).toThrow(/no private match with that code/);
  });

  it('keeps out who was removed or blocked, until the host invites them', () => {
    rooms.join('a', code());
    rooms.kick('host', 'a');
    expect(() => rooms.join('a', code())).toThrow(/no private match with that code/);
    rooms.invite('host', 'a');
    rooms.join('a', code());
    blocked.push(['host', 'b']);
    expect(() => rooms.join('b', code())).toThrow(/no private match with that code/);
  });

  it('has one seat for each Player of the Mode', () => {
    for (const p of ['a', 'b']) rooms.join(p, code());
    rooms.set('host', { mode: '2v2' });
    for (const p of ['host', 'a']) rooms.pick(p, 0);
    expect(() => rooms.pick('b', 0)).toThrow('That team is full.');
    rooms.set('host', { mode: '1v1' });
    expect(teams()).toEqual({ host: 0, a: null, b: null });
  });

  it('is the host alone who sets it up', () => {
    rooms.join('a', code());
    for (const no of [() => rooms.set('a', { mode: '2v2' }), () => rooms.kick('a', 'host'), () => rooms.ready('a')]) expect(no).toThrow('Only the host can do that.');
    expect(() => rooms.set('host', { arenaId: 'gone' })).toThrow(/map cannot be played/);
    rooms.set('host', { arenaId: 'y' });
    expect(rooms.view('a')).toMatchObject({ arenaId: 'y', hostId: 'host' });
    // Not made for this Mode, so the first that is.
    rooms.set('host', { mode: '2v2' });
    expect(rooms.view('a')).toMatchObject({ arenaId: 'x' });
  });

  it('takes a start back when somebody who plays changes something', () => {
    for (const p of ['a', 'watcher']) rooms.join(p, code());
    expect(start).toThrow(/at least one player/);
    rooms.pick('host', 0);
    rooms.pick('a', 1);
    start();
    expect(start).toThrow(/already started/);
    rooms.leave('watcher');
    expect(calledOff).toBe(0);
    rooms.pick('a', null);
    expect(calledOff).toBe(1);
    expect(rooms.view('host')!.starting).toBe(false);
  });

  it('passes on to the next one when the host is gone for long, and ends with the last', () => {
    rooms.join('a', code());
    const old = code();
    rooms.setAway('host', true);
    now += 3_600_000;
    rooms.tick();
    expect(rooms.view('a')).toMatchObject({ hostId: 'a' });
    rooms.leave('a');
    expect(() => rooms.join('b', old)).toThrow();
  });

  it('forgets an invite nobody answers', () => {
    rooms.invite('host', 'a');
    expect(rooms.invitesFor('a')).toHaveLength(1);
    now += 3_600_000;
    rooms.tick();
    expect(rooms.invitesFor('a')).toEqual([]);
  });
});

describe.skipIf(!process.env.TEST_MONGODB_URI)('a Private Match', () => {
  const stage = new Stage();
  let owner: TestPlayer;
  let host: TestPlayer;
  let a: TestPlayer;
  let b: TestPlayer;
  beforeAll(async () => {
    await stage.open();
    owner = await stage.prepare();
    host = await stage.player('Hosty', '201');
    a = await stage.player('Alpha', '202');
    b = await stage.player('Bravo', '203');
    await Promise.all([host, a, b].map(stage.inServer));
  });
  afterAll(() => stage.close());
  const room = (p: TestPlayer) => p.last('private')?.room ?? null;

  it('is run by a host who only watches', async () => {
    expect(await host.ask({ t: 'private.open', mode: '1v1' })).toEqual({ ok: true });
    await host.until(() => room(host) !== null);
    const { code } = room(host)!;
    await host.ask({ t: 'private.invite', playerId: a.id });
    await a.until(() => a.last('private')?.invites[0]?.code === code);
    await a.ask({ t: 'private.join', code });
    await b.ask({ t: 'private.join', code });
    expect(await a.ask({ t: 'queue.join', modes: ['1v1'], ranked: false })).toMatchObject({ code: 'in_private' });
    await a.ask({ t: 'private.team', team: 0 });
    await b.ask({ t: 'private.team', team: 1 });
    const arena = room(host)!.arenas.at(-1)!;
    await host.ask({ t: 'private.set', arenaId: arena.id, roundsToWin: 3 });
    expect(await a.ask({ t: 'private.start' })).toMatchObject({ code: 'private_host' });
    expect(await host.ask({ t: 'private.start' })).toEqual({ ok: true });

    await Promise.all([a, b].map((p) => p.until(() => p.match?.phase === 'accept')));
    for (const p of [a, b]) await p.ask({ t: 'match.accept' });
    await a.until(() => a.match?.phase === 'live');
    expect(a.match).toMatchObject({ kind: 'private', hostId: host.id, roundsToWin: 3, arena: { id: arena.id } });
    expect(host.match).toBeNull();
    expect(await a.ask({ t: 'private.run', what: 'end' })).toMatchObject({ ok: false });

    await host.ask({ t: 'private.run', what: 'team1' });
    await a.until(() => a.match?.phase === 'live' && a.match.round === 2);
    expect(a.match!.score).toEqual([1, 0]);
    // The Round that is being fought still counts.
    await host.ask({ t: 'private.run', what: 'pause' });
    expect(a.match!.phase).toBe('live');
    stage.world.kill('203', '202');
    await a.until(() => a.match?.phase === 'waiting');
    await host.until(() => room(host)?.running?.score[1] === 1);
    expect(room(host)!.running).toMatchObject({ score: [1, 1], pausedUntil: expect.any(Number) });
    await host.ask({ t: 'private.run', what: 'resume' });
    await a.until(() => a.match?.phase === 'live' && a.match.round === 3);
    await host.ask({ t: 'private.run', what: 'replay' });
    await a.until(() => a.match?.replaying === true);
    await a.until(() => a.match?.phase === 'live' && a.match.round === 3);
    for (const round of [3, 4]) {
      await a.until(() => a.match?.phase === 'live' && a.match.round === round);
      await host.ask({ t: 'private.run', what: 'team2' });
    }
    await a.until(() => a.match?.phase === 'finished');
    expect(a.match).toMatchObject({ result: { winner: 1 }, rematchVotes: null });
    await host.until(() => room(host)?.running === null);
    for (const p of [a, b]) await p.ask({ t: 'match.close' });
    // Everybody is still there for another one, and nobody's Rank moved.
    expect(room(host)!.members).toHaveLength(3);
    expect(stage.backend.people.cached(b.id)!.ladders.solo.played).toBe(0);
    await a.until(() => stage.backend.director.busyWith(a.id) === null && stage.backend.director.busyWith(b.id) === null);
    expect(await host.ask({ t: 'private.start' })).toEqual({ ok: true });
    await a.until(() => a.match?.phase === 'accept');
  });

  it('stays open while matchmaking is closed', async () => {
    await owner.do('settings', { queueOpen: false });
    expect(await host.ask({ t: 'private.leave' })).toEqual({ ok: true });
    expect(await host.ask({ t: 'private.open', mode: '1v1' })).toEqual({ ok: true });
    await owner.do('settings', { queueOpen: true });
  });

  it('can be closed by the owners', async () => {
    await owner.do('settings', { privateOpen: false });
    await b.ask({ t: 'private.leave' });
    expect(await b.ask({ t: 'private.open', mode: '1v1' })).toMatchObject({ ok: false });
  });
});

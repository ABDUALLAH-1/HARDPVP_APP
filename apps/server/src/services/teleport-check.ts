import { distance, toMapPosition, toPoint, type Point, type Position, type Settings, type TeleportCheckResult } from '@hardpvp/shared';
import type { Snapshot } from '../erlc/client.ts';
import { PRIORITY, type CommandQueue } from '../erlc/command-queue.ts';
import { teleport } from '../erlc/commands.ts';
import { UserError } from './errors.ts';

export interface CheckDeps {
  now: () => number;
  commands: CommandQueue;
  settings: () => Settings;
  snapshot: () => Snapshot | null;
  hurry: () => void;
}

const GIVE_UP_MS = 45_000;
/** A teleport that does not show up in this time did not happen. */
const LONGEST_LAG_MS = 20_000;
const CLOSE = 60;
/** On land, and far from the corner at 0,0, so a wrong map size cannot hide. */
const TEST_SPOT = { kind: 'map', x: 0.38, y: 0.36 } as const;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Finds out how :tpc behaves on the real server: whether 0 to 1 coordinates land where expected,
 * how big the map is in ER:LC's own units, and whether one command can move two players.
 */
export async function runTeleportCheck(
  deps: CheckDeps,
  players: { id: string; name: string }[],
): Promise<{ result: TeleportCheckResult; mapSize: number | null }> {
  const [first, second] = players;
  if (!first) throw new UserError('check_players', 'Choose at least one player who is in the server.');
  const find = (id: string) => deps.snapshot()?.players.find((p) => p.id === id)?.location ?? null;
  const start = find(first.id);
  if (!start) throw new UserError('check_players', `${first.name} is not in the server or has no position yet.`);
  const home = toMapPosition(start, deps.settings().mapSize);
  if (!home) throw new UserError('off_map', 'ER:LC reports that player outside the map. Check the width of the map in the server settings.');
  const notes: string[] = [];

  const send = async (names: string[], to: Position, label: string): Promise<number> => {
    const [job] = deps.commands.add({ command: teleport(names, to), label, priority: PRIORITY.staff });
    const giveUp = deps.now() + GIVE_UP_MS;
    while (job!.state === 'waiting' || job!.state === 'sending') {
      if (deps.now() > giveUp) throw new UserError('check_slow', 'The command is still waiting in line. Try when no match is running.');
      await pause(100);
    }
    if (job!.state !== 'sent') throw new UserError('check_refused', `ER:LC did not accept "${job!.command}": ${job!.detail}`);
    return job!.sentAt!;
  };
  const nextSnapshot = async (after: number): Promise<Snapshot> => {
    const giveUp = deps.now() + GIVE_UP_MS;
    for (;;) {
      const snapshot = deps.snapshot();
      if (snapshot && snapshot.requestedAt > after) return snapshot;
      if (deps.now() > giveUp) throw new UserError('check_silent', 'ER:LC stopped answering during the check.');
      deps.hurry();
      await pause(150);
    }
  };
  /** Waits until a player shows up away from `from` and stays there. Says how long that took. */
  const landing = async (id: string, from: Point, sentAt: number): Promise<{ at: Point | null; lagMs: number | null }> => {
    let seen: { at: Point; when: number } | null = null;
    let last = sentAt;
    let at: Point | null = from;
    while (last - sentAt < LONGEST_LAG_MS) {
      const snapshot = await nextSnapshot(last);
      last = snapshot.requestedAt;
      at = snapshot.players.find((p) => p.id === id)?.location ?? null;
      if (!at) return { at: null, lagMs: null };
      if (seen && distance(seen.at, at) < CLOSE / 2) return { at, lagMs: seen.when - sentAt };
      if (distance(at, from) > CLOSE) seen = { at, when: last };
    }
    return { at, lagMs: null };
  };

  const { at: landed, lagMs } = await landing(
    first.id,
    start,
    await send([first.name], TEST_SPOT, 'Teleport check: one player'),
  );
  let coordinates: TeleportCheckResult['coordinates'] = 'failed';
  let offBy: number | null = null;
  let mapSize: number | null = null;
  if (!landed) notes.push(`${first.name} left during the check.`);
  else {
    offBy = Math.round(distance(landed, toPoint(TEST_SPOT, deps.settings().mapSize)));
    if (offBy <= CLOSE) coordinates = 'works';
    else {
      // If both directions agree on another map size, the size was wrong and not the command.
      const sizes = [landed.x / TEST_SPOT.x, landed.z / TEST_SPOT.y];
      const [a, b] = sizes as [number, number];
      if (a > 500 && b > 500 && Math.abs(a - b) / a < 0.05) {
        mapSize = Math.round((a + b) / 2);
        coordinates = 'works';
        notes.push(`The map is ${mapSize} units wide, not ${deps.settings().mapSize}. This has been corrected. Capture your maps again.`);
      } else if (distance(landed, start) < CLOSE) {
        notes.push('The player did not move. The API key may not be allowed to use :tpc.');
      } else notes.push(`The player landed ${offBy} units away from the target.`);
    }
  }

  let multiTarget: TeleportCheckResult['multiTarget'] = 'skipped';
  const back = (mapSize && toMapPosition(start, mapSize)) || home;
  if (coordinates === 'works' && second) {
    const before = find(second.id);
    const target = toPoint(back, mapSize ?? deps.settings().mapSize);
    if (!before) notes.push(`${second.name} left during the check.`);
    else if (distance(before, target) < CLOSE * 2) {
      notes.push(`${second.name} stands too close to ${first.name}. Move apart and run the check again.`);
    } else {
      const sentAt = await send([first.name, second.name], back, 'Teleport check: two players at once');
      const [a, b] = [await landing(first.id, landed!, sentAt), await landing(second.id, before, sentAt)];
      const there = (point: Point | null) => point !== null && distance(point, target) <= CLOSE * 1.5;
      if (a.at && b.at) multiTarget = there(a.at) && there(b.at) ? 'works' : 'failed';
      else notes.push('A player left during the check.');
    }
    if (multiTarget !== 'works') await send([first.name], back, 'Teleport check: bring the player back');
  } else if (coordinates === 'works') {
    notes.push('Choose a second player to find out whether one command can move two people.');
    await send([first.name], back, 'Teleport check: bring the player back');
  }
  return { result: { ranAt: deps.now(), coordinates, offBy, lagMs, multiTarget, notes }, mapSize };
}

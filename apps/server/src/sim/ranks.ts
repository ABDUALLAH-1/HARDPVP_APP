import {
  barsAfter,
  ladderOf,
  LEVELS,
  NEW_SKILL,
  rankOf,
  rules,
  targetBars,
  teamSize,
  type Level,
  type Mode,
  type Skill,
} from '@hardpvp/shared';
import { skillsAfter } from '../services/skills.ts';
import { Matchmaker, type QueueEntry } from '../engine/matchmaker.ts';

/**
 * Lets invented Players fight for weeks with the real rules, to see what a change does to the Ranks before it
 * reaches anybody. `npx tsx src/sim/ranks.ts` prints a table for 1v1, 2v2 and 3v3.
 */

interface Invented {
  id: string;
  /** How good they really are. Only the fights know it. */
  truth: number;
  skill: Skill;
  bars: number;
  played: number;
  foes: string[][];
  /** Free to search again from this moment. */
  freeAt: number;
  /** Ranked Matches until each Level was reached. */
  reached: Partial<Record<Level, number>>;
}

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

export interface Outcome {
  /** Share of Players on each Level at the end. */
  levels: Record<Level, number>;
  /** How well the order of the Bars follows who is really better: 1 is perfect. */
  order: number;
  /** Share of Matches where the better Team wins at most 70 of 100 times by Elo. */
  even: number;
  /** Share of Matches against somebody from the last three. */
  repeats: number;
  waitSeconds: { median: number; slow: number };
  players: Invented[];
}

export function simulate(options: { mode: Mode; players: number; matches: number; seed: number }): Outcome {
  const { mode, matches } = options;
  const next = random(options.seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const players: Invented[] = Array.from({ length: options.players }, (_, i) => ({
    id: String(i),
    truth: 1500 + 250 * normal(),
    skill: { ...NEW_SKILL },
    bars: 0,
    played: 0,
    foes: [],
    freeAt: next() * 300_000,
    reached: {},
  }));
  const byId = new Map(players.map((p) => [p.id, p]));
  const queue = new Matchmaker();
  const size = teamSize(mode);
  const goal = (options.players * matches) / (2 * size);
  let [now, made, even, repeats] = [0, 0, 0, 0];
  const waits: number[] = [];

  while (made < goal) {
    now += 5000;
    const free = players.filter((p) => p.freeAt <= now && !queue.of(p.id));
    while (free.length > 0) {
      const members = free.splice(0, size > 1 && free.length > 1 && next() < 0.3 ? 2 : 1);
      queue.join(entryOf(members, mode, now));
    }
    for (let pairing = queue.next(now, () => true); pairing; pairing = queue.next(now, () => true)) {
      const teams = pairing.teams.map((team) => team.flatMap((e) => e.playerIds.map((id) => byId.get(id)!))) as [Invented[], Invented[]];
      waits.push(...pairing.teams.flat().map((e) => (now - e.since) / 1000));
      const edge = mean(teams[0].map((p) => p.truth)) - mean(teams[1].map((p) => p.truth));
      made++;
      if (1 / (1 + 10 ** (-Math.abs(edge) / 400)) <= 0.7) even++;
      if (teams[0].some((p) => p.foes.slice(-3).flat().some((id) => teams[1].some((q) => q.id === id)))) repeats++;
      play(teams, edge, next);
      for (const p of teams.flat()) p.freeAt = now + 240_000 + next() * 600_000;
      shuffle(players, next);
    }
  }

  const levels = Object.fromEntries(LEVELS.map((level) => [level, 0])) as Record<Level, number>;
  const byBars = [...players].sort((a, b) => b.bars - a.bars);
  // Everybody is in placement or on a Level; HARDINET has places for a small part of so few Players.
  byBars.forEach((p) => {
    const { level } = rankOf(p);
    if (level) levels[level] += 1 / players.length;
  });
  waits.sort((a, b) => a - b);
  return {
    levels,
    order: correlation(byBars),
    even: even / made,
    repeats: repeats / made,
    waitSeconds: { median: waits[waits.length >> 1]!, slow: waits[Math.floor(waits.length * 0.95)]! },
    players,
  };
}

function entryOf(members: Invented[], mode: Mode, since: number): QueueEntry {
  const ratings = members.map((p) => p.skill.rating);
  return {
    id: members.map((p) => p.id).join('+'),
    playerIds: members.map((p) => p.id),
    ratings: { solo: ratings, team: ratings },
    met: {
      lately: new Set(members.flatMap((p) => p.foes.slice(-3).flat())),
      before: new Set(members.flatMap((p) => p.foes.slice(-8, -3).flat())),
    },
    modes: [mode],
    ranked: true,
    since,
    holding: false,
  };
}

function play(teams: [Invented[], Invented[]], edge: number, next: () => number): void {
  // A Round is closer to a coin toss than a whole Match.
  const chance = 1 / (1 + 10 ** ((-edge / 400) * 0.55));
  const score = [0, 0];
  while (Math.max(...score) < rules.roundsToWin) score[next() < chance ? 0 : 1]!++;
  const fighters = ([0, 1] as const).flatMap((team) => teams[team].map((p) => ({ id: p.id, team, forfeited: false })));
  const before = new Map(teams.flat().map((p) => [p.id, p.skill]));
  const winner = score[0]! > score[1]! ? 0 : 1;
  const skills = skillsAfter({ winner, reason: 'score', score: [score[0]!, score[1]!], players: fighters }, (id) => before.get(id));
  teams.forEach((team, index) => {
    const won = index === winner;
    const other = index === 0 ? 1 : 0;
    for (const p of team) {
      p.skill = skills.get(p.id)!;
      p.bars = barsAfter({ bars: p.bars, played: p.played, won, rating: p.skill.rating }).bars;
      p.played++;
      p.foes.push(teams[other]!.map((q) => q.id));
      const { level } = rankOf(p);
      for (const passed of level ? LEVELS.slice(0, LEVELS.indexOf(level) + 1) : []) p.reached[passed] ??= p.played;
    }
  });
}

function shuffle<T>(list: T[], next: () => number): void {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
}

function correlation(byBars: Invented[]): number {
  const byTruth = [...byBars].sort((a, b) => b.truth - a.truth);
  const n = byBars.length;
  const apart = byBars.reduce((sum, p, i) => sum + (i - byTruth.indexOf(p)) ** 2, 0);
  return 1 - (6 * apart) / (n * (n ** 2 - 1));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const percent = (n: number) => `${Math.round(n * 100)}%`.padStart(4);
  const median = (list: number[]) => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : '-');
  const wanted = process.argv.slice(2) as Mode[];
  for (const mode of wanted.length ? wanted : (['1v1', '2v2', '3v3'] as const)) {
    for (const matches of [30, 100, 300]) {
      const runs = Array.from({ length: 6 }, (_, seed) => simulate({ mode, players: 40, matches, seed }));
      const all = (pick: (o: Outcome) => number) => mean(runs.map(pick));
      const until = (level: Level, from: number, to: number) => {
        const who = runs.flatMap((r) => r.players).filter((p) => targetBars(p.truth) >= from && targetBars(p.truth) < to);
        const got = who.flatMap((p) => p.reached[level] ?? []);
        return `${level} ${got.length}/${who.length} in ${median(got)}`;
      };
      console.log(
        `${mode} ${ladderOf(mode).padEnd(4)} ${String(matches).padStart(3)} each |`,
        LEVELS.slice(0, 6).map((l) => `${l.slice(0, 4)}${percent(all((o) => o.levels[l]))}`).join(' '),
        `| order ${all((o) => o.order).toFixed(2)} even${percent(all((o) => o.even))} repeats${percent(all((o) => o.repeats))}`,
        `| wait ${all((o) => o.waitSeconds.median).toFixed(0)}s, slowest 5% ${all((o) => o.waitSeconds.slow).toFixed(0)}s`,
        `| average ${until('gold', 21, 33)}, good ${until('platinum', 42, 60)}, best ${until('master', 75, 200)}`,
      );
    }
  }
}

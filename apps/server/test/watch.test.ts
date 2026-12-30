import { defaultSettings, setRules } from '@hardpvp/shared';
import { beforeEach, expect, it } from 'vitest';
import { Watch } from '../src/services/watch.ts';

let now = 0;
let told: string[] = [];
let excused = false;
let watch: Watch;
const at = (id: string, x: number) => ({ id, name: id, team: 'Civilian', location: { x, z: 0, label: '' } });
/** Two looks at the game, and then a kill. */
const kill = async (killer: string, victim: string, far: number, later = 20) => {
  now += later * 1_000;
  for (const ago of [6_000, 3_000]) watch.onSnapshot({ requestedAt: now - ago, players: [at(killer, 0), at(victim, far)] } as never);
  await watch.kills([{ timestamp: now / 1_000, killer: { id: killer, name: killer }, victim: { id: victim, name: victim } }]);
};

beforeEach(() => {
  setRules(defaultSettings());
  now = 1_800_000_000_000;
  told = [];
  excused = false;
  watch = new Watch({ now: () => now, store: null as never, files: null as never, find: async () => null, alert: (text) => told.push(text), excused: () => excused });
});

it('notices many kills without dying once', async () => {
  for (let i = 0; i < 29; i++) await kill('A', `v${i}`, 100);
  expect(told).toEqual([]);
  await kill('A', 'last', 100);
  expect(told).toEqual(['A: 30 kills in 30 minutes without dying once.']);
});
it('starts again after a death, and forgets old kills', async () => {
  for (let i = 0; i < 29; i++) await kill('A', `v${i}`, 100);
  await kill('B', 'A', 100);
  for (let i = 0; i < 29; i++) await kill('A', `w${i}`, 100);
  for (let i = 0; i < 60; i++) await kill('C', `x${i}`, 100, 70);
  expect(told).toEqual([]);
});
it('notices kills from very far away', async () => {
  for (let i = 0; i < 2; i++) await kill('A', `v${i}`, 2_000);
  for (let i = 0; i < 5; i++) await kill('B', `w${i}`, 1_200);
  expect(told).toEqual([]);
  await kill('A', 'v3', 2_000);
  expect(told).toEqual(['A: 3 kills from very far away in 10 minutes.']);
});
it('does not trust one place, and leaves Matches alone', async () => {
  for (let i = 0; i < 5; i++) {
    now += 20_000;
    watch.onSnapshot({ requestedAt: now - 6_000, players: [at('A', 0), at('B', 3_000)] } as never);
    watch.onSnapshot({ requestedAt: now - 3_000, players: [at('A', 0), at('B', 50)] } as never);
    await watch.kills([{ timestamp: now / 1_000, killer: { id: 'A', name: 'A' }, victim: { id: 'B', name: 'B' } }]);
  }
  excused = true;
  for (let i = 0; i < 40; i++) await kill('A', `v${i}`, 3_000);
  expect(told).toEqual([]);
});

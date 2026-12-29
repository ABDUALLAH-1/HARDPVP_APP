import { defaultSettings, setRules } from '@hardpvp/shared';
import { beforeEach, expect, it } from 'vitest';
import type { Snapshot } from '../src/erlc/client.ts';
import { Moves } from '../src/services/moves.ts';

let now = 0;
let caught: string[] = [];
let excused = false;
let moves: Moves;
const see = (x: number, more: Partial<Snapshot> = {}, team = 'Civilian') => {
  now += 5_000;
  const players = [{ id: '1', name: 'Alpha', team, permission: 'Normal', location: { x, z: 0, label: '' } }];
  moves.onSnapshot({ requestedAt: now, players, kills: [], commands: [], ...more } as Snapshot);
};
/** Everywhere once, further apart than anything drives. */
const teleport = (times: number, more?: () => Partial<Snapshot>) => {
  for (let i = 1; i <= times; i++) see(i % 2 ? i * 10_000 : -i * 10_000, more?.());
};

beforeEach(() => {
  setRules(defaultSettings());
  now = 1_800_000_000_000;
  caught = [];
  excused = false;
  moves = new Moves({ now: () => now, excused: () => excused, onImpossible: ({ name }, times) => caught.push(`${name} ${times}`) });
  for (let i = 0; i < 14; i++) see(0);
});

it('notices somebody who keeps teleporting', () => {
  teleport(5);
  expect(caught).toEqual([]);
  teleport(1);
  see(90_000);
  expect(caught).toEqual(['Alpha 6']);
});
it('leaves fast cars alone', () => {
  for (let i = 0; i < 60; i++) see(i * 900);
  expect(caught).toEqual([]);
});
it('leaves somebody alone who keeps coming back at the same place', () => {
  for (let i = 0; i < 40; i++) see(i % 2 ? 20_000 : 0);
  expect(caught).toEqual([]);
});
it('leaves staff, Matches, deaths, commands and new teams alone', () => {
  const at = () => now / 1000;
  const alpha = { id: '1', name: 'Alpha' };
  excused = true;
  teleport(12);
  excused = false;
  teleport(12, () => ({ kills: [{ timestamp: at(), killer: { id: '2', name: 'Bravo' }, victim: alpha }] }));
  teleport(12, () => ({ commands: [{ timestamp: at(), player: { id: '9', name: 'Mod' }, command: ':bring all' }] }));
  for (let i = 0; i < 12; i++) see(i * 20_000, {}, `Team ${i}`);
  moves.commanded(':tp Alpha Bravo');
  teleport(8);
  expect(caught).toEqual([]);
});
it('is not stopped by commands that move nobody', () => {
  teleport(6, () => ({ commands: [{ timestamp: now / 1000, player: { id: '9', name: 'Mod' }, command: ':pm Bravo hi' }] }));
  expect(caught).toHaveLength(1);
});

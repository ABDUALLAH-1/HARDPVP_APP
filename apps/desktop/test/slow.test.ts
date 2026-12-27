import { expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('addEventListener', () => {});
vi.mock('../src/state.ts', () => ({ notify: () => {} }));
const { framesPerSecond } = await import('../src/overlay/slow.ts');

const frames = (everyMs: number) => Array.from({ length: 40 }, (_, i) => i * everyMs);

it('counts frames, and takes a hidden overlay for no answer at all', () => {
  expect(framesPerSecond(frames(20))).toBeCloseTo(50);
  expect(framesPerSecond(frames(100))).toBeCloseTo(10);
  expect(framesPerSecond([0, 16, 5_000, 5_016])).toBeNull();
  expect(framesPerSecond([0])).toBeNull();
});

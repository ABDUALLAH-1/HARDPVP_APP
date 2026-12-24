import type { Position } from './settings.ts';

/** A point in the units ER:LC reports: 0,0 is the middle of the map, x grows right, z grows down. */
export interface Point {
  x: number;
  z: number;
}

export function toPoint(position: Position, mapSize: number): Point {
  if (position.kind === 'world') return { x: position.x, z: position.z };
  return { x: (position.x - 0.5) * mapSize, z: (position.y - 0.5) * mapSize };
}

export function toMapPosition(point: Point, mapSize: number): Position {
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  return {
    kind: 'map',
    x: round(clamp(point.x / mapSize + 0.5)),
    y: round(clamp(point.z / mapSize + 0.5)),
  };
}

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

export function centre(points: Point[]): Point {
  const n = Math.max(1, points.length);
  return {
    x: points.reduce((sum, p) => sum + p.x, 0) / n,
    z: points.reduce((sum, p) => sum + p.z, 0) / n,
  };
}

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));

/** Coordinates in the form the :tpc command expects. */
export function teleportTarget(position: Position): string {
  return position.kind === 'map'
    ? `${trim(position.x, 5)},${trim(position.y, 5)}`
    : `${trim(position.x, 2)},${trim(position.y, 2)},${trim(position.z, 2)}`;
}

import type { Position } from './settings.ts';

/**
 * A point in the units ER:LC reports: 0,0 is the top left corner of the map image, x grows right, z grows down.
 * ER:LC's docs say 0,0 is the middle, which stopped being true. See ADR 0014.
 */
export interface Point {
  x: number;
  z: number;
}

/** The in-game position of the point 0,0, and the studs in one reported unit. The game's x runs up the map and its z to the right. */
const WORLD = { x: 4641.842, z: -5426.232 };
const STUDS = 2;
/** Just above the ground in the towns, which is at about 52. ER:LC reports no height. */
export const TOWN_HEIGHT = 56;

export function toPoint(position: Position, mapSize: number): Point {
  if (position.kind === 'world') return { x: (position.z - WORLD.z) / STUDS, z: (WORLD.x - position.x) / STUDS };
  return { x: position.x * mapSize, z: position.y * mapSize };
}

/** null outside the map image. Moving such a point to the edge would send players to the wrong place. */
export function toMapPosition(point: Point, mapSize: number): Position | null {
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  const [x, y] = [point.x / mapSize, point.z / mapSize];
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
  return { kind: 'map', x: round(x), y: round(y) };
}

export function toWorldPosition(point: Point, height: number): Position {
  const round = (n: number) => Math.round(n * 10) / 10;
  return { kind: 'world', x: round(WORLD.x - STUDS * point.z), y: height, z: round(WORLD.z + STUDS * point.x) };
}

/** The square the pictures of the county cover, in reported units. They are drawn the same way round as the in-game map. */
export const COUNTY = { x: -22.884, z: -23.079, size: 5400 } as const;
/** Pixels of the source's map, which its tiles and lists use, for one reported unit. */
const COUNTY_PX = 5.5;
export const fromCountyPixels = (x: number, y: number): Point => ({ x: COUNTY.x + x / COUNTY_PX, z: COUNTY.z + y / COUNTY_PX });

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

export function centre(points: Point[]): Point {
  const n = Math.max(1, points.length);
  return {
    x: points.reduce((sum, p) => sum + p.x, 0) / n,
    z: points.reduce((sum, p) => sum + p.z, 0) / n,
  };
}

/** Whether a point lies in an area drawn with these corners. */
export function inside(point: Point, corners: readonly Point[]): boolean {
  let within = false;
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const [a, b] = [corners[i]!, corners[j]!];
    if (a.z > point.z !== b.z > point.z && point.x < ((b.x - a.x) * (point.z - a.z)) / (b.z - a.z) + a.x) within = !within;
  }
  return within;
}
/** How far a point is from the nearest edge of an area. */
export function toEdge(point: Point, corners: readonly Point[]): number {
  return Math.min(
    ...corners.map((a, i) => {
      const b = corners[(i + 1) % corners.length]!;
      const [x, z] = [b.x - a.x, b.z - a.z];
      const along = Math.min(1, Math.max(0, ((point.x - a.x) * x + (point.z - a.z) * z) / (x * x + z * z || 1)));
      return distance(point, { x: a.x + along * x, z: a.z + along * z });
    }),
  );
}

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));

/** Coordinates in the form the :tpc command expects. */
export function teleportTarget(position: Position): string {
  return position.kind === 'map'
    ? `${trim(position.x, 5)},${trim(position.y, 5)}`
    : `${trim(position.x, 2)},${trim(position.y, 2)},${trim(position.z, 2)}`;
}

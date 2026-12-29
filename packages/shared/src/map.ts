import { z } from 'zod';
import { centre, distance, inside, toPoint, type Point } from './geometry.ts';
import type { Arena } from './settings.ts';
import type { SafeZone } from './server-care.ts';

/** The pictures of the county: level 0 is one of them, and each level doubles the detail. */
export const MAP_LEVELS = [1, 2, 4, 8, 15, 30] as const;
export const MAP_TILE_PX = 990;

const PLACE_KINDS = ['area', 'building', 'postal', 'number', 'atm'] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];
/** Something the in-game map shows, in reported units. */
export interface MapPlace extends Point {
  kind: PlaceKind;
  name: string;
}
export interface CountyMap {
  /** Followed by `z/x_y.webp`. */
  tiles: string;
  places: MapPlace[];
}

/** A place or an area that owners draw for staff. Three corners or more make it an area. */
export const mapMarkSchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  points: z
    .array(z.object({ x: z.number().min(-1000).max(10_000), z: z.number().min(-1000).max(10_000) }))
    .min(1)
    .max(40)
    .refine((points) => points.length !== 2, 'An area needs three corners.'),
});
export type MapMarkInput = z.infer<typeof mapMarkSchema>;
export interface MapMark extends MapMarkInput {
  id: string;
}

export interface MapArena extends Point {
  id: string;
  name: string;
  radius: number;
  /** The drawn edge, which counts instead of the radius. */
  boundary: Point[] | null;
  enabled: boolean;
}
/** What lies on the map besides the players. */
export interface MapSpots {
  arenas: MapArena[];
  hub: Point | null;
  marks: MapMark[];
  zones: SafeZone[];
}

type Edge = Pick<Arena, 'spawns' | 'radius' | 'boundary'>;
/** The edge an owner drew, in reported units. Arenas from before 0.2.0 have none. */
export const boundaryOf = ({ boundary }: Partial<Pick<Arena, 'boundary'>>, mapSize: number): Point[] | null =>
  boundary ? boundary.map(({ x, y }) => ({ x: x * mapSize, z: y * mapSize })) : null;
/** The Spawn Slots outside the edge, as team and place. Whoever lands there loses the Round without a fight. */
export function spawnsOutside(arena: Edge, mapSize: number): { team: number; slot: number }[] {
  const corners = boundaryOf(arena, mapSize);
  const middle = centre(arena.spawns.flat().map((spot) => toPoint(spot, mapSize)));
  return arena.spawns.flatMap((spots, team) =>
    spots.flatMap((spot, slot) => {
      const at = toPoint(spot, mapSize);
      return (corners ? inside(at, corners) : distance(at, middle) <= arena.radius) ? [] : [{ team, slot }];
    }),
  );
}

/** Where an Arena lies. null without a Spawn Slot. */
export function arenaOnMap({ id, name, radius, enabled, spawns, boundary }: Arena, mapSize: number): MapArena | null {
  const points = spawns.flat().map((spot) => toPoint(spot, mapSize));
  return points.length === 0 ? null : { id, name, radius, enabled, boundary: boundaryOf({ boundary }, mapSize), ...centre(points) };
}

import { z } from 'zod';
import type { Bracket } from './brackets.ts';

/**
 * A place players are teleported to.
 * `map` uses 0 to 1 coordinates on the map image and lands on the ground.
 * `world` is an exact in-game position, needed for anything above ground level.
 */
export const positionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('map'), x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
  z.object({ kind: z.literal('world'), x: z.number(), y: z.number(), z: z.number() }),
]);
export type Position = z.infer<typeof positionSchema>;

export const settingsSchema = z.object({
  /** Link the Join button opens. Empty means it is built from the server's own join code. */
  joinUrl: z.string().max(500).default(''),
  hub: positionSchema.nullable().default(null),
  roundsToWin: z.number().int().min(1).max(10).default(3),
  acceptSeconds: z.number().int().min(5).max(60).default(15),
  voteSeconds: z.number().int().min(5).max(60).default(12),
  countdownSeconds: z.number().int().min(3).max(15).default(6),
  /** Time to let a teleport land before the fight goes live. */
  settleSeconds: z.number().min(0).max(10).default(1.5),
  returnSeconds: z.number().int().min(15).max(300).default(60),
  maxMatches: z.number().int().min(1).max(10).default(4),
  requireApp: z.boolean().default(false),
  requireAppSeconds: z.number().int().min(30).max(900).default(120),
  /** null until an admin has run the check. */
  multiTarget: z.boolean().nullable().default(null),
  /** Width of the whole map in the units ER:LC reports positions in. */
  mapSize: z.number().positive().default(5355),
  /** How old reported positions can be. Measured by the teleport check. */
  positionLagMs: z.number().min(1_000).max(30_000).default(3_000),
  voiceFullDistance: z.number().positive().default(45),
  voiceEnterDistance: z.number().positive().default(110),
  voiceLeaveDistance: z.number().positive().default(160),
  queueOpen: z.boolean().default(true),
  /** Points at which Warnings turn into a Game Ban, how long it lasts, and how long a Warning counts. */
  warningLimit: z.number().int().min(1).max(20).default(3),
  warningBanHours: z.number().int().min(1).max(24 * 365).default(24),
  warningDays: z.number().int().min(1).max(365).default(30),
});
export type Settings = z.infer<typeof settingsSchema>;
export const defaultSettings = (): Settings => settingsSchema.parse({});

export const arenaInputSchema = z.object({
  name: z.string().trim().min(2).max(40),
  imageUrl: z.string().trim().max(500).default(''),
  modes: z.array(z.enum(['1v1', '2v2', '3v3'])).min(1),
  enabled: z.boolean().default(true),
  /** Up to three Spawn Slots per team. The first one is used when the whole team is moved at once. */
  spawns: z.tuple([z.array(positionSchema).max(3), z.array(positionSchema).max(3)]),
  /** How far from the middle of the Arena a player can be before counting as gone. */
  radius: z.number().min(20).max(2000).default(200),
});
export type ArenaInput = z.infer<typeof arenaInputSchema>;
export interface Arena extends ArenaInput {
  id: string;
}

export const eventInputSchema = z.object({
  title: z.string().trim().min(3).max(60),
  description: z.string().trim().max(600).default(''),
  mode: z.enum(['1v1', '2v2', '3v3']),
  startsAt: z.number().int(),
  published: z.boolean().default(false),
  /** Teams sign up in the app and play a knockout. Without it an Event is only a date. */
  signUp: z.boolean().default(false),
  maxTeams: z.number().int().min(2).max(32).default(16),
  prize: z.string().trim().max(120).default(''),
});
export type EventInput = z.infer<typeof eventInputSchema>;

export interface EventTeam {
  id: string;
  name: string;
  players: { id: string; name: string; avatarUrl: string }[];
}
export interface CommunityEvent extends EventInput {
  id: string;
  teams: EventTeam[];
  /** null until staff start the Event. */
  bracket: Bracket | null;
  /** The Match each open place in the bracket is being played in, as `round:index`. */
  playing: Record<string, string>;
}

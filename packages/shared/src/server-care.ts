import { z } from 'zod';
import type { PlayerCard } from './protocol.ts';
import type { StaffName } from './staff.ts';

/** What owners set up for the Game Server itself: Safe Zones, limits, reminders and where RockHard Bot writes. */

/** In the units ER:LC reports, like the Zones staff draw. */
const point = z.object({ x: z.number().min(-1000).max(10_000), z: z.number().min(-1000).max(10_000) });
export const safeZoneInputSchema = z.object({
  name: z.string().trim().min(2).max(40),
  on: z.boolean().default(true),
  /** One Safe Zone can be several places. */
  areas: z.array(z.array(point).min(3).max(40)).min(1).max(10),
});
export type SafeZoneInput = z.output<typeof safeZoneInputSchema>;
export interface SafeZone extends SafeZoneInput {
  id: string;
}
/** What the overlay says to a Player in a Safe Zone. */
export interface ZoneNotice {
  name: string;
  /** Off when they shot into it from outside, so that only the kill is said. */
  inside: boolean;
  /** Set right after they killed somebody in it. `left` is how many more are only warned about, and -1 when this one was too many. */
  kill: { at: number; left: number; action: ZoneAction } | null;
}
export const ZONE_ACTIONS = ['warn', 'kick', 'ban'] as const;
export type ZoneAction = (typeof ZONE_ACTIONS)[number];

export const WEATHERS = ['clear', 'rain', 'thunderstorm', 'fog', 'snow'] as const;
export const GAME_TEAMS = ['Civilian', 'Police', 'Sheriff', 'Fire', 'DOT'] as const;
export type GameTeam = (typeof GAME_TEAMS)[number];

const discordId = z.string().regex(/^\d{5,25}$/);

/** An ER:LC team or a vehicle that only members with one of these Discord roles may use. */
export const limitSchema = z.object({
  kind: z.enum(['team', 'vehicle']),
  name: z.string().trim().min(2).max(60),
  roles: z.array(discordId).max(20),
});
export type GameLimit = z.output<typeof limitSchema>;

export const reminderSchema = z.object({
  text: z.string().trim().min(2).max(160),
  minutes: z.number().int().min(5).max(1440),
});

/** What RockHard Bot can write in a channel. */
export const POST_KINDS = [
  'call', 'kill', 'command', 'join', 'zone', 'punishment', 'report',
  'shift', 'afk', 'leave', 'infraction', 'promotion', 'feedback',
  'match', 'search', 'account', 'clan', 'event', 'store', 'staff',
] as const;
export type PostKind = (typeof POST_KINDS)[number];

/** Discord roles RockHard Bot gives and takes by itself. */
export const GIVEN_ROLES = ['inServer', 'onShift', 'onBreak', 'onLeave'] as const;
export type GivenRole = (typeof GIVEN_ROLES)[number];

export const careSettings = {
  zoneAction: z.enum(ZONE_ACTIONS).default('kick'),
  gameTime: z.number().int().min(0).max(23).nullable().default(null),
  gameWeather: z.enum(WEATHERS).nullable().default(null),
  reminders: z.array(reminderSchema).max(10).default([]),
  /** Kicks accounts called `all` or `others`, which every staff command would hit together with everybody else. */
  nameFilter: z.boolean().default(true),
  limits: z.array(limitSchema).max(50).default([]),
  /** Offered whenever staff type why. */
  readyReasons: z.array(z.string().trim().min(2).max(120)).max(30).default([]),
  /** The Roblox Group somebody has to be in before they can link. Empty means none. */
  robloxGroup: z.string().trim().regex(/^\d{0,15}$/, 'A Group is a number, as in the address of its page').default(''),
  shiftInGame: z.boolean().default(true),
  /** A Staff Rank from the lowest to the highest, each one a Discord role. */
  staffRanks: z.array(discordId).max(30).default([]),
  /** Minutes a Wave asks of a Discord role, when that is not the normal quota. */
  quotas: z.record(discordId, z.number().int().min(0).max(10_000)).refine((all) => Object.keys(all).length <= 50).default({}),
  /** When the first Wave began. Ending one early moves it. */
  waveFrom: z.number().int().min(0).default(Date.UTC(2026, 0, 4)),
  posts: z.partialRecord(z.enum(POST_KINDS), discordId).default({}),
  givenRoles: z.partialRecord(z.enum(GIVEN_ROLES), discordId).default({}),
};

/** Why somebody was removed, kept outside a Game Ban: by hand, from a Safe Zone, from an ER:LC team or before they have an account. */
export const PUNISHMENT_KINDS = ['kick', 'teamBan', 'bolo'] as const;
export type PunishmentKind = (typeof PUNISHMENT_KINDS)[number];
export interface Punishment {
  id: string;
  kind: PunishmentKind;
  robloxId: string;
  name: string;
  playerId: string | null;
  at: number;
  by: string;
  reason: string;
  evidence: string[];
  /** null has no end. A kick has none either. */
  until: number | null;
  team: GameTeam | null;
  /** When a Bolo found them. */
  metAt: number | null;
  undone: { at: number; by: string; reason: string } | null;
}
export const evidenceSchema = z
  .array(z.string().trim().max(500).regex(/^https:\/\/\S+$/, 'A link starts with https://'))
  .max(5)
  .default([]);

export interface RollbackRow {
  id: string;
  at: number;
  /** What was done and what takes it back. */
  did: string;
  undo: string;
}

/** Every sentence the backend asks RockHard Bot to write. The bot has the words, in `bot/server/src/services/desk.ts`. */
export const DESK_TEXTS = [
  'call', 'kill', 'command', 'join', 'left', 'zoneKill', 'zoneAction', 'warn', 'kick', 'ban', 'unban', 'teamBan', 'bolo', 'boloFound', 'undone', 'report',
  'shiftStart', 'shiftBreak', 'shiftBack', 'shiftEnd', 'afk', 'afkStill', 'afkBack', 'leaveAsk', 'leaveApproved', 'leaveDenied', 'leaveEnded',
  'infraction', 'infractionVoid', 'promotion', 'recommend', 'feedback', 'rollback',
  'matchStart', 'matchEnd', 'matchDraw', 'search', 'newPlayer', 'signedIn', 'linked',
  'clanNew', 'clanJoin', 'clanLeave', 'clanKick', 'clanGone', 'clanWar', 'eventJoin', 'bought', 'stars', 'staffDid',
] as const;
export type DeskText = (typeof DESK_TEXTS)[number];

/** What RockHard Bot fetches: things to write, who should have which role, and Staff Rank changes. */
export interface DeskPost {
  id: number;
  kind: PostKind;
  channel: string;
  /** Which sentence, and what goes in it. RockHard Bot has the texts. */
  text: DeskText;
  data: Record<string, string>;
}
export interface RankMove {
  id: number;
  discordId: string;
  give: string | null;
  take: string[];
}
export const deskQuestionSchema = z.object({
  channels: z.array(z.object({ id: discordId, name: z.string().max(100) })).max(1_000),
  /** The last thing that was carried out. */
  got: z.number().int().min(0),
});
export interface DeskAnswer {
  posts: DeskPost[];
  moves: RankMove[];
  /** By role, everybody who should have it. null while the game does not answer. */
  roles: Record<string, string[]> | null;
}

// ------------------------------------------------------------ the Staff Team

export interface Shift {
  id: string;
  startedAt: number;
  endedAt: number | null;
  /** Without the breaks. */
  workedMs: number;
  onBreak: boolean;
  /** Nobody is told off for it: it only shows. */
  afk: boolean;
}
export const LEAVE_STATES = ['pending', 'approved', 'denied', 'ended'] as const;
export interface Leave {
  id: string;
  player: StaffName;
  from: number;
  until: number;
  reason: string;
  state: (typeof LEAVE_STATES)[number];
  by: string | null;
}
export const INFRACTION_KINDS = ['notice', 'inactivity', 'warning', 'strike', 'demotion', 'termination'] as const;
export type InfractionKind = (typeof INFRACTION_KINDS)[number];
export interface Infraction {
  id: string;
  player: StaffName;
  kind: InfractionKind;
  at: number;
  by: string;
  reason: string;
  evidence: string[];
  /** null never runs out. */
  until: number | null;
  voided: { at: number; by: string } | null;
  counts: boolean;
}
export interface StaffPromotion {
  id: string;
  player: StaffName;
  at: number;
  by: string;
  from: string | null;
  to: string;
  reason: string;
}
export interface StaffFeedback {
  id: string;
  about: StaffName;
  /** Who wrote it. Only shown to those who may delete it. */
  from: StaffName | null;
  at: number;
  stars: number;
  text: string;
}
export const feedbackInputSchema = z.object({
  playerId: z.string().min(1).max(64),
  stars: z.number().int().min(1).max(5),
  text: z.string().trim().max(300).default(''),
});

export type QuotaState = 'met' | 'progress' | 'none' | 'leave' | 'free';
export interface TeamMember {
  player: PlayerCard;
  /** The name of their Staff Rank. */
  rank: string | null;
  rankIndex: number;
  since: number;
  shift: Shift | null;
  onLeaveUntil: number | null;
  /** Of the Wave that is shown. */
  workedMs: number;
  shifts: number;
  quotaMinutes: number;
  quota: QuotaState;
  infractions: number;
  /** null without any Feedback. */
  stars: number | null;
  ratings: number;
}
export interface TeamPage {
  wave: { from: number; until: number; back: number };
  /** Whoever is looking. */
  me: { id: string; shift: Shift | null };
  members: TeamMember[];
  leaves: Leave[];
  infractions: Infraction[];
  promotions: StaffPromotion[];
  feedback: StaffFeedback[];
  ranks: { id: string; name: string }[];
  /** People who were on the Staff Team and are not any more. */
  former: { player: StaffName; since: number; leftAt: number }[];
}
/** What the Rules can pick from. */
export interface DeskPage {
  channels: { id: string; name: string }[];
  roles: { id: string; name: string; color: string }[];
  connected: boolean;
}

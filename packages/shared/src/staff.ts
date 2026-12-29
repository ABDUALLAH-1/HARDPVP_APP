import { z } from 'zod';
import type { Ladder, Mode, TeamIndex } from './modes.ts';
import type { StaffRole } from './access.ts';
import type { MatchSummary, PlayerCard, PlayerProfile, PresenceState } from './protocol.ts';
import type { Wardrobe } from './cosmetics.ts';
import type { Skill } from './skill.ts';
import type { Punishment } from './server-care.ts';
import type { StarEntry } from './stars.ts';

/** What staff keep about a Player, and what Players ask of staff. */

export interface StaffName {
  id: string;
  name: string;
}

export interface Warning {
  id: string;
  at: number;
  by: StaffName;
  reason: string;
  points: number;
  /** Links to recordings and pictures. Missing in Warnings and Game Bans from before 0.3.0. */
  evidence?: string[];
  /** Why it was taken back. */
  removedWhy?: string;
  /** Taken back by staff, or already paid for with a Game Ban. Neither counts any more. */
  state: 'counts' | 'expired' | 'removed' | 'paid';
}
export interface StaffNote {
  id: string;
  at: number;
  by: StaffName;
  text: string;
}
export interface BanRecord {
  id: string;
  at: number;
  until: number | null;
  reason: string;
  by: string;
  evidence?: string[];
  lifted: { at: number; by: string; reason?: string } | null;
}

export const REPORT_KINDS = ['cheating', 'toxic', 'rules', 'trading', 'banner', 'other'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** The Match a Report is about, as it was when the Report was made. */
export interface ReportMatch {
  id: string;
  mode: Mode;
  ranked: boolean;
  arenaName: string;
  endedAt: number;
  score: [number, number];
  winner: TeamIndex | null;
  players: { id: string; name: string; team: TeamIndex; kills: number; deaths: number }[];
}
export interface Report {
  id: string;
  at: number;
  /** `app` and `game` come from Players. `watch` is HARDPVP noticing something odd by itself. */
  source: 'app' | 'game' | 'watch';
  kind: ReportKind;
  text: string;
  from: StaffName | null;
  about: StaffName[];
  match: ReportMatch | null;
  /** A link to a recording. Missing in Reports from before 0.1.13. */
  video?: string | null;
  /** The Profile Banner they uploaded, as it was when the Report was made. */
  banner?: string;
  closed: { at: number; by: StaffName; outcome: 'acted' | 'nothing'; answer: string } | null;
}
export const reportInputSchema = z.object({
  playerId: z.string().min(1).max(64),
  matchId: z.string().min(1).max(64).nullable().default(null),
  kind: z.enum(REPORT_KINDS),
  text: z.string().trim().max(500).default(''),
  video: z.string().trim().max(300).nullable().default(null),
});

export interface Appeal {
  id: string;
  at: number;
  player: StaffName;
  text: string;
  ban: { reason: string; until: number | null; at: number };
  closed: { at: number; by: string; accepted: boolean; answer: string } | null;
}
export const appealInputSchema = z.object({ text: z.string().trim().min(10).max(800) });

/** What a Player may see about their own standing. */
export interface OwnRecord {
  warnings: Omit<Warning, 'by'>[];
  points: number;
  limit: number;
  appeal: Appeal | null;
}

export interface PlayerFile {
  profile: PlayerProfile;
  robloxId: string | null;
  lastSeenAt: number;
  ban: { until: number | null; reason: string; by: string; at: number } | null;
  cooldownUntil: number | null;
  points: number;
  limit: number;
  warnings: Warning[];
  notes: StaffNote[];
  bans: BanRecord[];
  punishments: Punishment[];
  reports: Report[];
  appeals: Appeal[];
  matches: MatchSummary[];
  /** null before the first Ranked Match on that Ladder. Players never see theirs. */
  skill: Record<Ladder, Skill | null>;
  log: ServerLogRow[];
  stars: { balance: number; total: number; history: StarEntry[] };
  cosmetics: Wardrobe;
}

export interface StaffActivityRow {
  player: PlayerCard;
  staffRole: StaffRole | null;
  presence: PresenceState;
  lastSeenAt: number;
  /** All of the last 30 days. */
  actions: number;
  reports: number;
  warnings: number;
  commands: number;
}

export const LOG_KINDS = ['join', 'leave', 'command', 'call', 'kill'] as const;
export type LogKind = (typeof LOG_KINDS)[number];
export interface ServerLogRow {
  id: string;
  at: number;
  kind: LogKind;
  player: { robloxId: string; name: string; playerId: string | null; number: number | null };
  /** The command, who answered the call, or who was killed. */
  text: string;
}

/** Someone in the Game Server asked for a moderator. */
export interface ModCall {
  id: string;
  at: number;
  caller: { robloxId: string; name: string; playerId: string | null };
  answeredBy: string | null;
}

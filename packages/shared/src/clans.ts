import { z } from 'zod';
import type { Mode, TeamIndex } from './modes.ts';
import type { PlayerCard, PresenceState } from './protocol.ts';

export const clanInputSchema = z.object({
  name: z.string().trim().min(3).max(24),
  tag: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,5}$/, 'A tag is 2 to 5 letters or digits'),
  /** The Hard Stars the Player agreed to pay. */
  price: z.number().int().min(0).default(0),
});

export interface ClanCard {
  id: string;
  name: string;
  tag: string;
  members: number;
  points: number;
  wins: number;
  place: number;
}
export interface ClanView extends ClanCard {
  leaderId: string;
  createdAt: number;
  players: (PlayerCard & { presence: PresenceState })[];
  /** Only for the leader. */
  invited: PlayerCard[];
}
export interface ClansPage {
  clans: ClanCard[];
  mine: ClanView | null;
  invites: ClanCard[];
  /** The Clan wars of the viewer's Clan, the next one first. */
  wars: ClanWarView[];
}

export const CLAN_WAR_LENGTHS = [3, 5] as const;
/** How far ahead a Clan war can be planned. */
export const CLAN_WAR_AHEAD_DAYS = 30;
export const clanWarInputSchema = z.object({
  clanId: z.string().min(1).max(64),
  mode: z.enum(['1v1', '2v2', '3v3']),
  matches: z.union([z.literal(3), z.literal(5)]),
  startsAt: z.number().int(),
});
export type ClanWarInput = z.infer<typeof clanWarInputSchema>;

/**
 * asked: the other leader has not answered. agreed: it has a date, or is being played.
 * done: one Clan won, or both won the same number of Matches when the time was up.
 */
export type ClanWarState = 'asked' | 'agreed' | 'done' | 'off';
export interface ClanWarSide {
  clan: Pick<ClanCard, 'id' | 'name' | 'tag'>;
  /** The leader has chosen who plays the next Match. */
  ready: boolean;
  /** Who that is. Empty for the other Clan until both have chosen. */
  lineup: PlayerCard[];
}
export interface ClanWarView {
  id: string;
  state: ClanWarState;
  mode: Mode;
  matches: number;
  startsAt: number;
  /** When it is over even if not all Matches were played. */
  endsAt: number;
  /** The Clan that asked is first. */
  sides: [ClanWarSide, ClanWarSide];
  yourSide: TeamIndex;
  youLead: boolean;
  score: [number, number];
  winner: TeamIndex | null;
  /** The Match being played right now. */
  matchId: string | null;
  /** The points the winner got. */
  points: number;
}

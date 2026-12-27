import { z } from 'zod';
import type { PlayerCard, PresenceState } from './protocol.ts';

export const clanInputSchema = z.object({
  name: z.string().trim().min(3).max(24),
  tag: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,5}$/, 'A tag is 2 to 5 letters or digits'),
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
}

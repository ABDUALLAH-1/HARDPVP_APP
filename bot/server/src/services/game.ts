import { GAME_LEVELS } from '@rockhard/shared';
import { z } from 'zod';
import { loadEnv } from '../config/env.js';

const level = z.enum(GAME_LEVELS.map((l) => l.id)).nullable();
const rank = z.object({ level, label: z.string(), placementsLeft: z.number() });
/** Written by `apps/server/src/services/roster.ts`. Fields this bot does not know yet are ignored. */
const Roster = z.object({
  version: z.string(),
  players: z
    .array(
      z.object({
        discordId: z.string(),
        number: z.number(),
        robloxName: z.string(),
        ranks: z.object({ solo: rank, team: rank }),
        level,
      })
    )
    .nullable(),
});
export type Player = NonNullable<z.infer<typeof Roster>['players']>[number];

let version = '';
let players: Map<string, Player> | null = null;
let failing = false;

/**
 * Asks the backend of the app who the Players are. When it does not answer, the last list stays, so nobody
 * loses a role because the backend restarts.
 */
export async function refreshGame(): Promise<void> {
  const { gameUrl, gameKey } = loadEnv();
  if (!gameUrl || !gameKey) return;
  try {
    const res = await fetch(`${gameUrl}/bot/players?since=${encodeURIComponent(version)}`, {
      headers: { authorization: `Bearer ${gameKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`the backend answered ${res.status}`);
    const next = Roster.parse(await res.json());
    if (next.players) {
      players = new Map(next.players.map((player) => [player.discordId, player]));
      version = next.version;
    }
    if (failing) console.log('[RockHard Bot] The game answers again.');
    failing = false;
  } catch (err) {
    // Said once, not every 15 seconds.
    if (!failing) console.warn('[RockHard Bot] Could not read the Players of the game:', err);
    failing = true;
  }
}

/** Every Player by Discord account, or null as long as the game has not answered once. */
export const gamePlayers = (): ReadonlyMap<string, Player> | null => players;
/** Changes whenever a Player, a Roblox name or a Rank did. */
export const gameVersion = (): string => version;

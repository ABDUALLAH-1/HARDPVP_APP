import { GAME_LEVELS, GAME_ROLES, type GameRole } from '@rockhard/shared';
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

const NOBODY = { role: 'player' as GameRole, robloxId: null as string | null };
const Standing = z.object({ role: z.enum(GAME_ROLES), robloxId: z.string().nullable() });
export type GameStanding = z.infer<typeof Standing>;
const ROLE_FOR_MS = 20_000;
const standings = new Map<string, { until: number; standing: Promise<GameStanding> }>();

/** One question about, or order from, the person who is signed in to the dashboard. The backend decides what they may do. */
export async function askGame(
  discordId: string,
  question: { ask: 'role' | 'see' | 'do'; name?: string; input?: unknown; language?: string }
): Promise<{ status: number; body: unknown }> {
  const { gameUrl, gameKey } = loadEnv();
  const silent = {
    status: 503,
    body: { code: 'NO_GAME', message: 'The game does not answer. Try again in a moment.' },
  };
  if (!gameUrl || !gameKey) return silent;
  try {
    const res = await fetch(`${gameUrl}/bot/staff`, {
      method: 'POST',
      headers: { authorization: `Bearer ${gameKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ discordId, ...question }),
      signal: AbortSignal.timeout(15_000),
    });
    return { status: res.status, body: await res.json() };
  } catch {
    return silent;
  }
}

/**
 * The staff role someone has in the ER:LC server. It is asked again after 20 seconds, so a role that was taken away
 * soon stops opening the dashboard. Without an answer nobody is staff.
 */
export function gameStanding(discordId: string): Promise<GameStanding> {
  const now = Date.now();
  const known = standings.get(discordId);
  if (known && known.until > now) return known.standing;
  for (const [id, { until }] of standings) if (until <= now) standings.delete(id);
  const standing = askGame(discordId, { ask: 'role' }).then(({ body }) => Standing.safeParse(body).data ?? NOBODY);
  standings.set(discordId, { until: now + ROLE_FOR_MS, standing });
  return standing;
}

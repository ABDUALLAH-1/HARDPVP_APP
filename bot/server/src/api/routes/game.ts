import type { GameStatus } from '@rockhard/shared';
import type { Client } from 'discord.js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { askGame, gamePlayers } from '../../services/game.js';
import { requireGuildRbac } from '../middleware/auth.js';

/**
 * The staff pages of the game. This only says who is asking: the backend of the app checks their Staff Access and does the
 * work, exactly as it does for the app.
 */
async function passOn(ask: 'see' | 'do', name: string, input: unknown, req: FastifyRequest, reply: FastifyReply) {
  const language = req.headers['x-language'] === 'ar' ? 'ar' : 'en';
  const { status, body } = await askGame(req.authUser!.userId, { ask, name, input, language });
  if (status === 200) return (body as { result: unknown }).result ?? null;
  const { code, message } = body as { code?: string; message?: string };
  // A 401 would mean that the bot has the wrong key, not that this person has to sign in again.
  return reply.code(status === 401 ? 502 : status).send({ error: code ?? 'GAME_ERROR', message });
}

/** The staff pages of the game, and what the Players and Ranks pages say about the link with the app. */
export async function registerGameRoutes(app: FastifyInstance, discordClient: Client) {
  const staff = { preHandler: [requireGuildRbac(discordClient, 'overview', 'view')] };
  app.get<{ Params: { view: string } }>('/api/v1/guilds/:guildId/game/see/:view', staff, (req, reply) =>
    passOn('see', req.params.view, req.query, req, reply)
  );
  app.post<{ Params: { action: string } }>('/api/v1/guilds/:guildId/game/do/:action', staff, (req, reply) =>
    passOn('do', req.params.action, req.body ?? {}, req, reply)
  );

  for (const page of ['players', 'ranks'] as const) {
    app.get(
      `/api/v1/guilds/:guildId/${page}/status`,
      { preHandler: [requireGuildRbac(discordClient, page, 'view')] },
      async (req): Promise<GameStatus> => {
        const members = req.guildActor!.guild.members.cache;
        const players = gamePlayers();
        return {
          connected: players !== null,
          players: players?.size ?? 0,
          here: [...(players?.keys() ?? [])].filter((id) => members.has(id)).length,
        };
      }
    );
  }
}

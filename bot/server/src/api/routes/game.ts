import type { GameStatus } from '@rockhard/shared';
import type { Client } from 'discord.js';
import type { FastifyInstance } from 'fastify';
import { gamePlayers } from '../../services/game.js';
import { requireGuildRbac } from '../middleware/auth.js';

/** What the Players and Ranks pages say about the link with the app. */
export async function registerGameRoutes(app: FastifyInstance, discordClient: Client) {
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

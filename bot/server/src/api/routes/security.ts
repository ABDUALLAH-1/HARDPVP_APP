import { PermissionFlagsBits, type Client } from 'discord.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { postHoneypotNotice } from '../../bot/plugins/honeypot.js';
import { requireGuildRbac } from '../middleware/auth.js';

function badRequest(reply: FastifyReply, error: string, message: string) {
  return reply.code(400).send({ error, message });
}

export async function registerSecurityRoutes(app: FastifyInstance, discordClient: Client) {
  /** The Honeypot Channel removes accounts by banning them for a moment. */
  app.get(
    '/api/v1/guilds/:guildId/security',
    { preHandler: [requireGuildRbac(discordClient, 'security', 'view')] },
    async (req) => ({
      canBan: Boolean(req.guildActor!.guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)),
    })
  );

  app.post(
    '/api/v1/guilds/:guildId/security/honeypot-notice',
    { preHandler: [requireGuildRbac(discordClient, 'security', 'edit')] },
    async (req, reply) => {
      const cfg = req.guildConfig!;
      const { channelId } = cfg.security.honeypot;
      const channel = channelId ? await req.guildActor!.guild.channels.fetch(channelId).catch(() => null) : null;
      if (!channel?.isTextBased() || channel.isDMBased()) {
        return badRequest(reply, 'INVALID_CHANNEL', 'Pick and save a honeypot channel first.');
      }
      try {
        await postHoneypotNotice(channel, cfg);
      } catch {
        return badRequest(
          reply,
          'CANNOT_POST',
          "RockHard Bot can't post in that channel. Check its permissions there."
        );
      }
      return { ok: true };
    }
  );
}

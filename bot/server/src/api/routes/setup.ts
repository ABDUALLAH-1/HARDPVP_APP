import { PermissionFlagsBits, type Client } from 'discord.js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { recordUsageLog } from '../../services/usageLogService.js';
import { choiceProblem, MAKE, planSetup, SKIP } from '../../setup/plan.js';
import { getSetupJob, startSetup } from '../../setup/run.js';
import { requireGuildRbac } from '../middleware/auth.js';

const NEEDED: Array<[bigint, string]> = [
  [PermissionFlagsBits.ManageChannels, 'Manage Channels'],
  [PermissionFlagsBits.ManageRoles, 'Manage Roles'],
];

const SetupBody = z.strictObject({
  choices: z.record(z.string(), z.union([z.literal(MAKE), z.literal(SKIP), z.string().regex(/^\d{17,21}$/)])),
  giveMemberRole: z.boolean(),
});

/** Setup makes roles and decides who counts as staff, so it is for the owner and administrators. */
async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (req.guildActor?.isAdminOrManageGuild) return;
  return reply
    .code(403)
    .send({ error: 'ADMIN_REQUIRED', message: 'Only the server owner and administrators can use Setup.' });
}

export async function registerSetupRoutes(app: FastifyInstance, discordClient: Client) {
  app.get(
    '/api/v1/guilds/:guildId/setup',
    { preHandler: [requireGuildRbac(discordClient, 'settings', 'view'), requireAdmin] },
    async (req) => {
      const { guild } = req.guildActor!;
      const record = req.guildConfig!.setup;
      return {
        items: planSetup(guild, record),
        ranAt: record?.ranAt ?? null,
        formId: record?.posted.form ?? null,
        missingPermissions: NEEDED.filter(([bit]) => !guild.members.me?.permissions.has(bit)).map(([, name]) => name),
        job: getSetupJob(guild.id),
      };
    }
  );

  app.post(
    '/api/v1/guilds/:guildId/setup',
    { preHandler: [requireGuildRbac(discordClient, 'settings', 'edit'), requireAdmin] },
    async (req, reply) => {
      const { guild } = req.guildActor!;
      const parsed = SetupBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
      const problem = choiceProblem(guild, parsed.data.choices);
      if (problem) return reply.code(400).send({ error: 'INVALID_CHOICE', message: problem });
      const job = await startSetup(guild, parsed.data.choices, parsed.data.giveMemberRole);
      if (!job) return reply.code(409).send({ error: 'ALREADY_RUNNING', message: 'Setup is already running.' });
      await recordUsageLog({
        guildId: guild.id,
        kind: 'dashboard',
        actorId: req.authUser!.userId,
        actorTag: req.authUser!.username,
        summary: 'Ran Setup',
        dangerous: true,
      });
      return { job };
    }
  );
}

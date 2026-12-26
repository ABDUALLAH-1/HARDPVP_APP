import { slashNameProblem, syncSlashCommands, MAX_SLASH_CUSTOM } from '../../services/tools/slashCustom.js';
import type { Client } from 'discord.js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import {
  AutoReplySchema,
  BanAppealConfigSchema,
  AutoPurgeSchema,
  CustomCommandSchema,
  JoinVerificationConfigSchema,
  PlayersConfigSchema,
  RanksConfigSchema,
  PLUGINS_REGISTRY,
  SecurityConfigSchema,
  TicketsConfigSchema,
  type DashboardPageKey,
  type RbacAction,
} from '@rockhard/shared';
import {
  AutoReplyModel,
  CommandCategoryModel,
  CustomCommandModel,
  SavedMessageModel,
} from '../../db/models/Automation.js';
import { defaultSections } from '../../db/models/GuildConfig.js';
import { MemberNoteModel, ModCaseModel } from '../../db/models/Moderation.js';
import { editModCaseReason, voidModCase } from '../../services/caseService.js';
import { createCommandExport, resolveCommandExport } from '../../services/exportCodeService.js';
import { updateGuildConfig } from '../../services/guildConfigCache.js';
import { publishSavedMessage } from '../../services/savedMessages.js';
import { isTurnstileReady } from '../../services/turnstile.js';
import { recordUsageLog } from '../../services/usageLogService.js';
import { requireGuildRbac, runGuildRbacCheck } from '../middleware/auth.js';
import { originalSettings } from '../../services/originalSettings.js';
import {
  applySectionPatch,
  containsMongoOperators,
  isBodyTooLarge,
  isGuildChannel,
  isPlainObject,
  isSnowflake,
  OPTIONAL_SECTION_FIELDS,
  rejectUnsafeRoles,
  stripReserved,
  validateSectionPatch,
} from '../validation.js';

export const SECTION_PAGE_MAP: Record<string, DashboardPageKey> = {
  automod: 'automod',
  autoPunish: 'auto-punish',
  autoSlowmode: 'auto-slowmode',
  banAppeal: 'ban-appeal',
  joinVerification: 'join-verification',
  logging: 'logging',
  moderation: 'moderation',
  players: 'players',
  ranks: 'ranks',
  report: 'report',
  security: 'security',
  tickets: 'tickets',
};

/** Sections whose values are checked in full, not only by type. */
const SECTION_SCHEMAS: Record<string, z.ZodObject> = {
  banAppeal: BanAppealConfigSchema,
  joinVerification: JoinVerificationConfigSchema,
  players: PlayersConfigSchema,
  ranks: RanksConfigSchema,
  security: SecurityConfigSchema,
  tickets: TicketsConfigSchema,
};

/** RBAC for /config/:section uses the plugin's own page key, not "overview". */
function requireSectionRbac(discordClient: Client, action: RbacAction) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const { section } = req.params as { section: string };
    const pageKey = SECTION_PAGE_MAP[section];
    if (!pageKey) {
      return reply.code(404).send({ error: 'UNKNOWN_CONFIG_SECTION' });
    }
    await runGuildRbacCheck(discordClient, req, reply, pageKey, action);
  };
}

function badRequest(reply: FastifyReply, error: string, message: string) {
  return reply.code(400).send({ error, message });
}

/** "autoPunish" -> "Auto Punish" */
const pluginNameOf = (section: string) =>
  PLUGINS_REGISTRY.find((p) => p.id.replaceAll('-', '') === section.toLowerCase())?.defaultName ?? section;

function log(req: FastifyRequest, summary: string, dangerous = false) {
  const { guildId } = req.params as { guildId: string };
  return recordUsageLog({
    guildId,
    kind: 'dashboard',
    actorId: req.authUser!.userId,
    actorTag: req.authUser!.username,
    summary: summary.slice(0, 200),
    dangerous,
  });
}

/** Common checks for free-form document bodies (custom commands, auto replies, saved messages). */
function sanitizeDocBody(req: FastifyRequest, reply: FastifyReply): Record<string, unknown> | null {
  const raw = req.body;
  if (!isPlainObject(raw)) {
    void badRequest(reply, 'VALIDATION_ERROR', 'Request body must be an object.');
    return null;
  }
  if (isBodyTooLarge(raw)) {
    void badRequest(reply, 'BODY_TOO_LARGE', 'This item is too large.');
    return null;
  }
  if (containsMongoOperators(raw)) {
    void badRequest(reply, 'VALIDATION_ERROR', 'Field names may not start with "$".');
    return null;
  }
  return stripReserved(raw, ['publishedChannelId', 'publishedMessageId', 'messageId', 'lastMessageId']);
}

function checkName(body: Record<string, unknown>, required: boolean): string | null {
  if (body.name === undefined) return required ? 'A name is required.' : null;
  if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 100) {
    return 'Name must be 1-100 characters.';
  }
  return null;
}

function checkChannel(req: FastifyRequest, body: Record<string, unknown>, required: boolean): string | null {
  if (body.channelId === undefined) return required ? 'A channel is required.' : null;
  if (!isGuildChannel(req.guildActor!.guild, body.channelId)) return 'Channel must be a channel in this server.';
  return null;
}

/** Why this command cannot be a slash command in this server, or null. */
async function slashProblem(
  guildId: string,
  cmd: { name: string; trigger: string },
  id?: string
): Promise<string | null> {
  if (cmd.trigger === 'typed') return null;
  const name = slashNameProblem(cmd.name);
  if (name) return name;
  const others = await CustomCommandModel.countDocuments({
    guildId,
    trigger: { $in: ['slash', 'both'] },
    ...(id ? { _id: { $ne: id } } : {}),
  });
  return others >= MAX_SLASH_CUSTOM ? 'A server can have 50 slash custom commands.' : null;
}

export async function registerPluginRoutes(app: FastifyInstance, discordClient: Client) {
  // 1. Generic section config GET & PATCH across all configurable plugins
  app.get(
    '/api/v1/guilds/:guildId/config/:section',
    { preHandler: [requireSectionRbac(discordClient, 'view')] },
    async (req) => {
      const { section } = req.params as { section: string };
      const cfg = req.guildConfig as unknown as Record<string, unknown>;
      return { section, data: cfg[section] };
    }
  );

  // For "Back to original": the page shows these values, and staff save them like any other change.
  app.get(
    '/api/v1/guilds/:guildId/config/:section/original',
    { preHandler: [requireSectionRbac(discordClient, 'view')] },
    async (req) => {
      const { section } = req.params as { section: string };
      return { section, data: (originalSettings(req.guildConfig!) as unknown as Record<string, unknown>)[section] };
    }
  );

  app.patch(
    '/api/v1/guilds/:guildId/config/:section',
    { preHandler: [requireSectionRbac(discordClient, 'edit')] },
    async (req, reply) => {
      const { guildId, section } = req.params as { guildId: string; section: string };
      const body = req.body;
      if (!isPlainObject(body)) return badRequest(reply, 'VALIDATION_ERROR', 'Request body must be an object.');
      if (isBodyTooLarge(body)) return badRequest(reply, 'BODY_TOO_LARGE', 'These settings are too large.');
      if (containsMongoOperators(body))
        return badRequest(reply, 'VALIDATION_ERROR', 'Field names may not start with "$".');

      const existing = ((req.guildConfig as unknown as Record<string, unknown>)[section] ?? {}) as Record<
        string,
        unknown
      >;
      const defaults = (defaultSections()[section] ?? {}) as Record<string, unknown>;
      const optional = OPTIONAL_SECTION_FIELDS[section];
      const shapeError = validateSectionPatch({ ...defaults, ...existing }, body, optional);
      if (shapeError) return reply.code(400).send(shapeError);

      const schema = SECTION_SCHEMAS[section];
      if (schema) {
        const parsed = schema.partial().safeParse(applySectionPatch({}, body, optional));
        if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
      }
      if (section === 'joinVerification' && body.method === 'website' && !isTurnstileReady()) {
        return badRequest(
          reply,
          'WEBSITE_CHECK_NOT_READY',
          'The website check needs the Cloudflare Turnstile keys in the .env file of the bot first.'
        );
      }

      // Granting moderator powers is itself a privilege: only Discord admins may change it.
      if (
        section === 'moderation' &&
        body.moderatorRoles !== undefined &&
        JSON.stringify(body.moderatorRoles) !== JSON.stringify(existing.moderatorRoles ?? []) &&
        !req.guildActor!.isAdminOrManageGuild
      ) {
        return reply.code(403).send({
          error: 'ADMIN_REQUIRED',
          message: 'Only server administrators can change which roles count as moderators.',
        });
      }

      if (section === 'moderation' && body.autoPurge !== undefined) {
        const rules = AutoPurgeSchema.safeParse(body.autoPurge);
        if (!rules.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: rules.error.issues });
        // It deletes messages by itself, so only administrators set it up.
        if (
          JSON.stringify(body.autoPurge) !== JSON.stringify(existing.autoPurge ?? []) &&
          !req.guildActor!.isAdminOrManageGuild
        ) {
          return reply
            .code(403)
            .send({ error: 'ADMIN_REQUIRED', message: 'Only server administrators can change auto-purge.' });
        }
        const { guild } = req.guildActor!;
        if (rules.data.some((r) => r.channelId && !isGuildChannel(guild, r.channelId))) {
          return badRequest(reply, 'INVALID_CHANNEL', 'Pick a channel from this server.');
        }
      }

      // Settings must not hand out roles above the editor.
      if (rejectUnsafeRoles(req, reply, body)) return;

      const merged = applySectionPatch(existing, body, optional);
      const updated = await updateGuildConfig(guildId, { $set: { [section]: merged } });

      await log(
        req,
        `Updated settings of "${pluginNameOf(section)}"`,
        ['automod', 'moderation', 'autoPunish', 'security', 'joinVerification'].includes(section)
      );

      return { section, data: (updated as unknown as Record<string, unknown>)[section] };
    }
  );

  // 2. Custom Commands + Categories + Export/Import
  app.get(
    '/api/v1/guilds/:guildId/custom-commands',
    { preHandler: [requireGuildRbac(discordClient, 'custom-commands', 'view')] },
    async (req) => {
      const { guildId } = req.params as { guildId: string };
      const [commands, categories] = await Promise.all([
        CustomCommandModel.find({ guildId }).sort({ name: 1 }).lean(),
        CommandCategoryModel.find({ guildId }).sort({ name: 1 }).lean(),
      ]);
      return { commands, categories };
    }
  );

  app.post(
    '/api/v1/guilds/:guildId/custom-commands',
    { preHandler: [requireGuildRbac(discordClient, 'custom-commands', 'create')] },
    async (req, reply) => {
      const { guildId } = req.params as { guildId: string };
      const parsed = CustomCommandSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
      }
      const data = parsed.data as Record<string, unknown>;
      if (data.responseChannelId && !isGuildChannel(req.guildActor!.guild, data.responseChannelId)) {
        return badRequest(reply, 'INVALID_CHANNEL', 'Response channel must be a channel in this server.');
      }
      const refused = await slashProblem(guildId, parsed.data);
      if (refused) return badRequest(reply, 'VALIDATION_ERROR', refused);
      const created = await CustomCommandModel.create({ ...data, guildId });
      void syncSlashCommands(req.guildActor!.guild);
      await log(req, `Created custom command "${parsed.data.name}"`);
      return { command: created.toObject() };
    }
  );

  app.put(
    '/api/v1/guilds/:guildId/custom-commands/:cmdId',
    { preHandler: [requireGuildRbac(discordClient, 'custom-commands', 'edit')] },
    async (req, reply) => {
      const { guildId, cmdId } = req.params as { guildId: string; cmdId: string };
      const parsed = CustomCommandSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
      }
      const data = parsed.data as Record<string, unknown>;
      if (data.responseChannelId && !isGuildChannel(req.guildActor!.guild, data.responseChannelId)) {
        return badRequest(reply, 'INVALID_CHANNEL', 'Response channel must be a channel in this server.');
      }
      const refused = await slashProblem(guildId, parsed.data, cmdId);
      if (refused) return badRequest(reply, 'VALIDATION_ERROR', refused);
      const updated = await CustomCommandModel.findOneAndUpdate(
        { _id: cmdId, guildId },
        { $set: data },
        { returnDocument: 'after' }
      ).lean();
      if (!updated) return reply.code(404).send({ error: 'NOT_FOUND' });
      await log(req, `Edited custom command "${parsed.data.name}"`);
      void syncSlashCommands(req.guildActor!.guild);
      return { command: updated };
    }
  );

  app.delete(
    '/api/v1/guilds/:guildId/custom-commands/:cmdId',
    { preHandler: [requireGuildRbac(discordClient, 'custom-commands', 'delete')] },
    async (req) => {
      const { guildId, cmdId } = req.params as { guildId: string; cmdId: string };
      const res = await CustomCommandModel.deleteOne({ _id: cmdId, guildId });
      if (res.deletedCount) await log(req, 'Deleted a custom command');
      void syncSlashCommands(req.guildActor!.guild);
      return { ok: true };
    }
  );

  app.post(
    '/api/v1/guilds/:guildId/custom-commands/:cmdId/export',
    { preHandler: [requireGuildRbac(discordClient, 'custom-commands', 'view')] },
    async (req, reply) => {
      const { guildId, cmdId } = req.params as { guildId: string; cmdId: string };
      const cmd = await CustomCommandModel.findOne({ _id: cmdId, guildId }).lean<Record<string, unknown> | null>();
      if (!cmd) return reply.code(404).send({ error: 'NOT_FOUND' });
      const { _id, guildId: _g, createdAt, updatedAt, responseChannelId, ...cleanPayload } = cmd;
      void _id;
      void _g;
      void createdAt;
      void updatedAt;
      void responseChannelId; // channel ids are server-specific; don't leak them into shared exports
      const code = await createCommandExport(String(cmdId), cleanPayload);
      return { code };
    }
  );

  app.post(
    '/api/v1/guilds/:guildId/custom-commands/import',
    { preHandler: [requireGuildRbac(discordClient, 'custom-commands', 'create')] },
    async (req, reply) => {
      const { code } = (req.body ?? {}) as { code?: unknown };
      if (typeof code !== 'string' || !code.trim() || code.length > 64)
        return reply.code(400).send({ error: 'MISSING_CODE' });
      const payload = await resolveCommandExport(code.trim());
      if (!payload) return reply.code(404).send({ error: 'EXPORT_NOT_FOUND' });
      return { template: payload };
    }
  );

  app.post(
    '/api/v1/guilds/:guildId/custom-commands/categories',
    { preHandler: [requireGuildRbac(discordClient, 'custom-commands', 'create')] },
    async (req) => {
      const { guildId } = req.params as { guildId: string };
      const { name } = (req.body ?? {}) as { name?: unknown };
      const clean = typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : 'General';
      const created = await CommandCategoryModel.create({ guildId, name: clean });
      return { category: created.toObject() };
    }
  );

  // 3. Auto Reply CRUD
  app.get(
    '/api/v1/guilds/:guildId/auto-replies',
    { preHandler: [requireGuildRbac(discordClient, 'auto-reply', 'view')] },
    async (req) => {
      const { guildId } = req.params as { guildId: string };
      return { items: await AutoReplyModel.find({ guildId }).sort({ createdAt: -1 }).lean() };
    }
  );

  app.post(
    '/api/v1/guilds/:guildId/auto-replies',
    { preHandler: [requireGuildRbac(discordClient, 'auto-reply', 'create')] },
    async (req, reply) => {
      const { guildId } = req.params as { guildId: string };
      const parsed = AutoReplySchema.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
      const data = parsed.data as Record<string, unknown>;
      if (data.responseChannelId && !isGuildChannel(req.guildActor!.guild, data.responseChannelId)) {
        return badRequest(reply, 'INVALID_CHANNEL', 'Response channel must be a channel in this server.');
      }
      const created = await AutoReplyModel.create({ ...data, guildId });
      await log(req, `Created auto reply "${parsed.data.name}"`);
      return { item: created.toObject() };
    }
  );

  app.put(
    '/api/v1/guilds/:guildId/auto-replies/:id',
    { preHandler: [requireGuildRbac(discordClient, 'auto-reply', 'edit')] },
    async (req, reply) => {
      const { guildId, id } = req.params as { guildId: string; id: string };
      const parsed = AutoReplySchema.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
      const data = parsed.data as Record<string, unknown>;
      if (data.responseChannelId && !isGuildChannel(req.guildActor!.guild, data.responseChannelId)) {
        return badRequest(reply, 'INVALID_CHANNEL', 'Response channel must be a channel in this server.');
      }
      const updated = await AutoReplyModel.findOneAndUpdate(
        { _id: id, guildId },
        { $set: data },
        { returnDocument: 'after' }
      ).lean();
      if (!updated) return reply.code(404).send({ error: 'NOT_FOUND' });
      await log(req, `Edited auto reply "${parsed.data.name}"`);
      return { item: updated };
    }
  );

  app.delete(
    '/api/v1/guilds/:guildId/auto-replies/:id',
    { preHandler: [requireGuildRbac(discordClient, 'auto-reply', 'delete')] },
    async (req) => {
      const { guildId, id } = req.params as { guildId: string; id: string };
      const res = await AutoReplyModel.deleteOne({ _id: id, guildId });
      if (res.deletedCount) await log(req, 'Deleted an auto reply');
      return { ok: true };
    }
  );

  // 4. Message Builder Saved Messages CRUD & Publish
  app.get(
    '/api/v1/guilds/:guildId/messages',
    { preHandler: [requireGuildRbac(discordClient, 'message-builder', 'view')] },
    async (req) => ({
      items: await SavedMessageModel.find({ guildId: (req.params as { guildId: string }).guildId }).lean(),
    })
  );

  app.post(
    '/api/v1/guilds/:guildId/messages',
    { preHandler: [requireGuildRbac(discordClient, 'message-builder', 'create')] },
    async (req, reply) => {
      const { guildId } = req.params as { guildId: string };
      const body = sanitizeDocBody(req, reply);
      if (!body) return;
      const problem = checkName(body, true) ?? checkChannel(req, body, true);
      if (problem) return badRequest(reply, 'VALIDATION_ERROR', problem);
      const created = await SavedMessageModel.create({ ...body, guildId });
      await log(req, `Created saved message "${String(body.name)}"`);
      return { item: created.toObject() };
    }
  );

  app.put(
    '/api/v1/guilds/:guildId/messages/:id',
    { preHandler: [requireGuildRbac(discordClient, 'message-builder', 'edit')] },
    async (req, reply) => {
      const { guildId, id } = req.params as { guildId: string; id: string };
      const body = sanitizeDocBody(req, reply);
      if (!body) return;
      const problem = checkName(body, false) ?? checkChannel(req, body, false);
      if (problem) return badRequest(reply, 'VALIDATION_ERROR', problem);
      const updated = await SavedMessageModel.findOneAndUpdate(
        { _id: id, guildId },
        { $set: { ...body, hasUnpublishedChanges: true } },
        { returnDocument: 'after' }
      ).lean();
      if (!updated) return reply.code(404).send({ error: 'NOT_FOUND' });
      await log(req, `Updated saved message "${updated.name}"`);
      return { item: updated };
    }
  );

  app.post(
    '/api/v1/guilds/:guildId/messages/:id/publish',
    { preHandler: [requireGuildRbac(discordClient, 'message-builder', 'edit')] },
    async (req, reply) => {
      const { guildId, id } = req.params as { guildId: string; id: string };
      const doc = await SavedMessageModel.findOne({ _id: id, guildId });
      if (!doc) return reply.code(404).send({ error: 'NOT_FOUND' });

      const posted = await publishSavedMessage(req.guildActor!.guild, doc);
      if (!posted) return reply.code(400).send({ error: 'INVALID_CHANNEL' });
      await log(req, `${posted.edited ? 'Updated published message' : 'Published message'} "${doc.name}"`);
      return { ok: true, ...posted };
    }
  );

  app.delete(
    '/api/v1/guilds/:guildId/messages/:id',
    { preHandler: [requireGuildRbac(discordClient, 'message-builder', 'delete')] },
    async (req) => {
      const { guildId, id } = req.params as { guildId: string; id: string };
      const res = await SavedMessageModel.deleteOne({ _id: id, guildId });
      if (res.deletedCount) await log(req, 'Deleted a saved message');
      return { ok: true };
    }
  );

  // 5. Moderation Cases & Notes
  app.get(
    '/api/v1/guilds/:guildId/cases',
    { preHandler: [requireGuildRbac(discordClient, 'moderation', 'view')] },
    async (req) => {
      const { guildId } = req.params as { guildId: string };
      const { userId } = req.query as { userId?: string };
      const filter: Record<string, unknown> = { guildId };
      const targetId = isSnowflake(userId) ? userId : undefined;
      if (targetId) filter.targetId = targetId;
      const [cases, notes] = await Promise.all([
        ModCaseModel.find(filter).sort({ caseNumber: -1 }).limit(100).lean(),
        targetId ? MemberNoteModel.find({ guildId, targetId }).sort({ createdAt: -1 }).lean() : Promise.resolve([]),
      ]);
      return { cases, notes };
    }
  );

  app.patch(
    '/api/v1/guilds/:guildId/cases/:caseNum',
    { preHandler: [requireGuildRbac(discordClient, 'moderation', 'edit')] },
    async (req, reply) => {
      const { guildId, caseNum } = req.params as { guildId: string; caseNum: string };
      const num = Number(caseNum);
      const { reason } = (req.body ?? {}) as { reason?: unknown };
      if (!Number.isInteger(num) || num < 1)
        return badRequest(reply, 'INVALID_CASE', 'Case number must be a positive whole number.');
      if (typeof reason !== 'string' || !reason.trim() || reason.length > 1024) {
        return badRequest(reply, 'VALIDATION_ERROR', 'Reason must be 1-1024 characters.');
      }
      const item = await editModCaseReason(guildId, num, reason.trim());
      if (!item) return reply.code(404).send({ error: 'NOT_FOUND' });
      await log(req, `Edited reason of case #${num}`, true);
      return { item };
    }
  );

  app.post(
    '/api/v1/guilds/:guildId/cases/:caseNum/void',
    { preHandler: [requireGuildRbac(discordClient, 'moderation', 'delete')] },
    async (req, reply) => {
      const { guildId, caseNum } = req.params as { guildId: string; caseNum: string };
      const num = Number(caseNum);
      if (!Number.isInteger(num) || num < 1)
        return badRequest(reply, 'INVALID_CASE', 'Case number must be a positive whole number.');
      const item = await voidModCase(guildId, num, req.authUser!.userId);
      if (!item) return reply.code(404).send({ error: 'NOT_FOUND' });
      await log(req, `Voided case #${num}`, true);
      return { item };
    }
  );
}

import { ChannelType, PermissionsBitField, type Client } from 'discord.js';
import type { FastifyInstance } from 'fastify';
import {
  DASHBOARD_PAGE_KEYS,
  PLUGINS_REGISTRY,
  type DashboardPageKey,
  type PluginId,
  type RbacAction,
} from '@rockhard/shared';
import { updateGuildConfig } from '../../services/guildConfigCache.js';
import { getUsageLogs, recordUsageLog, type UsageLogKind } from '../../services/usageLogService.js';
import { actorCan, requireGuildRbac } from '../middleware/auth.js';

export async function registerGuildRoutes(app: FastifyInstance, discordClient: Client) {
  app.get(
    '/api/v1/guilds/:guildId/summary',
    { preHandler: [requireGuildRbac(discordClient, 'overview', 'view')] },
    async (req) => {
      const { guildId } = req.params as { guildId: string };
      const guild = discordClient.guilds.cache.get(guildId)!;
      const cfg = req.guildConfig!;
      const user = req.authUser!;

      const actor = req.guildActor!;
      const { isOwner } = actor;
      const can = (page: DashboardPageKey, action: RbacAction) => actorCan(cfg, actor, user.userId, page, action);
      const permissionsByPage = Object.fromEntries(
        DASHBOARD_PAGE_KEYS.map((page) => [
          page,
          {
            view: can(page, 'view'),
            create: can(page, 'create'),
            edit: can(page, 'edit'),
            delete: can(page, 'delete'),
          },
        ])
      );

      // Game staff who open no Plugin page have no use for the channels and roles, some of which they may not see on Discord.
      const lists = DASHBOARD_PAGE_KEYS.some((page) => page !== 'overview' && can(page, 'view'));

      const channels = [...(lists ? guild.channels.cache.values() : [])]
        .map((c) => ({
          id: c.id,
          name: c.name,
          type: c.type,
          parentId: c.parentId,
          position: 'rawPosition' in c ? c.rawPosition : 0,
          isCategory: c.type === ChannelType.GuildCategory,
          isText: c.isTextBased(),
          nsfw: 'nsfw' in c ? Boolean(c.nsfw) : false,
        }))
        .sort((a, b) => a.position - b.position);

      const botTop = guild.members.me?.roles.highest.position ?? 0;
      const roles = [...(lists ? guild.roles.cache.values() : [])]
        .filter((r) => r.id !== guild.id)
        .map((r) => ({
          id: r.id,
          name: r.name,
          color: r.hexColor,
          position: r.position,
          managed: r.managed,
          aboveBot: r.position >= botTop,
          hasDangerousPerms:
            r.permissions.has(PermissionsBitField.Flags.Administrator) ||
            r.permissions.has(PermissionsBitField.Flags.ManageGuild),
          memberCount: r.members.size,
        }))
        .sort((a, b) => b.position - a.position);

      const emojis = [...(lists ? guild.emojis.cache.values() : [])].map((e) => ({
        id: e.id,
        name: e.name || 'emoji',
        animated: Boolean(e.animated),
        url: e.imageURL(),
      }));

      const stickers = [...(lists ? guild.stickers.cache.values() : [])].map((s) => ({
        id: s.id,
        name: s.name,
        url: s.url,
      }));

      return {
        guild: {
          id: guild.id,
          name: guild.name,
          iconUrl: guild.iconURL({ size: 128 }),
          memberCount: guild.memberCount,
          boostCount: guild.premiumSubscriptionCount ?? 0,
          premiumTier: guild.premiumTier,
          ownerId: guild.ownerId,
          isOwner,
        },
        stats: {
          enabledPluginCount: PLUGINS_REGISTRY.filter((p) => cfg.enabledPlugins?.[p.id]).length,
          totalPlugins: PLUGINS_REGISTRY.length,
        },
        enabledPlugins: cfg.enabledPlugins,
        core: cfg.core,
        permissionsByPage,
        game: { role: actor.gameRole, robloxId: actor.robloxId },
        channels,
        roles,
        emojis,
        stickers,
      };
    }
  );

  app.patch(
    '/api/v1/guilds/:guildId/plugins/:pluginId/toggle',
    { preHandler: [requireGuildRbac(discordClient, 'overview', 'edit')] },
    async (req, reply) => {
      const { guildId, pluginId } = req.params as { guildId: string; pluginId: PluginId };
      const { enabled } = (req.body ?? {}) as { enabled?: boolean };
      const meta = PLUGINS_REGISTRY.find((p) => p.id === pluginId);
      if (!meta) {
        return reply.code(404).send({ error: 'PLUGIN_NOT_FOUND' });
      }
      if (pluginId === 'settings') {
        return reply.code(400).send({ error: 'CANNOT_DISABLE_CORE_SETTINGS' });
      }

      const nextVal = typeof enabled === 'boolean' ? enabled : !req.guildConfig!.enabledPlugins[pluginId];
      const updated = await updateGuildConfig(guildId, {
        $set: { [`enabledPlugins.${pluginId}`]: nextVal },
      });

      await recordUsageLog({
        guildId,
        kind: 'dashboard',
        actorId: req.authUser!.userId,
        actorTag: req.authUser!.username,
        summary: `${nextVal ? 'Enabled' : 'Disabled'} plugin "${meta.defaultName}"`,
        dangerous: false,
      });

      return { enabledPlugins: updated.enabledPlugins };
    }
  );

  app.get(
    '/api/v1/guilds/:guildId/usage-logs',
    { preHandler: [requireGuildRbac(discordClient, 'usage-logs', 'view')] },
    async (req) => {
      const { guildId } = req.params as { guildId: string };
      const { kind } = req.query as { kind?: UsageLogKind };
      const logs = await getUsageLogs(guildId, kind);
      return { logs };
    }
  );
}

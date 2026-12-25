import type { DashboardPageKey, RbacEntry, RbacPagePerms } from '@rockhard/shared';
import { DASHBOARD_PAGE_KEYS, GAME_LEVELS } from '@rockhard/shared';
import { defaultSections, type GuildConfigDoc } from '../db/models/GuildConfig.js';
import { translateDefaultTexts } from '../i18n/defaultTexts.js';
import { languageOf } from '../i18n/index.js';
import type { ChannelKey, RoleKey } from './blueprint.js';

export interface SetupIds {
  channels: Partial<Record<ChannelKey, string>>;
  roles: Partial<Record<RoleKey, string>>;
  /** Where the channels of new Tickets go. */
  helpCategoryId?: string | null;
}

const ALL: RbacPagePerms = { view: true, create: true, edit: true, delete: true };
/** Only owners reach these: a hacked admin account must not be able to switch the protection off. */
const OWNERS_ONLY: DashboardPageKey[] = ['security', 'settings', 'server-backup'];

/** The table in docs/BOT.md. */
function dashboardAccess({ roles }: SetupIds): RbacEntry[] {
  const entry = (key: RoleKey, pages: RbacEntry['pages']): RbacEntry[] =>
    roles[key] ? [{ id: `setup-${key}`, targetType: 'role', targetId: roles[key], pages }] : [];
  const pagesOf = (keys: readonly DashboardPageKey[], perms: RbacPagePerms) =>
    Object.fromEntries(keys.map((key) => [key, { ...perms }]));
  return [
    ...entry(
      'admin',
      pagesOf(
        DASHBOARD_PAGE_KEYS.filter((key) => !OWNERS_ONLY.includes(key)),
        ALL
      )
    ),
    ...entry('moderator', { overview: { view: true }, tickets: { ...ALL }, report: { ...ALL } }),
    ...entry('helper', pagesOf(['overview', 'tickets', 'report'], { view: true })),
  ];
}

/**
 * Puts the channels and roles of Setup into the settings that are still empty.
 * What staff already picked stays, so running Setup again never undoes their work.
 */
export function wireSettings(before: GuildConfigDoc, ids: SetupIds): GuildConfigDoc {
  const cfg = structuredClone(before);
  const { channels, roles } = ids;
  const pick = (...keys: RoleKey[]) => keys.flatMap((key) => roles[key] ?? []);
  const orIfEmpty = (now: string[], next: string[]) => (now.length > 0 ? now : next);

  cfg.dashboardPermissions.managerRoles = orIfEmpty(cfg.dashboardPermissions.managerRoles, pick('owner'));
  if (cfg.dashboardPermissions.entries.length === 0) cfg.dashboardPermissions.entries = dashboardAccess(ids);

  cfg.moderation.modlogChannelId ||= channels['mod-log'];
  cfg.moderation.moderatorRoles = orIfEmpty(cfg.moderation.moderatorRoles, pick('owner', 'admin', 'moderator'));
  cfg.logging.defaultChannelId ||= channels['mod-log'];
  cfg.security.logChannelId ||= channels['mod-log'];
  cfg.security.alertRoles = orIfEmpty(cfg.security.alertRoles, pick('owner', 'admin'));

  cfg.joinVerification.channelId ||= channels.rules;
  cfg.joinVerification.verifiedRoleId ||= roles.member;
  cfg.joinVerification.logChannelId ||= channels['mod-log'];

  cfg.players.linkedRoleId ||= roles.linked;
  for (const { id } of GAME_LEVELS) if (roles[id]) cfg.ranks.roles[id] ??= roles[id];
  cfg.ranks.channelId ||= channels.promotions;

  cfg.report.queueChannelId ||= channels.reports;
  cfg.report.notifyRoles = orIfEmpty(cfg.report.notifyRoles, pick('moderator'));
  cfg.banAppeal.logChannelId ||= channels.appeals;
  cfg.banAppeal.alertRoles = orIfEmpty(cfg.banAppeal.alertRoles, pick('admin'));

  cfg.suggestions.channelId ||= channels.suggestions;
  cfg.suggestions.managerRoles = orIfEmpty(cfg.suggestions.managerRoles, pick('owner', 'admin'));
  cfg.giveaways.managerRoles = orIfEmpty(cfg.giveaways.managerRoles, pick('owner', 'admin'));

  cfg.tickets.transcriptChannelId ||= channels.transcripts;
  for (const type of cfg.tickets.types) {
    type.categoryId ||= ids.helpCategoryId ?? null;
    type.staffRoles = orIfEmpty(type.staffRoles, pick('owner', 'admin', 'moderator', 'helper'));
  }
  const panel = cfg.tickets.panels.find((p) => p.id === 'main');
  if (panel) panel.channelId ||= channels.support ?? null;

  const creator = cfg.voice.creators.find((c) => c.id === 'main');
  if (creator) creator.channelId ||= channels['create-room'] ?? null;
  const joined = cfg.welcome.messages.find((m) => m.id === 'join');
  if (joined && !joined.sendInDm) joined.channelId ||= channels.welcome;
  return cfg;
}

/** The settings as RockHard Bot arrived with them, with the channels and roles of the last Setup. */
export function originalSettings(cfg: GuildConfigDoc): GuildConfigDoc {
  const arabic = structuredClone(defaultSections()) as unknown as GuildConfigDoc;
  const fresh = { ...arabic, ...translateDefaultTexts(arabic, languageOf(cfg)) };
  fresh.core.language = languageOf(cfg);
  return cfg.setup ? wireSettings(fresh, cfg.setup) : fresh;
}

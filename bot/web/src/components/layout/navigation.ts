import { PLUGINS_REGISTRY, type DashboardPageKey, type PluginId } from '@rockhard/shared';
import type { GuildSummary } from '../../lib/authContext.js';
import { tx, txListed } from '../../i18n/tx.js';

export interface NavPage {
  /** What follows `/dashboard/<server>/`. */
  slug: string;
  name: string;
  /** Only for Plugins that can be turned on and off. */
  enabled?: boolean;
}

export interface NavGroup {
  key: string;
  name: string;
  pages: NavPage[];
}

export const PLUGIN_GROUPS: Array<{ key: string; name: () => string; plugins: PluginId[] }> = [
  { key: 'game', name: () => tx('The Game'), plugins: ['players', 'ranks'] },
  { key: 'protection', name: () => tx('Protection'), plugins: ['security', 'join-verification', 'server-backup'] },
  {
    key: 'moderation',
    name: () => tx('Moderation'),
    plugins: ['moderation', 'automod', 'auto-punish', 'report', 'ban-appeal', 'auto-slowmode', 'logging'],
  },
  {
    key: 'community',
    name: () => tx('Community'),
    plugins: ['welcome', 'tickets', 'suggestions', 'giveaways', 'voice', 'reaction-roles', 'forms', 'invite-tracker'],
  },
  {
    key: 'messages',
    name: () => tx('Messages'),
    plugins: ['message-builder', 'custom-commands', 'auto-reply', 'recurring-reminders', 'social-alerts'],
  },
];

/** The title bar: every group this person can open, and the pages in it. */
export function navigationFor(
  summary: GuildSummary | null,
  hasPagePerm: (page: DashboardPageKey, action: 'view') => boolean
): NavGroup[] {
  if (!summary) return [];
  const groups: NavGroup[] = PLUGIN_GROUPS.map((group) => ({
    key: group.key,
    name: group.name(),
    pages: group.plugins.flatMap((id) => {
      const plugin = PLUGINS_REGISTRY.find((p) => p.id === id)!;
      if (!hasPagePerm(plugin.pageKey, 'view')) return [];
      return [{ slug: plugin.slug, name: txListed(plugin.defaultName), enabled: Boolean(summary.enabledPlugins[id]) }];
    }),
  }));
  groups.push({
    key: 'server',
    name: tx('Server'),
    pages: [
      ...(hasPagePerm('settings', 'view') ? [{ slug: 'settings', name: tx('Settings') }] : []),
      ...(summary.canSetUp ? [{ slug: 'setup', name: tx('Setup') }] : []),
      ...(hasPagePerm('commands', 'view') ? [{ slug: 'commands', name: tx('Commands') }] : []),
      ...(hasPagePerm('usage-logs', 'view') ? [{ slug: 'usage-logs', name: tx('Activity') }] : []),
    ],
  });
  return groups.filter((group) => group.pages.length > 0);
}

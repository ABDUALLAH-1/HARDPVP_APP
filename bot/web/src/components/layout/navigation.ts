import { staffTabs, t, type StaffMenu } from '@hardpvp/ui';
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
  { key: 'game', name: () => tx('Game'), plugins: ['players', 'ranks'] },
  { key: 'community', name: () => tx('Community'), plugins: ['status', 'suggestions', 'broadcast'] },
  { key: 'protection', name: () => tx('Protection'), plugins: ['security'] },
  {
    key: 'messages',
    name: () => tx('Messages'),
    plugins: ['message-builder', 'custom-commands'],
  },
];

/** The group a page belongs to, by what follows `/dashboard/<server>/` in the address. */
export const groupOf = (groups: NavGroup[], slug: string): NavGroup | undefined =>
  groups.find((group) => group.pages.some((page) => slug === page.slug || slug.startsWith(`${page.slug}/`)));

/** The title bar: every group this person can open, and the pages in it. */
export function navigationFor(
  summary: GuildSummary | null,
  hasPagePerm: (page: DashboardPageKey, action: 'view') => boolean
): NavGroup[] {
  if (!summary) return [];
  const plugins: NavGroup[] = PLUGIN_GROUPS.map((group) => ({
    key: group.key,
    name: group.name(),
    pages: group.plugins.flatMap((id) => {
      const plugin = PLUGINS_REGISTRY.find((p) => p.id === id)!;
      if (!hasPagePerm(plugin.pageKey, 'view')) return [];
      return [{ slug: plugin.slug, name: txListed(plugin.defaultName), enabled: Boolean(summary.enabledPlugins[id]) }];
    }),
  }));
  const staffPages = (menu: StaffMenu): NavPage[] =>
    staffTabs(summary.game.access, menu).map((tab) => ({ slug: `staff/${tab.id}`, name: t(tab.label) }));
  const staff: NavGroup = { key: 'staff', name: tx('Staff'), pages: staffPages('staff') };
  const game: NavGroup = { key: 'game-settings', name: tx('Server settings'), pages: staffPages('settings') };
  const server: NavGroup = {
    key: 'server',
    name: tx('Server'),
    pages: [
      ...(hasPagePerm('settings', 'view') ? [{ slug: 'settings', name: tx('Settings') }] : []),
      ...(hasPagePerm('commands', 'view') ? [{ slug: 'commands', name: tx('Commands') }] : []),
      ...(hasPagePerm('usage-logs', 'view') ? [{ slug: 'usage-logs', name: tx('Activity') }] : []),
    ],
  };
  return [staff, game, ...plugins, server].filter((group) => group.pages.length > 0);
}

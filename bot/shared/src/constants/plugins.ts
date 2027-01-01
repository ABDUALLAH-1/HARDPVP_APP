export type PluginId =
  | 'settings'
  | 'custom-commands'
  | 'message-builder'
  | 'players'
  | 'ranks'
  | 'security'
  | 'status'
  | 'suggestions'
  | 'broadcast';

export type DashboardPageKey = 'overview' | 'settings' | 'commands' | 'usage-logs' | Exclude<PluginId, 'settings'>;

export type RbacAction = 'view' | 'create' | 'edit' | 'delete';

export interface PluginMeta {
  id: PluginId;
  slug: PluginId;
  pageKey: DashboardPageKey;
  nameKey: string;
  defaultName: string;
  descriptionKey: string;
  defaultDescription: string;
  category: 'core' | 'moderation' | 'automation' | 'integrations';
  hasCreateEditDelete: boolean;
  defaultEnabled: boolean;
}

export const PLUGINS_REGISTRY: readonly PluginMeta[] = [
  {
    id: 'settings',
    slug: 'settings',
    pageKey: 'settings',
    nameKey: 'plugins.settings.name',
    defaultName: 'Core Settings',
    descriptionKey: 'plugins.settings.desc',
    defaultDescription: "Configure RockHard Bot's prefix, global exclusions, per-server profile, and dashboard access.",
    category: 'core',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
  {
    id: 'custom-commands',
    slug: 'custom-commands',
    pageKey: 'custom-commands',
    nameKey: 'plugins.customCommands.name',
    defaultName: 'Custom Commands',
    descriptionKey: 'plugins.customCommands.desc',
    defaultDescription: 'Build programmable commands with variables, categories, cooldowns, and nested actions.',
    category: 'automation',
    hasCreateEditDelete: true,
    defaultEnabled: true,
  },
  {
    id: 'message-builder',
    slug: 'message-builder',
    pageKey: 'message-builder',
    nameKey: 'plugins.messageBuilder.name',
    defaultName: 'Message Builder',
    descriptionKey: 'plugins.messageBuilder.desc',
    defaultDescription: 'Design, save, publish, and live-edit reusable Embed and Components V2 messages.',
    category: 'automation',
    hasCreateEditDelete: true,
    defaultEnabled: true,
  },
  {
    id: 'players',
    slug: 'players',
    pageKey: 'players',
    nameKey: 'plugins.players.name',
    defaultName: 'Players',
    descriptionKey: 'plugins.players.desc',
    defaultDescription:
      'Give a role to everyone who linked their account in the HARDPVP app, and call them by their Roblox name.',
    category: 'integrations',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
  {
    id: 'ranks',
    slug: 'ranks',
    pageKey: 'ranks',
    nameKey: 'plugins.ranks.name',
    defaultName: 'Ranks',
    descriptionKey: 'plugins.ranks.desc',
    defaultDescription: 'Give every Player the role of their Level in the game, and announce who reached a new one.',
    category: 'integrations',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
  {
    id: 'status',
    slug: 'status',
    pageKey: 'status',
    nameKey: 'plugins.status.name',
    defaultName: 'Server Status',
    descriptionKey: 'plugins.status.desc',
    defaultDescription: 'One live message about the game server, with session votes and notifications by DM.',
    category: 'integrations',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
  {
    id: 'suggestions',
    slug: 'suggestions',
    pageKey: 'suggestions',
    nameKey: 'plugins.suggestions.name',
    defaultName: 'Suggestions',
    descriptionKey: 'plugins.suggestions.desc',
    defaultDescription: 'Members suggest, everybody votes, and staff say what comes of it.',
    category: 'automation',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
  {
    id: 'broadcast',
    slug: 'broadcast',
    pageKey: 'broadcast',
    nameKey: 'plugins.broadcast.name',
    defaultName: 'Broadcast',
    descriptionKey: 'plugins.broadcast.desc',
    defaultDescription: 'Staff send a DM to all, online or offline members. Every member can stop these DMs.',
    category: 'automation',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
  {
    id: 'security',
    slug: 'security',
    pageKey: 'security',
    nameKey: 'plugins.security.name',
    defaultName: 'Security',
    descriptionKey: 'plugins.security.desc',
    defaultDescription: 'Catch hacked accounts with a trap channel that real members never use.',
    category: 'moderation',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
] as const;

export const DASHBOARD_PAGE_KEYS: readonly DashboardPageKey[] = [
  'overview',
  'settings',
  'commands',
  'usage-logs',
  ...PLUGINS_REGISTRY.filter((p) => p.id !== 'settings').map((p) => p.pageKey),
];

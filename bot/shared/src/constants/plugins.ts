export type PluginId =
  | 'settings'
  | 'automod'
  | 'auto-punish'
  | 'auto-reply'
  | 'auto-slowmode'
  | 'ban-appeal'
  | 'custom-commands'
  | 'join-verification'
  | 'logging'
  | 'message-builder'
  | 'moderation'
  | 'players'
  | 'ranks'
  | 'report'
  | 'security'
  | 'server-backup'
  | 'tickets';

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
  category: 'core' | 'moderation' | 'automation' | 'engagement' | 'integrations';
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
    id: 'automod',
    slug: 'automod',
    pageKey: 'automod',
    nameKey: 'plugins.automod.name',
    defaultName: 'Automod',
    descriptionKey: 'plugins.automod.desc',
    defaultDescription: 'Automatically detect spam, scams, bad words, mass mentions, and unwanted behavior.',
    category: 'moderation',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
  {
    id: 'auto-punish',
    slug: 'auto-punish',
    pageKey: 'auto-punish',
    nameKey: 'plugins.autoPunish.name',
    defaultName: 'Auto Punish',
    descriptionKey: 'plugins.autoPunish.desc',
    defaultDescription: 'Automatically escalate moderation actions using points or infraction thresholds.',
    category: 'moderation',
    hasCreateEditDelete: true,
    defaultEnabled: true,
  },
  {
    id: 'auto-reply',
    slug: 'auto-reply',
    pageKey: 'auto-reply',
    nameKey: 'plugins.autoReply.name',
    defaultName: 'Auto Reply',
    descriptionKey: 'plugins.autoReply.desc',
    defaultDescription: 'Automatically respond to keywords, boosts, stickers, custom emojis, invites, and polls.',
    category: 'automation',
    hasCreateEditDelete: true,
    defaultEnabled: false,
  },
  {
    id: 'auto-slowmode',
    slug: 'auto-slowmode',
    pageKey: 'auto-slowmode',
    nameKey: 'plugins.autoSlowmode.name',
    defaultName: 'Auto Slowmode',
    descriptionKey: 'plugins.autoSlowmode.desc',
    defaultDescription: 'Dynamically raise and lower channel slowmode based on live chat velocity.',
    category: 'moderation',
    hasCreateEditDelete: true,
    defaultEnabled: false,
  },
  {
    id: 'ban-appeal',
    slug: 'ban-appeal',
    pageKey: 'ban-appeal',
    nameKey: 'plugins.banAppeal.name',
    defaultName: 'Ban Appeal',
    descriptionKey: 'plugins.banAppeal.desc',
    defaultDescription: 'Collect, review, and automatically process ban appeals directly on your web portal.',
    category: 'moderation',
    hasCreateEditDelete: true,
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
    id: 'join-verification',
    slug: 'join-verification',
    pageKey: 'join-verification',
    nameKey: 'plugins.joinVerification.name',
    defaultName: 'Join Verification',
    descriptionKey: 'plugins.joinVerification.desc',
    defaultDescription: 'Make new members prove they are real people before they can use the server.',
    category: 'moderation',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
  {
    id: 'logging',
    slug: 'logging',
    pageKey: 'logging',
    nameKey: 'plugins.logging.name',
    defaultName: 'Logging',
    descriptionKey: 'plugins.logging.desc',
    defaultDescription: 'Audit messages, members, roles, channels, voice activity, invites, and AutoMod events.',
    category: 'core',
    hasCreateEditDelete: false,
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
    id: 'moderation',
    slug: 'moderation',
    pageKey: 'moderation',
    nameKey: 'plugins.moderation.name',
    defaultName: 'Moderation',
    descriptionKey: 'plugins.moderation.desc',
    defaultDescription: 'Protect your community with moderation commands, modlogs, notes, and preset reasons.',
    category: 'moderation',
    hasCreateEditDelete: false,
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
    id: 'report',
    slug: 'report',
    pageKey: 'report',
    nameKey: 'plugins.report.name',
    defaultName: 'Report',
    descriptionKey: 'plugins.report.desc',
    defaultDescription: 'Allow members to report messages or users straight to your moderation queue.',
    category: 'moderation',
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
    defaultDescription: 'Stop raids, server nukes, and hacked accounts, and quarantine members.',
    category: 'moderation',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
  {
    id: 'server-backup',
    slug: 'server-backup',
    pageKey: 'server-backup',
    nameKey: 'plugins.serverBackup.name',
    defaultName: 'Server Backup',
    descriptionKey: 'plugins.serverBackup.desc',
    defaultDescription: 'Save a daily copy of your roles, channels, and settings, and rebuild what is missing.',
    category: 'moderation',
    hasCreateEditDelete: false,
    defaultEnabled: true,
  },
  {
    id: 'tickets',
    slug: 'tickets',
    pageKey: 'tickets',
    nameKey: 'plugins.tickets.name',
    defaultName: 'Tickets',
    descriptionKey: 'plugins.tickets.desc',
    defaultDescription: 'Give members a private channel with your staff, and keep the conversation when it closes.',
    category: 'engagement',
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

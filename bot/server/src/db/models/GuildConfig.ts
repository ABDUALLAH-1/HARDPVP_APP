import mongoose, { Schema } from 'mongoose';
import {
  BOT_BRAND,
  DM_KINDS,
  PLUGINS_REGISTRY,
  type BroadcastConfig,
  type CommandOverrideConfig,
  type DashboardPermissionsConfig,
  type GuildCoreSettings,
  type PlayersConfig,
  type PluginId,
  type RanksConfig,
  type SecurityConfig,
  type StatusConfig,
  type SuggestionsConfig,
} from '@rockhard/shared';

export function buildDefaultEnabledPlugins(): Record<PluginId, boolean> {
  const out = {} as Record<PluginId, boolean>;
  for (const plugin of PLUGINS_REGISTRY) {
    out[plugin.id] = plugin.defaultEnabled;
  }
  return out;
}

export interface GuildConfigDoc {
  _id: string;
  /** The bot account that serves this server (see guildDataService). */
  botId?: string | null;
  core: GuildCoreSettings;
  dashboardPermissions: DashboardPermissionsConfig;
  commands: Record<string, CommandOverrideConfig>;
  enabledPlugins: Record<PluginId, boolean>;
  security: SecurityConfig;
  players: PlayersConfig;
  ranks: RanksConfig;
  status: StatusConfig;
  suggestions: SuggestionsConfig;
  broadcast: BroadcastConfig;
  updatedAt: Date;
}

const guildConfigSchema = new Schema<GuildConfigDoc>(
  {
    _id: { type: String, required: true },
    botId: { type: String, default: null, index: true },
    core: {
      type: Schema.Types.Mixed,
      default: () => ({
        prefix: BOT_BRAND.DEFAULT_PREFIX,
        enablePrefixCommands: true,
        ignoredChannels: [],
        ignoredRoles: [],
        restrictToMods: false,
        useDiscordReply: false,
        respondWithEmbeds: false,
        language: 'ar',
        botProfile: { nickname: '', avatarUrl: '', bannerUrl: '', bio: '' },
      }),
    },
    dashboardPermissions: {
      type: Schema.Types.Mixed,
      default: () => ({
        lockToOwnerOnly: false,
        managerRoles: [],
        entries: [],
      }),
    },
    commands: { type: Schema.Types.Mixed, default: () => ({}) },
    enabledPlugins: { type: Schema.Types.Mixed, default: () => buildDefaultEnabledPlugins() },
    security: {
      type: Schema.Types.Mixed,
      default: () => ({
        alertRoles: [],
        honeypot: { enabled: false, channelId: null },
      }),
    },
    players: {
      type: Schema.Types.Mixed,
      default: () => ({
        syncNames: true,
        nameFormat: '[{tag}] {name} #{id}',
        nameFormatNoTag: '{name} #{id}',
        memberRoleExisting: false,
        memberRoleAfterRules: true,
      }),
    },
    ranks: { type: Schema.Types.Mixed, default: () => ({ roles: {} }) },
    status: {
      type: Schema.Types.Mixed,
      default: (): StatusConfig => ({
        title: '',
        text: '',
        color: BOT_BRAND.COLOR_PRIMARY_HEX,
        thumbnailUrl: '',
        imageUrl: '',
        showServer: true,
        showPlayers: true,
        showMatches: true,
        showSearching: true,
        showSession: true,
        joinLabel: '',
        notifyLabel: '',
        voteLabel: '',
        dmKinds: [...DM_KINDS],
        playersAt: 10,
        dmCooldownMinutes: 30,
        dmText: '',
        votesNeeded: 6,
        voteMinutes: 60,
        staffRoles: [],
        voteText: '',
        startText: '',
        endText: '',
      }),
    },
    suggestions: {
      type: Schema.Types.Mixed,
      default: (): SuggestionsConfig => ({
        title: '',
        text: '',
        buttonLabel: '',
        color: BOT_BRAND.COLOR_PRIMARY_HEX,
        upEmoji: '👍',
        downEmoji: '👎',
        allowedRoles: [],
        staffRoles: [],
        cooldownMinutes: 10,
        threads: true,
        tellAuthor: true,
        statusNames: {},
      }),
    },
    broadcast: {
      type: Schema.Types.Mixed,
      default: (): BroadcastConfig => ({
        staffRoles: [],
        title: '',
        text: '',
        buttonLabel: '',
        color: BOT_BRAND.COLOR_PRIMARY_HEX,
        footer: '',
      }),
    },
  },
  { timestamps: true, collection: 'guild_configs' }
);

export const GuildConfigModel =
  mongoose.models.GuildConfig || mongoose.model<GuildConfigDoc>('GuildConfig', guildConfigSchema);

let defaults: Record<string, unknown> | null = null;

/** Every section as a new server has it. */
export function defaultSections(): Record<string, unknown> {
  // Without `minimize: false` empty settings such as `{}` would be missing, and could then not be saved either.
  defaults ??= new GuildConfigModel({ _id: 'defaults' }).toObject({ minimize: false }) as Record<string, unknown>;
  return defaults;
}

/** Servers saved before a section existed do not have it, so it is filled in with its defaults. */
export function withDefaultSections(doc: GuildConfigDoc): GuildConfigDoc {
  const complete = { ...doc } as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(defaultSections())) {
    if (complete[key] === undefined || complete[key] === null) complete[key] = structuredClone(value);
  }
  // A Plugin added later starts as a new server has it, not as turned off.
  complete.enabledPlugins = { ...buildDefaultEnabledPlugins(), ...doc.enabledPlugins };
  return complete as unknown as GuildConfigDoc;
}

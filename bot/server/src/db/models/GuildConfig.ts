import mongoose, { Schema } from 'mongoose';
import {
  BOT_BRAND,
  PLUGINS_REGISTRY,
  type AntiNukeConfig,
  type AutomodConfig,
  type AutoPunishConfig,
  type AutoSlowmodeManagedChannel,
  type BanAppealConfig,
  type CommandOverrideConfig,
  type DashboardPermissionsConfig,
  type GuildCoreSettings,
  type JoinVerificationConfig,
  type LoggingConfig,
  type ModerationConfig,
  type PlayersConfig,
  type PluginId,
  type RanksConfig,
  type ReportConfig,
  type SecurityConfig,
  type TicketsConfig,
} from '@rockhard/shared';
import { inArabic } from '../../i18n/defaultTexts.js';
import {
  BRAND_COLOR,
  defaultAutoPunish,
  defaultBanAppeal,
  defaultFilters,
  defaultLogging,
  defaultReport,
  defaultTickets,
} from './defaults.js';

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
  caseCounter: number;
  ticketCounter: number;
  core: GuildCoreSettings;
  dashboardPermissions: DashboardPermissionsConfig;
  commands: Record<string, CommandOverrideConfig>;
  enabledPlugins: Record<PluginId, boolean>;
  automod: AutomodConfig;
  autoPunish: AutoPunishConfig;
  autoSlowmode: {
    channels: AutoSlowmodeManagedChannel[];
  };
  banAppeal: BanAppealConfig;
  logging: LoggingConfig;
  moderation: ModerationConfig;
  report: ReportConfig;
  security: SecurityConfig;
  /** Not part of `security`: only the server owner may change it (see routes/security.ts). */
  antiNuke: AntiNukeConfig;
  players: PlayersConfig;
  ranks: RanksConfig;
  joinVerification: JoinVerificationConfig;
  tickets: TicketsConfig;
  /**
   * Where each ticket panel was posted, by panel id. Missing until the first one is posted.
   * Not a setting, so saving the page never overwrites it.
   */
  ticketPanelPosts?: Record<string, { channelId: string; messageId: string }>;
  updatedAt: Date;
}

const guildConfigSchema = new Schema<GuildConfigDoc>(
  {
    _id: { type: String, required: true },
    botId: { type: String, default: null, index: true },
    caseCounter: { type: Number, default: 0 },
    ticketCounter: { type: Number, default: 0 },
    core: {
      type: Schema.Types.Mixed,
      default: () => ({
        prefix: BOT_BRAND.DEFAULT_PREFIX,
        enablePrefixCommands: true,
        ignoredChannels: [],
        ignoredRoles: [],
        restrictToMods: false,
        restrictSayToMods: true,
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
    automod: {
      type: Schema.Types.Mixed,
      default: () => ({
        ignoredChannels: [],
        ignoredCategories: [],
        ignoredRoles: [],
        dmOnWarn: true,
        // Automod warnings count in Auto Punish, so this second way to punish them starts off.
        repeatOffender: {
          enabled: false,
          maxViolations: 3,
          action: 'temp_mute',
          durationMs: 3_600_000,
        },
        filters: defaultFilters(),
      }),
    },
    autoPunish: { type: Schema.Types.Mixed, default: () => defaultAutoPunish() },
    autoSlowmode: {
      type: Schema.Types.Mixed,
      default: () => ({ channels: [] }),
    },
    banAppeal: { type: Schema.Types.Mixed, default: () => inArabic(defaultBanAppeal()) },
    logging: { type: Schema.Types.Mixed, default: () => defaultLogging() },
    moderation: {
      type: Schema.Types.Mixed,
      default: () => ({
        loggingMode: 'embed',
        moderatorRoles: [],
        banDeleteDays: 0,
        defaultBanDurationMs: null,
        defaultMuteDurationMs: null,
        useTimeoutsForMute: true,
        requireMuteDuration: false,
        removeRolesOnMute: false,
        requireReasons: false,
        showReasonOnConfirmation: true,
        showCaseNumberOnConfirmation: true,
        dmOnModAction: true,
        showModeratorInDm: false,
        deleteModInvocation: false,
        replyToModerate: true,
        silentOnSuccess: false,
        allowPurgePinned: false,
        showVoidedCases: false,
        modlogsSortOrder: 'newest',
        defaultModlogsPage: 'modlogs',
        presetReasons: [],
        autoPurge: [],
      }),
    },
    report: { type: Schema.Types.Mixed, default: () => inArabic(defaultReport()) },
    security: {
      type: Schema.Types.Mixed,
      default: () => ({
        alertRoles: [],
        raid: { enabled: true, joins: 10, windowSec: 10, quietMinutes: 10 },
        honeypot: { enabled: false, channelId: null },
      }),
    },
    antiNuke: {
      type: Schema.Types.Mixed,
      default: () => ({ enabled: true, limit: 5, trustedLimit: 15, windowSec: 60, trustedUsers: [] }),
    },
    tickets: { type: Schema.Types.Mixed, default: () => inArabic(defaultTickets()) },
    ticketPanelPosts: { type: Schema.Types.Mixed },
    players: { type: Schema.Types.Mixed, default: () => ({ syncNames: true }) },
    ranks: { type: Schema.Types.Mixed, default: () => ({ roles: {} }) },
    joinVerification: {
      type: Schema.Types.Mixed,
      default: () =>
        inArabic({
          method: 'button',
          promptMessage: {
            mode: 'embed',
            allowMentions: false,
            embed: {
              title: 'Welcome! One quick check',
              description: 'Press the button below to show that you are a real person and open **{server.name}**.',
              color: BRAND_COLOR,
            },
          },
          promptButtonLabel: 'I am a real person',
          kickUnverified: false,
          kickAfterHours: 24,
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
  return complete as unknown as GuildConfigDoc;
}

/** The next number of a counter, such as the Case number. Numbers are never given twice. */
async function nextNumber(guildId: string, counter: 'caseCounter' | 'ticketCounter') {
  const updated = await GuildConfigModel.findByIdAndUpdate(
    guildId,
    { $inc: { [counter]: 1 }, $setOnInsert: { _id: guildId } },
    { upsert: true, returnDocument: 'after', select: counter }
  ).lean<Partial<Record<typeof counter, number>>>();
  return updated?.[counter] ?? 1;
}

export const allocateCaseNumber = (guildId: string) => nextNumber(guildId, 'caseCounter');
export const allocateTicketNumber = (guildId: string) => nextNumber(guildId, 'ticketCounter');

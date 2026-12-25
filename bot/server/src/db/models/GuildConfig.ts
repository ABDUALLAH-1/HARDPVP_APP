import mongoose, { Schema, type HydratedDocument } from 'mongoose';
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
  type GiveawaysConfig,
  type GuildCoreSettings,
  type InviteTrackerConfig,
  type JoinVerificationConfig,
  type LoggingConfig,
  type ModerationConfig,
  type PlayersConfig,
  type PluginId,
  type RanksConfig,
  type ReportConfig,
  type SecurityConfig,
  type SocialAlertsConfig,
  type SuggestionsConfig,
  type TicketsConfig,
  type VoiceConfig,
  type WelcomeConfig,
} from '@rockhard/shared';
import { inArabic } from '../../i18n/defaultTexts.js';
import {
  BRAND_COLOR,
  defaultAutoPunish,
  defaultBanAppeal,
  defaultFilters,
  defaultLogging,
  defaultReport,
  defaultSuggestions,
  defaultTickets,
  defaultVoice,
  defaultWelcome,
} from './defaults.js';

export function buildDefaultEnabledPlugins(): Record<PluginId, boolean> {
  const out = {} as Record<PluginId, boolean>;
  for (const plugin of PLUGINS_REGISTRY) {
    out[plugin.id] = plugin.defaultEnabled;
  }
  return out;
}

/** Ids by blueprint key (setup/blueprint.ts), and the messages Setup posted. */
export interface SetupRecord {
  channels: Record<string, string>;
  roles: Record<string, string>;
  /** What staff told Setup not to make. */
  leftOut: string[];
  /** The category new Tickets go into. */
  helpCategoryId: string | null;
  posted: Record<string, string>;
  ranAt: Date;
}

export interface GuildConfigDoc {
  _id: string;
  /** The bot account that serves this server (see guildDataService). */
  botId?: string | null;
  caseCounter: number;
  suggestionCounter: number;
  ticketCounter: number;
  giveawayCounter: number;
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
  giveaways: GiveawaysConfig;
  inviteTracker: InviteTrackerConfig;
  players: PlayersConfig;
  ranks: RanksConfig;
  joinVerification: JoinVerificationConfig;
  suggestions: SuggestionsConfig;
  tickets: TicketsConfig;
  voice: VoiceConfig;
  socialAlerts: SocialAlertsConfig;
  /**
   * Where each ticket panel was posted, by panel id. Missing until the first one is posted.
   * Not a setting, so saving the page never overwrites it.
   */
  ticketPanelPosts?: Record<string, { channelId: string; messageId: string }>;
  welcome: WelcomeConfig;
  /** What Setup used or made. Missing until it has run. Not a setting. */
  setup?: SetupRecord;
  updatedAt: Date;
}

const guildConfigSchema = new Schema<GuildConfigDoc>(
  {
    _id: { type: String, required: true },
    botId: { type: String, default: null, index: true },
    caseCounter: { type: Number, default: 0 },
    suggestionCounter: { type: Number, default: 0 },
    ticketCounter: { type: Number, default: 0 },
    giveawayCounter: { type: Number, default: 0 },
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
    setup: { type: Schema.Types.Mixed },
    giveaways: {
      type: Schema.Types.Mixed,
      default: () => ({ managerRoles: [], dmWinners: true, color: BRAND_COLOR }),
    },
    socialAlerts: { type: Schema.Types.Mixed, default: () => ({ accounts: [] }) },
    voice: { type: Schema.Types.Mixed, default: () => inArabic(defaultVoice()) },
    inviteTracker: { type: Schema.Types.Mixed, default: () => ({ minAccountDays: 7 }) },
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
    suggestions: { type: Schema.Types.Mixed, default: () => inArabic(defaultSuggestions()) },
    welcome: { type: Schema.Types.Mixed, default: () => inArabic(defaultWelcome()) },
  },
  { timestamps: true, collection: 'guild_configs' }
);

export type GuildConfigDocument = HydratedDocument<GuildConfigDoc>;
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
async function nextNumber(
  guildId: string,
  counter: 'caseCounter' | 'suggestionCounter' | 'ticketCounter' | 'giveawayCounter'
) {
  const updated = await GuildConfigModel.findByIdAndUpdate(
    guildId,
    { $inc: { [counter]: 1 }, $setOnInsert: { _id: guildId } },
    { upsert: true, returnDocument: 'after', select: counter }
  ).lean<Partial<Record<typeof counter, number>>>();
  return updated?.[counter] ?? 1;
}

export const allocateCaseNumber = (guildId: string) => nextNumber(guildId, 'caseCounter');
export const allocateSuggestionNumber = (guildId: string) => nextNumber(guildId, 'suggestionCounter');
export const allocateTicketNumber = (guildId: string) => nextNumber(guildId, 'ticketCounter');
export const allocateGiveawayNumber = (guildId: string) => nextNumber(guildId, 'giveawayCounter');

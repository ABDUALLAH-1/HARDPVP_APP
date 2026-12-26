import type { Language } from '../i18n/text.js';
import type { GameLevel } from '../constants/levels.js';
import type { DashboardPageKey } from '../constants/plugins.js';

export type ButtonStyleName = 'blurple' | 'grey' | 'green' | 'red' | 'link';

export interface EmbedFieldData {
  name: string;
  value: string;
  inline?: boolean;
}

export interface EmbedPayload {
  title?: string;
  titleUrl?: string;
  description?: string;
  color?: string;
  authorName?: string;
  authorUrl?: string;
  authorIconUrl?: string;
  thumbnailUrl?: string;
  imageUrl?: string;
  footerText?: string;
  footerIconUrl?: string;
  timestamp?: boolean;
  fields?: EmbedFieldData[];
}

export interface ComponentsV2Button {
  kind: 'link' | 'interaction';
  label?: string;
  emoji?: string;
  style?: Exclude<ButtonStyleName, 'link'>;
  url?: string;
  interactionId?: string;
}

export interface ComponentsV2Section {
  type: 'section';
  texts: string[];
  accessory?:
    | { kind: 'thumbnail'; url: string; alt?: string; spoiler?: boolean }
    | { kind: 'button'; button: ComponentsV2Button };
}

export interface ComponentsV2MediaGallery {
  type: 'media_gallery';
  items: Array<{ url: string; alt?: string; spoiler?: boolean }>;
}

export interface ComponentsV2Separator {
  type: 'separator';
  divider: boolean;
  spacing: 'small' | 'large';
}

export interface ComponentsV2ButtonRow {
  type: 'button_row';
  buttons: ComponentsV2Button[];
}

export interface ComponentsV2TextDisplay {
  type: 'text_display';
  content: string;
}

export type ComponentsV2InnerBlock =
  | ComponentsV2TextDisplay
  | ComponentsV2Section
  | ComponentsV2MediaGallery
  | ComponentsV2Separator
  | ComponentsV2ButtonRow;

export interface ComponentsV2Container {
  type: 'container';
  accentColor?: string;
  spoiler?: boolean;
  items: ComponentsV2InnerBlock[];
}

export type ComponentsV2Block = ComponentsV2InnerBlock | ComponentsV2Container;

export interface MessagePayload {
  mode: 'text' | 'embed' | 'components_v2';
  content?: string;
  embed?: EmbedPayload;
  componentsV2?: ComponentsV2Block[];
  allowMentions?: boolean;
  stickerId?: string;
  interactionButton?: {
    label: string;
    emoji?: string;
    style: Exclude<ButtonStyleName, 'link'>;
  };
}

export interface GuildCoreSettings {
  prefix: string;
  enablePrefixCommands: boolean;
  ignoredChannels: string[];
  ignoredRoles: string[];
  restrictToMods: boolean;
  restrictSayToMods: boolean;
  useDiscordReply: boolean;
  respondWithEmbeds: boolean;
  /** The Bot Language: what RockHard Bot writes in Discord. */
  language: Language;
  botProfile: {
    nickname: string;
    avatarUrl: string;
    bannerUrl: string;
    bio: string;
  };
}

export interface RbacPagePerms {
  view?: boolean;
  create?: boolean;
  edit?: boolean;
  delete?: boolean;
}

export interface RbacEntry {
  id: string;
  targetType: 'role' | 'user';
  targetId: string;
  syncedToEntryId?: string;
  pages: Partial<Record<DashboardPageKey, RbacPagePerms>>;
}

export interface DashboardPermissionsConfig {
  lockToOwnerOnly: boolean;
  managerRoles: string[];
  entries: RbacEntry[];
}

export interface CommandOverrideConfig {
  enabled: boolean;
  aliases: string[];
  requiredRoles: string[];
  ignoredRoles: string[];
  requiredChannels: string[];
  ignoredChannels: string[];
  noPermissionMessage?: string;
}

export type AutomodAction = 'disabled' | 'delete' | 'warn' | 'delete_warn';

export interface AutomodFilterConfig {
  action: AutomodAction;
  logChannelId?: string;
  customWarningMessage?: string;
  ignoredChannels: string[];
  ignoredCategories: string[];
  ignoredRoles: string[];
  // Per-filter tuning fields
  maxCount?: number;
  windowSec?: number;
  percent?: number;
  minLength?: number;
  words?: string[];
  antiBypass?: boolean;
  mode?: 'all' | 'allowlist' | 'blocklist';
  domains?: string[];
  blockedExtensions?: string[];
  vipUsers?: string[];
  vipRoles?: string[];
  maxUsers?: number;
  maxChars?: number;
}

export type AutomodFilterKey =
  | 'antiSpam'
  | 'multiUserSpam'
  | 'scamPatterns'
  | 'badWords'
  | 'imageSpam'
  | 'stickers'
  | 'inviteLinks'
  | 'excessiveCaps'
  | 'duplicatedText'
  | 'emojiSpam'
  | 'antiMention'
  | 'links'
  | 'files'
  | 'newlines'
  | 'massMentions'
  | 'noHeaders'
  | 'maxLength'
  | 'ghostMentions';

export interface AutomodConfig {
  logChannelId?: string;
  ignoredChannels: string[];
  ignoredCategories: string[];
  ignoredRoles: string[];
  dmOnWarn: boolean;
  repeatOffender: {
    enabled: boolean;
    maxViolations: number;
    action: 'warn' | 'temp_mute' | 'perm_mute' | 'kick' | 'softban' | 'temp_ban' | 'perm_ban';
    durationMs?: number;
  };
  filters: Record<AutomodFilterKey, AutomodFilterConfig>;
}

export interface AutoPunishRule {
  id: string;
  trackAction?: 'warn' | 'mute' | 'kick' | 'softban' | 'ban' | 'all';
  threshold: number;
  timeframeMs: number | null;
  action: 'warn' | 'temp_mute' | 'perm_mute' | 'kick' | 'softban' | 'temp_ban' | 'perm_ban';
  durationMs?: number | null;
  reason?: string;
}

export interface AutoPunishConfig {
  mode: 'points' | 'thresholds';
  pointValues: {
    warn: number;
    mute: number;
    kick: number;
    softban: number;
    ban: number;
  };
  rules: AutoPunishRule[];
}

export interface AutoSlowmodeManagedChannel {
  channelId: string;
  mode: 'fully_managed' | 'threshold';
  messageThreshold: number;
  windowSeconds: number;
  minSlowmodeSec: number;
  maxSlowmodeSec: number;
  stepSeconds: number;
  enabled: boolean;
}

export interface ModerationPresetReason {
  shortcut: string;
  reason: string;
}

export interface ModerationConfig {
  modlogChannelId?: string;
  loggingMode: 'embed' | 'compact';
  moderatorRoles: string[];
  banDeleteDays: number;
  defaultBanDurationMs?: number | null;
  defaultMuteDurationMs?: number | null;
  useTimeoutsForMute: boolean;
  mutedRoleId?: string;
  requireMuteDuration: boolean;
  removeRolesOnMute: boolean;
  requireReasons: boolean;
  showReasonOnConfirmation: boolean;
  showCaseNumberOnConfirmation: boolean;
  dmOnModAction: boolean;
  showModeratorInDm: boolean;
  deleteModInvocation: boolean;
  replyToModerate: boolean;
  silentOnSuccess: boolean;
  allowPurgePinned: boolean;
  showVoidedCases: boolean;
  modlogsSortOrder: 'newest' | 'oldest';
  defaultModlogsPage: 'overview' | 'modlogs' | 'notes';
  presetReasons: ModerationPresetReason[];
  autoPurge: AutoPurgeRule[];
}

/** A channel that is emptied again and again. */
export interface AutoPurgeRule {
  id: string;
  channelId?: string | null;
  everyHours: number;
}

export type LoggingEventKey =
  | 'bulkMessageDelete'
  | 'messageDelete'
  | 'messageEdit'
  | 'messagePublish'
  | 'commandLogs'
  | 'memberBan'
  | 'memberUnban'
  | 'memberJoin'
  | 'memberLeave'
  | 'memberKick'
  | 'memberPrune'
  | 'memberUpdate'
  | 'serverUpdate'
  | 'serverEventCreate'
  | 'serverEventDelete'
  | 'serverEventUpdate'
  | 'roleCreate'
  | 'roleDelete'
  | 'roleUpdate'
  | 'channelCreate'
  | 'channelDelete'
  | 'channelUpdate'
  | 'voiceJoin'
  | 'voiceLeave'
  | 'voiceSwitch'
  | 'emojiCreate'
  | 'emojiDelete'
  | 'emojiUpdate'
  | 'stickerCreate'
  | 'stickerDelete'
  | 'stickerUpdate'
  | 'discordAutomodRuleCreate'
  | 'discordAutomodRuleDelete'
  | 'discordAutomodRuleUpdate'
  | 'discordAutomodActionExecution'
  | 'inviteCreate'
  | 'inviteDelete';

export interface LoggingEventConfig {
  enabled: boolean;
  channelId?: string;
  colorMode?: 'default' | 'specific' | 'random';
  embedColor?: string;
  compactEmoji?: string;
  ignoredChannels?: string[];
  ignoredRoles?: string[];
  disabledSubEvents?: string[];
}

export interface PrivateChannelLogRule {
  id: string;
  logChannelId: string;
  privateChannels: string[];
}

export interface LoggingConfig {
  defaultChannelId?: string;
  mode: 'embed' | 'compact';
  separateEvents: boolean;
  ignoredChannels: string[];
  ignoredRoles: string[];
  pluralKitGraceMs: number;
  events: Partial<Record<LoggingEventKey, LoggingEventConfig>>;
  privateChannelLogs: PrivateChannelLogRule[];
}

export interface PlayersConfig {
  /** Given to everyone who linked both accounts in the app. */
  linkedRoleId?: string;
  /** Uses the Roblox name as the name in this server. */
  syncNames: boolean;
}

export interface RanksConfig {
  /** The role of each Level. A Level without one gives none. */
  roles: Partial<Record<GameLevel, string>>;
  /** Where new Levels are announced. */
  channelId?: string;
}

/** The link between RockHard Bot and the app, as the dashboard shows it. */
export interface GameStatus {
  /** The app has answered since the bot started. */
  connected: boolean;
  players: number;
  /** How many of them are in this server. */
  here: number;
}

export interface ReportConfig {
  queueChannelId?: string;
  notifyRoles: string[];
  blockedRoles: string[];
  exemptRoles: string[];
  askReason: boolean;
  allowCustomMessageReason: boolean;
  messageReasons: string[];
  allowCustomUserReason: boolean;
  userReasons: string[];
  allowAnonymous: boolean;
  allowMultipleUsersOnSameMessage: boolean;
  requireMultipleReports: boolean;
  requiredReportCount: number;
  autoDeleteEnabled: boolean;
  autoDeleteThreshold: number;
  notifyReportersOnReview: boolean;
}

export interface SecurityConfig {
  logChannelId?: string;
  /** Pinged with every alert. */
  alertRoles: string[];
  /** A Raid is `joins` accounts within `windowSec` seconds; it ends `quietMinutes` after the last such wave. */
  raid: { enabled: boolean; joins: number; windowSec: number; quietMinutes: number };
  honeypot: { enabled: boolean; channelId: string | null };
}

/** Stored apart from the rest of Security, because only the server owner may change it. */
export interface AntiNukeConfig {
  enabled: boolean;
  /** Destructive actions within `windowSec` seconds that lead to Quarantine. */
  limit: number;
  trustedLimit: number;
  windowSec: number;
  /** Trusted Staff, as user IDs. A role would let an admin add more people. */
  trustedUsers: string[];
}

/** One question of a Discord pop-up. */
export interface ModalField {
  id: string;
  type: 'short' | 'paragraph' | 'dropdown' | 'checkbox' | 'radio' | 'file_upload';
  label: string;
  placeholder?: string;
  required: boolean;
  allowMultiple?: boolean;
  options?: string[];
}

/** One reason to open a Ticket, such as "Support" or "Buy a role". Each has its own button and staff. */
export interface TicketType {
  id: string;
  name: string;
  emoji?: string;
  style: Exclude<ButtonStyleName, 'link'>;
  /** The Discord category new Ticket channels go into. */
  categoryId?: string | null;
  /** Empty means the server's moderators. */
  staffRoles: string[];
  pingStaff: boolean;
  openingText: string;
  questions: ModalField[];
}

/** A message with one button for each of its ticket types. */
export interface TicketPanel {
  id: string;
  channelId?: string | null;
  typeIds: string[];
  message: MessagePayload;
}

export interface TicketsConfig {
  types: TicketType[];
  panels: TicketPanel[];
  transcriptChannelId?: string;
  sendTranscriptToMember: boolean;
  membersCanClose: boolean;
  blockedRoles: string[];
}

export interface JoinVerificationConfig {
  method: 'button' | 'website';
  channelId?: string;
  verifiedRoleId?: string;
  logChannelId?: string;
  promptMessage: MessagePayload;
  promptButtonLabel: string;
  kickUnverified: boolean;
  kickAfterHours: number;
}

export interface BanAppealQuestion {
  id: string;
  type:
    | 'short_answer'
    | 'long_answer'
    | 'dropdown'
    | 'multiple_choice'
    | 'checkboxes'
    | 'linear_scale'
    | 'info_box'
    | 'warning_box'
    | 'danger_box';
  title: string;
  description?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  options?: string[];
  allowMultiple?: boolean;
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
}

export interface BanAppealConfig {
  enabled: boolean;
  vanitySlug?: string;
  logChannelId?: string;
  turnaroundMode: 'manual' | 'automatic';
  turnaroundDays: number;
  alertRoles: string[];
  bannedReasonSnippets: string[];
  allowTempAppeals: boolean;
  minTempBanDays: number;
  allowMultipleAppeals: boolean;
  appealCooldownDays: number;
  appearance: {
    bannerUrl?: string;
    title?: string;
    description?: string;
    submitLabel?: string;
    accentColor?: string;
  };
  questions: BanAppealQuestion[];
}

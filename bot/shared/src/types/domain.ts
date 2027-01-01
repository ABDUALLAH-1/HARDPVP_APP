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
}

export interface GuildCoreSettings {
  prefix: string;
  enablePrefixCommands: boolean;
  ignoredChannels: string[];
  ignoredRoles: string[];
  restrictToMods: boolean;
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

export interface PlayersConfig {
  /** Given to everyone who linked both accounts in the app. */
  linkedRoleId?: string;
  /** Uses the Roblox name as the name in this server. */
  syncNames: boolean;
  /** The name of a Player in a Clan: `{tag}`, `{name}` and `{id}` are filled in. */
  nameFormat?: string;
  /** The name of a Player without a Clan. */
  nameFormatNoTag?: string;
  /** Given to everyone who joins the server. */
  memberRoleId?: string;
  /** Also to those who were here before. */
  memberRoleExisting?: boolean;
  /** Only once the server rules are accepted, where Discord asks for that. */
  memberRoleAfterRules?: boolean;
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

export interface SecurityConfig {
  logChannelId?: string;
  /** Pinged with every alert. */
  alertRoles: string[];
  honeypot: { enabled: boolean; channelId: string | null };
}

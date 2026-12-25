import { GAME_LEVELS, type GameLevel } from '@rockhard/shared';
import { ChannelType, PermissionFlagsBits as P } from 'discord.js';

/** What RockHard Bot wants to find in the server (docs/BOT.md). Later Plugins add their channels here. */
export type RoleKey = 'owner' | 'admin' | 'moderator' | 'helper' | GameLevel | 'linked' | 'member';
export const STAFF: RoleKey[] = ['owner', 'admin', 'moderator', 'helper'];
export type CategoryKey = 'start' | 'community' | 'hardpvp' | 'help' | 'staff';
export type ChannelKey =
  | 'welcome'
  | 'rules'
  | 'link-account'
  | 'announcements'
  | 'chat'
  | 'clips'
  | 'suggestions'
  | 'giveaways'
  | 'create-room'
  | 'promotions'
  | 'support'
  | 'staff-chat'
  | 'reports'
  | 'appeals'
  | 'applications'
  | 'mod-log'
  | 'transcripts';

/** Who sees a channel. "read" means that only the bot, owners and admins write there. */
export type Access = 'everyone-read' | 'members-read' | 'members' | 'staff' | 'moderators' | 'admins';

export interface RoleBlueprint {
  key: RoleKey;
  name: string;
  /** Other names a server may already use for it. */
  aliases: string[];
  color: number;
  hoist: boolean;
  /** Never Administrator or Manage Server: the bot does not give those away. */
  permissions: bigint[];
}

export interface ChannelBlueprint {
  key: ChannelKey;
  category: CategoryKey;
  name: string;
  aliases: string[];
  access: Access;
  type: ChannelType.GuildText | ChannelType.GuildVoice;
}

const MODERATOR = [P.KickMembers, P.ModerateMembers, P.ManageMessages, P.MoveMembers, P.MuteMembers, P.ViewAuditLog];
const ADMIN = [...MODERATOR, P.BanMembers, P.ManageNicknames, P.DeafenMembers, P.ManageThreads];

/** From the highest to the lowest. */
export const ROLES: RoleBlueprint[] = [
  {
    key: 'owner',
    name: 'Owner',
    aliases: ['owners', 'coowner', 'founder', 'المالك', 'اونر'],
    color: 0x5de0e6,
    hoist: true,
    permissions: [...ADMIN, P.ManageChannels, P.ManageRoles, P.MentionEveryone],
  },
  {
    key: 'admin',
    name: 'Admin',
    aliases: ['admins', 'administrator', 'administrators', 'ادمن', 'الادمن', 'الادارة'],
    color: 0x2e9bd6,
    hoist: true,
    permissions: ADMIN,
  },
  {
    key: 'moderator',
    name: 'Moderator',
    aliases: ['moderators', 'mod', 'mods', 'مشرف', 'المشرفين', 'المشرفون'],
    color: 0x0f6bc4,
    hoist: true,
    permissions: MODERATOR,
  },
  {
    key: 'helper',
    name: 'Helper',
    aliases: ['helpers', 'support', 'supportteam', 'trialmoderator', 'مساعد', 'المساعدين', 'الدعم'],
    color: 0x004aad,
    hoist: true,
    permissions: [],
  },
  // Discord puts each new role below the one before, so the highest Level ends up on top.
  ...GAME_LEVELS.toReversed().map(({ id, name, color }) => ({
    key: id,
    name,
    aliases: [],
    color: Number.parseInt(color.slice(1), 16),
    hoist: false,
    permissions: [],
  })),
  {
    key: 'linked',
    name: 'Linked',
    aliases: ['player', 'players', 'لاعب', 'اللاعبين', 'مربوط'],
    color: 0,
    hoist: false,
    permissions: [],
  },
  {
    key: 'member',
    name: 'Member',
    aliases: ['members', 'verified', 'عضو', 'الاعضاء', 'اعضاء'],
    color: 0,
    hoist: false,
    permissions: [],
  },
];

export const CATEGORIES: Array<{ key: CategoryKey; name: string }> = [
  { key: 'start', name: 'Start' },
  { key: 'community', name: 'Community' },
  { key: 'hardpvp', name: 'HARDPVP' },
  { key: 'help', name: 'Help' },
  { key: 'staff', name: 'Staff' },
];

const text = (key: ChannelKey, category: CategoryKey, access: Access, aliases: string[]): ChannelBlueprint => ({
  key,
  category,
  name: key,
  aliases,
  access,
  type: ChannelType.GuildText,
});

export const CHANNELS: ChannelBlueprint[] = [
  text('welcome', 'start', 'everyone-read', ['welcomes', 'الترحيب', 'ترحيب']),
  text('rules', 'start', 'everyone-read', ['rule', 'serverrules', 'القوانين', 'قوانين']),
  text('link-account', 'start', 'everyone-read', ['link', 'howtolink', 'ربطالحساب']),
  text('announcements', 'start', 'everyone-read', ['announcement', 'news', 'الاعلانات', 'اعلانات']),
  text('chat', 'community', 'members', ['general', 'generalchat', 'العام', 'عام', 'الشات', 'شات']),
  text('clips', 'community', 'members', ['clip', 'highlights', 'المقاطع', 'مقاطع', 'كليبات']),
  text('suggestions', 'community', 'members-read', ['suggestion', 'الاقتراحات', 'اقتراحات']),
  text('giveaways', 'community', 'members-read', ['giveaway', 'الجوائز', 'سحوبات', 'قيفاواي']),
  {
    key: 'create-room',
    category: 'community',
    name: 'Create a room',
    aliases: ['createroom', 'jointocreate', 'createvoice', 'انشئغرفتك'],
    access: 'members',
    type: ChannelType.GuildVoice,
  },
  text('promotions', 'hardpvp', 'members-read', ['promotion', 'rankups', 'الترقيات', 'ترقيات']),
  text('support', 'help', 'everyone-read', ['ticket', 'tickets', 'help', 'الدعم', 'التذاكر', 'تذاكر']),
  text('staff-chat', 'staff', 'staff', ['staff', 'modchat', 'adminchat', 'شاتالادارة']),
  text('reports', 'staff', 'moderators', ['report', 'البلاغات', 'بلاغات']),
  text('appeals', 'staff', 'moderators', ['appeal', 'banappeals', 'unbanrequests', 'التظلمات']),
  text('applications', 'staff', 'admins', ['application', 'staffapplications', 'التقديمات', 'تقديمات']),
  text('mod-log', 'staff', 'moderators', ['modlogs', 'logs', 'log', 'serverlogs', 'السجلات', 'لوق', 'اللوق']),
  text('transcripts', 'staff', 'staff', ['transcript', 'ticketlogs', 'tickettranscripts']),
];

/** "│📜・Rules" and "rules" are the same channel. */
export const plainName = (name: string): string =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/[^\p{L}\p{N}]+/gu, '');

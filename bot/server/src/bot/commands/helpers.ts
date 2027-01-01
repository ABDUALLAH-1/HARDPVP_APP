import {
  EmbedBuilder,
  PermissionsBitField,
  type ActionRowBuilder,
  type BaseMessageOptions,
  type ButtonBuilder,
  type ChatInputCommandInteraction,
  type Guild,
  type GuildMember,
  type Message,
  type PollData,
} from 'discord.js';
import { BOT_BRAND } from '@rockhard/shared';
import type { GuildConfigDoc } from '../../db/models/GuildConfig.js';
import { loadEnv } from '../../config/env.js';
import { tr } from '../../i18n/index.js';

export interface CommandReplyPayload {
  content?: string;
  embed?: EmbedBuilder;
  poll?: PollData;
  components?: ActionRowBuilder<ButtonBuilder>[];
  ephemeral?: boolean;
}

export interface UnifiedCommandContext {
  guild: Guild;
  member: GuildMember;
  channelId: string;
  authorId: string;
  authorTag: string;
  commandName: string;
  rawArgs: string;
  args: string[];
  config: GuildConfigDoc;
  /**
   * The duration option of a slash command (already validated), or null when it was left empty.
   * Undefined for prefix commands, where the duration is part of the text.
   */
  explicitDuration?: string | null;
  reply: (payload: CommandReplyPayload | string) => Promise<void>;
  sourceMessage?: Message;
  interaction?: ChatInputCommandInteraction;
}

export function buildBotEmbed(
  title: string,
  description: string,
  colorHex: string = BOT_BRAND.COLOR_PRIMARY_HEX
): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle(title.slice(0, 256))
    .setDescription(description.slice(0, 4096))
    .setColor(Number.parseInt((/^#[0-9a-f]{6}$/i.test(colorHex) ? colorHex : BOT_BRAND.COLOR_PRIMARY_HEX).slice(1), 16))
    .setTimestamp();
}

/** The Discord message for a command reply, honoring "Respond with embeds". Replies never ping anyone. */
export function toReplyBody(
  payload: CommandReplyPayload | string,
  cfg: Pick<GuildConfigDoc, 'core'>
): Pick<BaseMessageOptions, 'content' | 'embeds' | 'components' | 'allowedMentions'> & { poll?: PollData } {
  const p: CommandReplyPayload = typeof payload === 'string' ? { content: payload } : payload;
  const allowedMentions = { parse: [] };
  if (p.embed) return { embeds: [p.embed], allowedMentions };
  if (p.poll) return { poll: p.poll };
  if (p.components) return { content: p.content, components: p.components, allowedMentions };
  const text = p.content || tr(cfg, 'Done.');
  if (!cfg.core.respondWithEmbeds) return { content: text, allowedMentions };
  const embed = new EmbedBuilder()
    .setDescription(text.slice(0, 4096))
    .setColor(Number.parseInt(BOT_BRAND.COLOR_PRIMARY_HEX.slice(1), 16));
  return { embeds: [embed], allowedMentions };
}

export function isMemberAdmin(member: GuildMember): boolean {
  return (
    member.id === member.guild.ownerId ||
    member.permissions.has(PermissionsBitField.Flags.Administrator) ||
    member.permissions.has(PermissionsBitField.Flags.ManageGuild)
  );
}

export function isMemberMod(member: GuildMember): boolean {
  if (isMemberAdmin(member)) return true;
  return (
    member.permissions.has(PermissionsBitField.Flags.ModerateMembers) ||
    member.permissions.has(PermissionsBitField.Flags.BanMembers)
  );
}

export type CommandPermissionLevel = 'everyone' | 'moderator' | 'admin';

/** Whether a member meets a command's required level (owner/admin > moderator > everyone). */
export function memberMeetsLevel(member: GuildMember, level: CommandPermissionLevel): boolean {
  if (level === 'everyone') return true;
  if (level === 'admin') return isMemberAdmin(member);
  return isMemberMod(member);
}

export function parseSnowflake(arg: string | undefined): string | null {
  if (!arg) return null;
  const cleaned = arg
    .replace(/^<[@#][!&]?/, '')
    .replace(/>$/, '')
    .trim();
  return /^\d{17,21}$/.test(cleaned) ? cleaned : null;
}

export async function resolveGuildMember(guild: Guild, rawArg: string | undefined): Promise<GuildMember | null> {
  const id = parseSnowflake(rawArg);
  if (id) {
    return guild.members.fetch(id).catch(() => null);
  }
  if (!rawArg) return null;
  const clean = rawArg.replace(/^@/, '').toLowerCase();
  const cached = guild.members.cache.find(
    (m) => m.user.username.toLowerCase() === clean || m.displayName.toLowerCase() === clean
  );
  if (cached) return cached;
  const searched = await guild.members.fetch({ query: rawArg, limit: 1 }).catch(() => null);
  return searched?.first() ?? null;
}

export function dashboardUrlForGuild(guildId: string, subPath = ''): string {
  const env = loadEnv();
  const cleanSub = subPath.startsWith('/') ? subPath : subPath ? `/${subPath}` : '';
  return `${env.publicUrl}/dashboard/${guildId}${cleanSub}`;
}

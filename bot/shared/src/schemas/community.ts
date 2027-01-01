import { DM_KINDS, SUGGESTION_STATUSES } from '../types/domain.js';
import { z } from 'zod';
import { GAME_LEVELS } from '../constants/levels.js';

const snowflake = z.string().regex(/^\d{17,21}$/);
const optionalSnowflake = snowflake.or(z.literal('')).nullable().optional();
export const PlayersConfigSchema = z.strictObject({
  linkedRoleId: optionalSnowflake,
  syncNames: z.boolean(),
  nameFormat: z.string().trim().min(1).max(64).includes('{name}'),
  nameFormatNoTag: z.string().trim().min(1).max(64).includes('{name}'),
  memberRoleId: optionalSnowflake,
  memberRoleExisting: z.boolean(),
  memberRoleAfterRules: z.boolean(),
});

const gameLevel = z.enum(GAME_LEVELS.map((level) => level.id));
export const RanksConfigSchema = z.strictObject({
  roles: z.partialRecord(gameLevel, snowflake),
  channelId: optionalSnowflake,
});

const label = z.string().trim().max(80);
const words = z.string().trim().max(1500);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const picture = z
  .url({ protocol: /^https$/ })
  .max(2048)
  .or(z.literal(''));
const roles = z.array(snowflake).max(20);
/** A Unicode emoji, or one of the server's own as Discord writes it. */
const emoji = z.string().regex(/^(\p{Extended_Pictographic}\uFE0F?|<a?:\w{2,32}:\d{17,21}>)$/u);

export const StatusConfigSchema = z.strictObject({
  channelId: optionalSnowflake,
  title: z.string().trim().max(200),
  text: words,
  color,
  thumbnailUrl: picture,
  imageUrl: picture,
  showServer: z.boolean(),
  showPlayers: z.boolean(),
  showMatches: z.boolean(),
  showSearching: z.boolean(),
  showSession: z.boolean(),
  joinLabel: label,
  notifyLabel: label,
  voteLabel: label,
  dmKinds: z.array(z.enum(DM_KINDS)),
  playersAt: z.number().int().min(1).max(100),
  dmCooldownMinutes: z.number().int().min(5).max(1440),
  dmText: words,
  votesNeeded: z.number().int().min(1).max(100),
  voteMinutes: z.number().int().min(5).max(1440),
  staffRoles: roles,
  announceChannelId: optionalSnowflake,
  pingRoleId: optionalSnowflake,
  voteText: words,
  startText: words,
  endText: words,
});

export const BroadcastConfigSchema = z.strictObject({
  staffRoles: roles,
  title: z.string().trim().max(200),
  text: words,
  buttonLabel: label,
  color,
  footer: z.string().trim().max(200),
});

export const SuggestionsConfigSchema = z.strictObject({
  channelId: optionalSnowflake,
  title: z.string().trim().max(200),
  text: words,
  buttonLabel: label,
  color,
  upEmoji: emoji,
  downEmoji: emoji,
  allowedRoles: roles,
  staffRoles: roles,
  cooldownMinutes: z.number().int().min(0).max(10_080),
  threads: z.boolean(),
  tellAuthor: z.boolean(),
  statusNames: z.partialRecord(z.enum(SUGGESTION_STATUSES), z.string().trim().max(40)),
});

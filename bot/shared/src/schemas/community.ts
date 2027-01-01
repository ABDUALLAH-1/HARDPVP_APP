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

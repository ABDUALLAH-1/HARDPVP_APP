import { z } from 'zod';
import { GAME_LEVELS } from '../constants/levels.js';

const snowflake = z.string().regex(/^\d{17,21}$/);
const optionalSnowflake = snowflake.or(z.literal('')).nullable().optional();
const wholeNumber = (min: number, max: number) => z.number().int().min(min).max(max);

export const GIVEAWAY_LIMITS = {
  RUNNING: 25,
  WINNERS: 20,
  PRIZE: 200,
  DESCRIPTION: 1000,
  BONUS_ROLES: 10,
  BONUS_ENTRIES: 20,
  MIN_MS: 60_000,
  MAX_MS: 60 * 86_400_000,
} as const;

export const GiveawaysConfigSchema = z.strictObject({
  managerRoles: z.array(snowflake).max(20),
  dmWinners: z.boolean(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
});

export const GiveawayInputSchema = z.strictObject({
  channelId: snowflake,
  prize: z.string().trim().min(1).max(GIVEAWAY_LIMITS.PRIZE),
  description: z.string().trim().max(GIVEAWAY_LIMITS.DESCRIPTION),
  winnerCount: wholeNumber(1, GIVEAWAY_LIMITS.WINNERS),
  durationMs: wholeNumber(GIVEAWAY_LIMITS.MIN_MS, GIVEAWAY_LIMITS.MAX_MS),
  pingRoleId: optionalSnowflake,
  requirements: z.strictObject({
    roleIds: z.array(snowflake).max(10),
    minAccountDays: wholeNumber(0, 3650),
  }),
  bonusEntries: z
    .array(z.strictObject({ roleId: snowflake, entries: wholeNumber(1, GIVEAWAY_LIMITS.BONUS_ENTRIES) }))
    .max(GIVEAWAY_LIMITS.BONUS_ROLES),
});
export type GiveawayInput = z.infer<typeof GiveawayInputSchema>;

export const PlayersConfigSchema = z.strictObject({
  linkedRoleId: optionalSnowflake,
  syncNames: z.boolean(),
});

const gameLevel = z.enum(GAME_LEVELS.map((level) => level.id));
export const RanksConfigSchema = z.strictObject({
  roles: z.partialRecord(gameLevel, snowflake),
  channelId: optionalSnowflake,
});

export const InviteTrackerConfigSchema = z.strictObject({
  logChannelId: optionalSnowflake,
  minAccountDays: wholeNumber(0, 365),
});

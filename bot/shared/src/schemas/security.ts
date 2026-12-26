import { z } from 'zod';

const snowflake = z.string().regex(/^\d{17,21}$/);

export const SecurityConfigSchema = z.strictObject({
  /** Arrives as null or '' when staff clear it. */
  logChannelId: snowflake.or(z.literal('')).nullable().optional(),
  alertRoles: z.array(snowflake).max(20),
  honeypot: z.strictObject({ enabled: z.boolean(), channelId: snowflake.nullable() }),
});

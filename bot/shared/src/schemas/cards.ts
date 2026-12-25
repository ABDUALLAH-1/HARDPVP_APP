import { z } from 'zod';

const color = z.string().regex(/^#[0-9a-f]{6}$/i);

/** The size of every Image Card. The dashboard shrinks uploaded backgrounds to this. */
export const CARD_SIZE = { WIDTH: 934, HEIGHT: 282 } as const;
export const CARD_TEXT_LIMITS = { TITLE: 80, SUBTITLE: 120 } as const;

export const ImageCardStyleSchema = z.strictObject({
  backgroundColor: color,
  backgroundId: z
    .string()
    .regex(/^[0-9a-f]{24}$/)
    .nullable()
    .optional(),
  accentColor: color,
  textColor: color,
});

export const WelcomeCardSchema = z.strictObject({
  enabled: z.boolean(),
  title: z.string().max(CARD_TEXT_LIMITS.TITLE),
  subtitle: z.string().max(CARD_TEXT_LIMITS.SUBTITLE),
  style: ImageCardStyleSchema,
});

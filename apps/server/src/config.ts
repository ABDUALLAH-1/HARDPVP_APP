import { z } from 'zod';

const optional = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);
const flag = z
  .string()
  .optional()
  .transform((value) => value === 'true' || value === '1');

const schema = z.object({
  PORT: z.coerce.number().int().default(20049),
  HOST: z.string().default('0.0.0.0'),
  PUBLIC_URL: z.string().url().default('http://localhost:20049'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  MONGODB_DB: z.string().default('hardpvp'),
  DISCORD_CLIENT_ID: optional,
  DISCORD_CLIENT_SECRET: optional,
  /** Reads new Discord pictures and names. Without it they only change when a player signs in again. */
  DISCORD_BOT_TOKEN: optional,
  /** An invite to the Discord server that never expires, for the website and the app. */
  DISCORD_INVITE_URL: optional.pipe(z.url({ protocol: /^https$/ }).optional()),
  /** Shown to everyone on the legal pages, next to the Discord server. */
  CONTACT_EMAIL: optional.pipe(z.email().optional()),
  ROBLOX_CLIENT_ID: optional,
  ROBLOX_CLIENT_SECRET: optional,
  ERLC_API_URL: z.string().url().default('https://api.erlc.gg'),
  ERLC_SERVER_KEY: optional,
  ERLC_APP_KEY: optional,
  /** The key ER:LC signs its webhook with. Only tests use their own. */
  ERLC_WEBHOOK_KEY: optional,
  /** Only the simulator uses a shorter gap. */
  ERLC_COMMAND_INTERVAL_MS: z.coerce.number().int().min(50).default(5_100),
  LIVEKIT_URL: optional,
  LIVEKIT_API_KEY: optional,
  LIVEKIT_API_SECRET: optional,
  /** Discord ids that are the owners. Only they hand out Staff Access. */
  OWNER_DISCORD_IDS: z
    .string()
    .default('')
    .transform((value) => value.split(',').map((id) => id.trim()).filter(Boolean)),
  GITHUB_REPO: z.string().default('ABDUALLAH-1/HARDPVP_APP'),
  /** Where the pictures of the map are kept once somebody has looked at them. */
  MAP_FOLDER: z.string().default('map'),
  /** Where the Profile Banners that Players uploaded are kept. */
  BANNER_FOLDER: z.string().default('banners'),
  /** The pictures owners upload for the Store and for Arenas. */
  PICTURE_FOLDER: z.string().default('pictures'),
  /** Where RockHard Bot listens on this machine. Without it, the dashboard's addresses do not exist. */
  BOT_PORT: z.coerce.number().int().optional(),
  /** What RockHard Bot shows to read the players. Without it, that address does not exist. */
  BOT_KEY: optional,
  /**
   * Signs in the one demo account that the Microsoft Store's reviewers use, without Discord or Roblox.
   * Shorter than 24 characters counts as not set, so that a code nobody could guess is the only kind there is.
   */
  REVIEW_CODE: optional.transform((value) => (value && value.length >= 24 ? value : undefined)),
  /** Lets test players sign in without Discord. Never set this on the real server. */
  DEV_LOGIN: flag,
});
export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) throw new Error(`Settings are missing or wrong:\n${z.prettifyError(parsed.error)}`);
  const config = parsed.data;
  if (config.DEV_LOGIN && env.NODE_ENV === 'production') {
    throw new Error('DEV_LOGIN cannot be used with NODE_ENV=production');
  }
  return config;
}

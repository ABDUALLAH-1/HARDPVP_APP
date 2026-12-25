import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

export interface AppEnv {
  port: number;
  host: string;
  nodeEnv: string;
  publicUrl: string;
  extraCorsOrigins: string[];
  logLevel: string;
  discordToken: string;
  discordClientId: string;
  discordClientSecret: string;
  /** The one Discord server this bot serves. */
  discordGuildId: string;
  discordRedirectUri: string;
  mongodbUri: string;
  mongodbDbName: string;
  mongodbDnsServers: string[];
  sessionSecret: string;
  turnstileSiteKey: string;
  turnstileSecretKey: string;
  /** Above this, Image Cards are replaced by text (see imageCard.ts). */
  cardMemoryLimitMb: number;
  /** Keys for Social Alerts. Without them, that service cannot be followed. */
  twitchClientId: string;
  twitchClientSecret: string;
  kickClientId: string;
  kickClientSecret: string;
  /** The backend of the app, and the key it knows this bot by. Without them, Players and Ranks do nothing. */
  gameUrl: string;
  gameKey: string;
  emojis: {
    check: string;
    cross: string;
    info: string;
    logo: string;
  };
}

export const DEFAULT_DEV_SESSION_SECRET = 'rockhard-dev-session-secret-change-in-production';
const LOG_LEVELS = new Set(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);

// Generated once per process when production has no usable SESSION_SECRET.
let ephemeralSecret: string | null = null;
let warnedAboutSecret = false;

export function resolveSessionSecret(raw: string | undefined, nodeEnv: string): string {
  const value = (raw ?? '').trim();
  const usable = value.length >= 32 && value !== DEFAULT_DEV_SESSION_SECRET;
  if (usable) return value;
  if (nodeEnv !== 'production') return value || DEFAULT_DEV_SESSION_SECRET;

  // Never run production on a known/weak secret: fall back to a random one for this process.
  ephemeralSecret ??= crypto.randomBytes(48).toString('hex');
  if (!warnedAboutSecret) {
    warnedAboutSecret = true;
    console.error(
      '[RockHard Bot] SECURITY: SESSION_SECRET is missing, too short (<32 chars) or the default value. ' +
        'Using a random secret for this run. Set a long random SESSION_SECRET in .env.'
    );
  }
  return ephemeralSecret;
}

export function loadEnv(): AppEnv {
  const port = Number(process.env.PORT || 20027);
  const publicUrl = (process.env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/+$/, '');
  const dnsRaw = process.env.MONGODB_DNS_SERVERS || '1.1.1.1,8.8.8.8';
  const nodeEnv = process.env.NODE_ENV || 'development';
  const logLevelRaw = (process.env.LOG_LEVEL || (nodeEnv === 'production' ? 'warn' : 'info')).toLowerCase();

  return {
    port: Number.isFinite(port) && port > 0 ? port : 20027,
    host: process.env.HOST || '0.0.0.0',
    nodeEnv,
    publicUrl,
    extraCorsOrigins: (process.env.CORS_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean),
    logLevel: LOG_LEVELS.has(logLevelRaw) ? logLevelRaw : 'warn',
    discordToken: process.env.DISCORD_TOKEN || '',
    discordClientId: process.env.DISCORD_CLIENT_ID || '',
    discordClientSecret: process.env.DISCORD_CLIENT_SECRET || '',
    discordGuildId: (process.env.DISCORD_GUILD_ID || '').trim(),
    discordRedirectUri: process.env.DISCORD_REDIRECT_URI || `${publicUrl}/api/auth/callback`,
    mongodbUri: process.env.MONGODB_URI || '',
    mongodbDbName: (process.env.MONGODB_DB_NAME || 'rockhard').trim() || 'rockhard',
    mongodbDnsServers: dnsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    sessionSecret: resolveSessionSecret(process.env.SESSION_SECRET, nodeEnv),
    turnstileSiteKey: (process.env.TURNSTILE_SITE_KEY || '').trim(),
    turnstileSecretKey: (process.env.TURNSTILE_SECRET_KEY || '').trim(),
    twitchClientId: (process.env.TWITCH_CLIENT_ID || '').trim(),
    twitchClientSecret: (process.env.TWITCH_CLIENT_SECRET || '').trim(),
    kickClientId: (process.env.KICK_CLIENT_ID || '').trim(),
    kickClientSecret: (process.env.KICK_CLIENT_SECRET || '').trim(),
    gameUrl: (process.env.GAME_URL || '').trim().replace(/\/+$/, ''),
    gameKey: (process.env.GAME_KEY || '').trim(),
    cardMemoryLimitMb: Number(process.env.CARD_MEMORY_LIMIT_MB) || 350,
    emojis: {
      check: process.env.ROCKHARD_EMOJI_CHECK || '✅',
      cross: process.env.ROCKHARD_EMOJI_CROSS || '❌',
      info: process.env.ROCKHARD_EMOJI_INFO || 'ℹ️',
      logo: process.env.ROCKHARD_EMOJI_LOGO || '🪨',
    },
  };
}

/** Cloudflare's published test keys answer without checking anything. */
export const isTurnstileTestKey = (secret: string): boolean => /^[123]x0{10,}/.test(secret);

/** Human-readable problems with the configuration, logged once at boot. */
export function describeEnvProblems(env: AppEnv): string[] {
  const problems: string[] = [];
  if (!env.discordToken) problems.push('DISCORD_TOKEN is not set: the bot will stay offline.');
  if (!env.discordClientId)
    problems.push('DISCORD_CLIENT_ID is not set: login, invite links and slash commands will not work.');
  if (!env.discordClientSecret) problems.push('DISCORD_CLIENT_SECRET is not set: dashboard login will fail.');
  if (!/^\d{17,21}$/.test(env.discordGuildId))
    problems.push('DISCORD_GUILD_ID is not a server id: the dashboard has no server to open.');
  if (!env.mongodbUri) problems.push('MONGODB_URI is not set: nothing will be saved.');
  if (env.nodeEnv === 'production' && !env.publicUrl.startsWith('https://')) {
    problems.push('PUBLIC_URL is not https in production: session cookies will not be marked Secure.');
  }
  if (Boolean(env.turnstileSiteKey) !== Boolean(env.turnstileSecretKey)) {
    problems.push('Only one of the two TURNSTILE keys is set: the website check for new members will not work.');
  } else if (isTurnstileTestKey(env.turnstileSecretKey)) {
    problems.push('TURNSTILE_SECRET_KEY is a Cloudflare test key: the website check lets everyone in.');
  }
  return problems;
}

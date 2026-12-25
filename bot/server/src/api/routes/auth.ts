import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Client } from 'discord.js';
import { loadEnv } from '../../config/env.js';
import { isDbConnected } from '../../db/connection.js';
import { UserPreferenceModel, UserSessionModel } from '../../db/models/System.js';
import { getGuildConfig } from '../../services/guildConfigCache.js';
import { encryptToken } from '../../services/tokenCrypto.js';
import { actorCan, requireAuth, resolveGuildActor, resolveOptionalAuthUser } from '../middleware/auth.js';
import { createRateLimiter } from '../rateLimit.js';

/** Only same-site paths: "/x" is fine, "//evil.com" or "/\evil.com" (protocol-relative) is not. */
export function isSafeRedirect(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.startsWith('/\\') &&
    value.length < 512
  );
}

export async function registerAuthRoutes(app: FastifyInstance, discordClient: Client) {
  const env = loadEnv();
  const loginLimiter = createRateLimiter('login', 20, 60_000);

  app.get('/api/v1/health', async () => ({
    ok: true,
    botReady: discordClient.isReady(),
    dbConnected: isDbConnected(),
    uptimeSec: Math.floor(process.uptime()),
    pingMs: Math.max(0, Math.round(discordClient.ws.ping || 0)),
  }));

  app.get('/api/v1/invite', async (_req, reply) => {
    const url = new URL('https://discord.com/oauth2/authorize');
    url.searchParams.set('client_id', env.discordClientId);
    url.searchParams.set('permissions', '8');
    url.searchParams.set('scope', 'bot applications.commands');
    if (env.discordGuildId) {
      url.searchParams.set('guild_id', env.discordGuildId);
      url.searchParams.set('disable_guild_select', 'true');
    }
    return reply.redirect(url.toString());
  });

  app.get('/api/v1/auth/login', { preHandler: [loginLimiter] }, async (req, reply) => {
    const { mode, redirect } = req.query as { mode?: string; redirect?: string };
    if (!env.discordClientId) {
      return reply.redirect('/dashboard?authError=login_not_configured');
    }
    const statePayload = JSON.stringify({
      nonce: crypto.randomBytes(12).toString('hex'),
      redirect: isSafeRedirect(redirect) ? redirect : '/dashboard',
    });
    const state = Buffer.from(statePayload).toString('base64url');
    reply.setCookie('rh_oauth_state', state, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 600,
    });

    const scope = mode === 'appeal' ? 'identify guilds.join' : 'identify';
    const url = new URL('https://discord.com/oauth2/authorize');
    url.searchParams.set('client_id', env.discordClientId);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('redirect_uri', env.discordRedirectUri);
    url.searchParams.set('scope', scope);
    url.searchParams.set('state', state);
    return reply.redirect(url.toString());
  });

  app.get('/api/auth/callback', async (req, reply) => {
    const { code, state } = req.query as { code?: string; state?: string };
    const savedState = req.cookies?.rh_oauth_state;
    if (!code || !state || state !== savedState) {
      return reply.redirect('/dashboard?authError=invalid_state');
    }

    let redirectPath = '/dashboard';
    try {
      const parsed = JSON.parse(Buffer.from(state, 'base64url').toString('utf8')) as {
        redirect?: string;
      };
      if (isSafeRedirect(parsed.redirect)) redirectPath = parsed.redirect;
    } catch {
      // Keep the default
    }

    try {
      return await finishOAuthLogin(reply, code, redirectPath);
    } catch (err) {
      req.log.error({ err }, 'OAuth callback failed');
      reply.clearCookie('rh_oauth_state', { path: '/' });
      return reply.redirect('/dashboard?authError=login_failed');
    }
  });

  async function finishOAuthLogin(reply: FastifyReply, code: string, redirectPath: string) {
    const tokenRes = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.discordClientId,
        client_secret: env.discordClientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: env.discordRedirectUri,
      }),
    });

    if (!tokenRes.ok) {
      return reply.redirect('/dashboard?authError=token_exchange_failed');
    }

    const tokenData = (await tokenRes.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
      scope: string;
    };

    const userRes = await fetch('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userRes.ok) {
      return reply.redirect('/dashboard?authError=user_fetch_failed');
    }

    const dUser = (await userRes.json()) as {
      id: string;
      username: string;
      global_name?: string | null;
      avatar?: string | null;
    };

    const sessionId = crypto.randomBytes(32).toString('hex');
    await UserSessionModel.create({
      _id: sessionId,
      userId: dUser.id,
      username: dUser.username,
      globalName: dUser.global_name || dUser.username,
      avatar: dUser.avatar ?? null,
      accessToken: encryptToken(tokenData.access_token, sessionId),
      refreshToken: encryptToken(tokenData.refresh_token ?? '', sessionId),
      scopes: (tokenData.scope || '').split(' ').filter(Boolean),
      expiresAt: new Date(Date.now() + tokenData.expires_in * 1000),
    });

    reply.clearCookie('rh_oauth_state', { path: '/' });
    reply.setCookie('rh_session', sessionId, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: env.nodeEnv === 'production' && env.publicUrl.startsWith('https://'),
      maxAge: Math.min(tokenData.expires_in, 7 * 86400),
    });

    return reply.redirect(redirectPath);
  }

  app.get('/api/v1/auth/me', async (req, reply) => {
    const user = await resolveOptionalAuthUser(req);
    if (!user) {
      return reply.send({ authenticated: false, user: null, server: null, preferences: null });
    }

    const pref = await UserPreferenceModel.findByIdAndUpdate(
      user.userId,
      { $setOnInsert: { _id: user.userId } },
      { upsert: true, returnDocument: 'after' }
    ).lean();

    const guild = discordClient.guilds.cache.get(env.discordGuildId);
    const actor = guild && (await resolveGuildActor(guild, user.userId));
    const canOpen = Boolean(
      actor?.member && actorCan(await getGuildConfig(guild!.id), actor, user.userId, 'overview', 'view')
    );

    return reply.send({
      authenticated: true,
      user: {
        userId: user.userId,
        username: user.username,
        globalName: user.globalName,
        avatarUrl: user.avatar ? `https://cdn.discordapp.com/avatars/${user.userId}/${user.avatar}.png?size=128` : null,
        scopes: user.scopes,
      },
      preferences: pref,
      server: { id: env.discordGuildId, botPresent: Boolean(guild), canOpen },
    });
  });

  app.patch('/api/v1/auth/preferences', { preHandler: [requireAuth] }, async (req) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const allowed: Record<string, unknown> = {};
    if (body.language === 'en' || body.language === 'ar') allowed.language = body.language;
    if (body.theme === 'dark' || body.theme === 'light') allowed.theme = body.theme;

    return UserPreferenceModel.findByIdAndUpdate(
      req.authUser!.userId,
      { $set: allowed },
      { upsert: true, returnDocument: 'after' }
    ).lean();
  });

  app.post('/api/v1/auth/logout', async (req, reply) => {
    const user = await resolveOptionalAuthUser(req);
    if (user) {
      await UserSessionModel.deleteOne({ _id: user.sessionId }).catch(() => null);
    }
    reply.clearCookie('rh_session', { path: '/' });
    return { ok: true };
  });
}

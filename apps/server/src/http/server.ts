import { createHash, timingSafeEqual } from 'node:crypto';
import { clientMessageSchema, type Board, type ServerMessage } from '@hardpvp/shared';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { WebSocketServer, type WebSocket } from 'ws';
import { z, ZodError } from 'zod';
import type { Backend } from '../backend.ts';
import type { PlayerDoc } from '../db/store.ts';
import { Admin } from '../services/admin.ts';
import { UserError } from '../services/errors.ts';
import type { Connection } from '../services/sockets.ts';
import { dashboardForward, isDashboard } from './dashboard.ts';
import { Limiter } from './limiter.ts';
import { SITE_FILES, siteFile } from './website/files.ts';
import { homePage } from './website/home.ts';
import { downloadUrl, privacyPage, resultPage, termsPage, wordmark } from './website/pages.ts';

const HEARTBEAT_MS = 25_000;
const beginInput = z.object({ challenge: z.string().length(43), port: z.number().int().min(1024).max(65535) });
const claimInput = z.object({ attemptId: z.string().max(64), code: z.string().max(64), verifier: z.string().min(43).max(128) });
const oauthQuery = z.object({ code: z.string().max(4000).optional(), state: z.string().max(64).optional() });

export async function createServer(backend: Backend): Promise<FastifyInstance> {
  const app = Fastify({ trustProxy: true, bodyLimit: 64 * 1024, logger: false, forceCloseConnections: true });
  const admin = new Admin(backend);
  const signInLimit = new Limiter(30, 30);
  /** Per player, since every one of these asks Roblox something. */
  const profileLimit = new Limiter(12, 12);
  const requestLimit = new Limiter(80, 300);
  /** Everyone together, for a flood that keeps changing its address or token. */
  const totalLimit = new Limiter(1_000, 12_000);

  const fail = (error: unknown): { status: number; code: string; message: string } => {
    if (error instanceof UserError) return { status: error.status, code: error.code, message: error.message };
    if (error instanceof ZodError) return { status: 400, code: 'bad_input', message: z.prettifyError(error) };
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500) return { status, code: 'bad_request', message: (error as Error).message };
    backend.log('Request failed', error);
    return { status: 500, code: 'server_error', message: 'Something broke on our side. Try again in a moment.' };
  };
  app.setErrorHandler((error, _request, reply) => {
    const { status, code, message } = fail(error);
    return reply.status(status).send({ code, message });
  });
  app.setNotFoundHandler((_request, reply) => reply.status(404).send({ code: 'not_found', message: 'Not found' }));

  const tokenOf = (request: FastifyRequest): string => {
    const header = request.headers.authorization ?? '';
    return header.startsWith('Bearer ') ? header.slice(7) : '';
  };
  // The bot has its own limits and headers, so its requests go straight on.
  const toBot = backend.config.BOT_PORT ? dashboardForward(backend.config.BOT_PORT) : null;
  app.addHook('onRequest', async (request, reply) => {
    if (!toBot || !isDashboard(request.raw.url!)) return;
    reply.hijack();
    toBot(request.raw, reply.raw);
  });

  // The app authenticates with a token it adds itself, so other origins gain nothing from reading replies.
  app.addHook('onRequest', async (request, reply) => {
    reply.header('access-control-allow-origin', '*');
    reply.header('access-control-allow-headers', 'authorization, content-type');
    reply.header('access-control-allow-methods', 'GET, POST, PATCH');
    reply.header('access-control-max-age', '86400');
    reply.header('x-content-type-options', 'nosniff');
    if (request.method === 'OPTIONS') return reply.status(204).send();
    // One visit asks for some twenty of these, straight from memory. Counting them would lock out players at the same address.
    if (request.url.startsWith(SITE_FILES)) return;
    // Players behind the host's proxy may share an address, so a signed-in one is counted by token.
    if (!totalLimit.allow('all') || !requestLimit.allow(tokenOf(request) || request.ip)) throw new UserError('slow_down', 'Too many requests. Wait a moment.', 429);
  });

  const signedIn = async (request: FastifyRequest): Promise<PlayerDoc> => {
    const token = tokenOf(request);
    const doc = token ? await backend.auth.session(token) : null;
    if (!doc) throw new UserError('signed_out', 'Sign in again.', 401);
    return doc;
  };

  // ------------------------------------------------------------ website

  const html = (body: string) => ({ type: 'text/html; charset=utf-8', body });
  const site = (path: string, build: () => { type: string; body: string }) =>
    app.get(path, (_request, reply) => {
      const { type, body } = build();
      return reply.header('content-type', type).send(body);
    });
  site('/', () => html(homePage(backend.status(), backend.links)));
  site('/privacy', () => html(privacyPage(backend.links)));
  site('/terms', () => html(termsPage(backend.links)));
  site('/wordmark.svg', () => ({ type: 'image/svg+xml', body: wordmark }));
  app.get<{ Params: { name: string } }>(`${SITE_FILES}:name`, (request, reply) => {
    const file = siteFile(request.params.name);
    if (!file) return reply.callNotFound();
    // The address changes with the content, so a browser never has to ask again.
    return reply.header('content-type', file.type).header('cache-control', 'public, max-age=31536000, immutable').send(file.body);
  });
  app.get('/download', async (_request, reply) => reply.redirect(await downloadUrl(backend.config.GITHUB_REPO)));
  app.get('/health', async () => ({ ok: true, erlc: backend.status().state }));

  // ------------------------------------------------------------ signing in

  app.get('/v1/info', async () => ({ status: backend.status(), providers: backend.auth.providers }));

  app.post('/v1/auth/discord', async (request) => {
    if (!signInLimit.allow(request.ip)) throw new UserError('slow_down', 'Too many tries. Wait a minute.', 429);
    return backend.auth.begin('discord', beginInput.parse(request.body), null);
  });
  app.post('/v1/auth/roblox', async (request) => {
    const doc = await signedIn(request);
    if (doc.roblox) throw new UserError('already_linked', 'Your Roblox account is already linked.');
    return backend.auth.begin('roblox', beginInput.parse(request.body), doc._id);
  });
  for (const provider of ['discord', 'roblox'] as const) {
    app.get(`/auth/${provider}/callback`, async (request, reply) => {
      try {
        return await reply.redirect(await backend.auth.answer(provider, oauthQuery.parse(request.query)));
      } catch (error) {
        const { status, message } = fail(error);
        return reply.status(status).header('content-type', 'text/html; charset=utf-8').send(resultPage(message));
      }
    });
  }
  app.post('/v1/auth/claim', async (request) => {
    if (!signInLimit.allow(request.ip)) throw new UserError('slow_down', 'Too many tries. Wait a minute.', 429);
    const result = await backend.auth.claim(claimInput.parse(request.body));
    const doc = backend.people.cached(result.me.id);
    if (doc) backend.linked(doc);
    return result;
  });
  app.post('/v1/auth/profile/begin', async (request) => {
    const doc = await signedIn(request);
    if (doc.roblox) throw new UserError('already_linked', 'Your Roblox account is already linked.');
    if (!profileLimit.allow(doc._id)) throw new UserError('slow_down', 'Too many tries. Wait a minute.', 429);
    const { username, fresh } = z
      .object({ username: z.string().trim().min(3).max(20), fresh: z.boolean().default(false) })
      .parse(request.body);
    return backend.profileCodes.begin(doc._id, username, fresh);
  });
  app.post('/v1/auth/profile/finish', async (request) => {
    const doc = await signedIn(request);
    if (doc.roblox) return { me: backend.people.me(doc) };
    if (!profileLimit.allow(doc._id)) throw new UserError('slow_down', 'Too many tries. Wait a minute.', 429);
    const linked = await backend.auth.link(doc._id, await backend.profileCodes.finish(doc._id));
    backend.linked(linked);
    return { me: backend.people.me(linked) };
  });
  // Apps up to 0.1.8 still ask for a message inside the game, which Roblox hides from the player.
  app.post('/v1/auth/code/begin', async () => {
    throw new UserError('old_app', 'This version cannot link Roblox any more. Restart HARDPVP to update it, then link again.', 410);
  });
  app.post('/v1/auth/out', async (request) => {
    await backend.auth.signOut(tokenOf(request));
    return { ok: true };
  });
  if (backend.config.DEV_LOGIN) {
    app.post('/v1/dev/sign-in', async (request) =>
      backend.auth.devSignIn(z.object({ name: z.string(), robloxId: z.string() }).parse(request.body)),
    );
  }

  // ------------------------------------------------------------ pages in the app

  app.get('/v1/me', async (request) => ({ me: backend.people.me(await signedIn(request)) }));
  app.patch('/v1/me', async (request) => {
    const doc = await signedIn(request);
    const { bio } = z.object({ bio: z.string().trim().max(160) }).parse(request.body);
    const me = backend.people.me(await backend.people.update(doc._id, { $set: { bio } }));
    backend.sendMe(doc._id);
    return { me };
  });
  app.get<{ Params: { board: string } }>('/v1/leaderboard/:board', async (request) => {
    const doc = await signedIn(request);
    const page = await backend.people.leaderboard(request.params.board as Board, doc._id);
    // The first three stand there with their whole avatar, whether or not they played lately.
    const podium = await backend.people.many(page.rows.slice(0, 3).map((row) => row.player.id));
    for (const best of podium.values()) backend.freshen(best);
    return page;
  });
  app.get('/v1/players', async (request) => {
    const viewer = await signedIn(request);
    const { q } = z.object({ q: z.string().max(40).default('') }).parse(request.query);
    return { players: await backend.people.search(q, viewer) };
  });
  app.get<{ Params: { id: string } }>('/v1/players/:id', async (request) => {
    const viewer = await signedIn(request);
    const doc = await backend.people.must(request.params.id);
    backend.freshen(doc);
    return { profile: await backend.people.profile(doc, viewer, backend.presence(doc._id)) };
  });
  app.get<{ Params: { id: string } }>('/v1/players/:id/matches', async (request) => {
    await signedIn(request);
    const { before } = z.object({ before: z.coerce.number().optional() }).parse(request.query);
    return { matches: await backend.people.history(request.params.id, before ?? null) };
  });
  app.get('/v1/arenas', async (request) => {
    await signedIn(request);
    return {
      arenas: backend.arenas
        .filter((a) => a.enabled)
        .map(({ id, name, imageUrl, modes }) => ({ id, name, imageUrl, modes })),
    };
  });
  app.get('/v1/events', async (request) => {
    await signedIn(request);
    return { events: await backend.events(false) };
  });
  app.post('/v1/voice', async (request) => backend.voiceAccess((await signedIn(request))._id));

  // ------------------------------------------------------------ RockHard Bot

  const botKey = backend.config.BOT_KEY;
  if (botKey) {
    const digest = (text: string) => createHash('sha256').update(text).digest();
    const expected = digest(botKey);
    app.get('/bot/players', async (request) => {
      if (!timingSafeEqual(digest(tokenOf(request)), expected)) throw new UserError('no_access', 'Only for RockHard Bot.', 401);
      const { since } = z.object({ since: z.string().max(64).optional() }).parse(request.query);
      return backend.roster.read(since ?? null);
    });
  }

  // ------------------------------------------------------------ staff

  app.get('/v1/admin/overview', async (request) => admin.overview(await signedIn(request)));
  app.get('/v1/admin/arenas', async (request) => {
    admin.require(await signedIn(request), 'helper');
    return { arenas: backend.arenas, lastCheck: admin.lastCheck };
  });
  app.get('/v1/admin/events', async (request) => {
    admin.require(await signedIn(request), 'helper');
    return { events: await backend.events(true) };
  });
  app.get('/v1/admin/audit', async (request) => ({ rows: await admin.auditLog(await signedIn(request)) }));
  app.get<{ Params: { robloxId: string } }>('/v1/admin/capture/:robloxId', async (request) =>
    admin.capture(await signedIn(request), request.params.robloxId),
  );
  app.post<{ Params: { action: string } }>('/v1/admin/do/:action', async (request) =>
    admin.run(await signedIn(request), request.params.action, request.body),
  );

  // ------------------------------------------------------------ live connection

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });
  app.server.on('upgrade', (request, socket, head) => {
    if (!request.url?.startsWith('/ws')) return socket.destroy();
    sockets.handleUpgrade(request, socket, head, (ws) => live(ws));
  });

  const live = (ws: WebSocket): void => {
    let connection: Connection | null = null;
    let greeting = false;
    let alive = true;
    const limit = new Limiter(30, 600);
    const send = (message: ServerMessage) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
    };
    // Not 4001, which signs the player out: a slow connection says nothing about who they are.
    const deadline = setTimeout(() => connection ?? ws.close(4000, 'too_slow'), 15_000);
    const heartbeat = setInterval(() => {
      if (!alive) return ws.terminate();
      alive = false;
      ws.ping();
    }, HEARTBEAT_MS);
    ws.on('pong', () => (alive = true));
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      clearTimeout(deadline);
      clearInterval(heartbeat);
      if (connection) backend.disconnect(connection);
      connection = null;
    });
    ws.on('message', async (data) => {
      alive = true;
      if (!limit.allow('all')) return ws.close(4008, 'slow_down');
      let parsed;
      try {
        parsed = clientMessageSchema.safeParse(JSON.parse(String(data)));
      } catch {
        return ws.close(4002, 'bad_message');
      }
      if (!parsed.success) return ws.close(4002, 'bad_message');
      const message = parsed.data;
      if (message.t === 'auth') {
        if (greeting) return;
        greeting = true;
        try {
          const doc = await backend.auth.session(message.token);
          if (!doc) return ws.close(4001, 'signed_out');
          if (ws.readyState !== ws.OPEN) return;
          connection = { playerId: doc._id, surface: message.surface, send };
          await backend.connect(connection, doc);
        } catch (error) {
          fail(error);
          ws.close(1011, 'server_error');
        }
        return;
      }
      if (message.t === 'ping') return send({ t: 'pong', id: message.id, now: backend.now() });
      if (!connection) return ws.close(4001, 'signed_out');
      try {
        await backend.handle(connection.playerId, message);
        send({ t: 'ok', id: message.id });
      } catch (error) {
        const { code, message: text } = fail(error);
        send({ t: 'fail', id: message.id, code, message: text });
      }
    });
  };
  app.addHook('preClose', async () => {
    for (const ws of sockets.clients) ws.terminate();
    sockets.close();
  });
  return app;
}

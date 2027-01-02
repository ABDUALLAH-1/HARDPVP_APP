import { createHash, timingSafeEqual } from 'node:crypto';
import {
  arenaOnMap,
  clientMessageSchema,
  deskQuestionSchema,
  discordRolesSchema,
  PICTURES,
  type Board,
  type ServerMessage,
  appApi,
  type AppBody,
  type AppQuery,
  type AppReply,
  type AppRoute,
} from '@hardpvp/shared';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { WebSocketServer, type WebSocket } from 'ws';
import { z, ZodError } from 'zod';
import type { Backend } from '../backend.ts';
import type { PlayerDoc } from '../db/store.ts';
import { Admin } from '../services/admin.ts';
import { ERLC_WEBHOOK_KEY, isFromErlc } from '../services/chat.ts';
import { BANNERS } from '../services/cosmetics.ts';
import { UserError } from '../services/errors.ts';
import type { Connection } from '../services/sockets.ts';
import { arabic, inArabic, languageOf, type Language } from '../texts/arabic.ts';
import { dashboardForward, isDashboard } from './dashboard.ts';
import { addressOf } from './caller.ts';
import { Limiter } from './limiter.ts';
import { SITE_FILES, siteFile } from './website/files.ts';
import { homePage } from './website/home.ts';
import { deleteDataPage, legalPage, privacyPage, termsPage } from './website/legal.ts';
import { downloadUrl, resultPage, wordmark } from './website/pages.ts';

const HEARTBEAT_MS = 25_000;
/** The live messages that carry texts of the backend. The others come too often to look through. */
const SPEAKING = new Set<ServerMessage['t']>(['notice', 'me']);
const said = <T>(language: Language, answer: T): T => (language === 'ar' ? inArabic(answer) : answer);

const oauthQuery = z.object({ code: z.string().max(4000).optional(), state: z.string().max(64).optional() });

/** The address of the map's pictures. */
export const MAP_TILES = '/map/';
/** Room for a picture in base64. The dashboard takes no more either. */
const STAFF_BODY = 1024 * 1024;
/** What a sign-in token looks like. Anything else is counted by address, and never kept. */
const TOKEN = /^[\w-]{43}$/;
export async function createServer(backend: Backend): Promise<FastifyInstance> {
  const app = Fastify({ trustProxy: true, bodyLimit: 64 * 1024, logger: false, forceCloseConnections: true });
  const admin = new Admin(backend);
  const signInLimit = new Limiter(30, 30);
  const requestLimit = new Limiter(80, 300);
  /** Everything from one address, since anyone can make up tokens. Several players may share one. */
  const addressLimit = new Limiter(400, 1_500);
  /** Everyone together, for a flood that keeps changing its address or token. */
  const totalLimit = new Limiter(1_000, 12_000);

  const fail = (error: unknown, language: Language): { status: number; code: string; message: string } => {
    const { message, ...rest } = failure(error);
    return { ...rest, message: (language === 'ar' && arabic(message)) || message };
  };
  const failure = (error: unknown): { status: number; code: string; message: string } => {
    if (error instanceof UserError) return { status: error.status, code: error.code, message: error.message };
    if (error instanceof ZodError) return { status: 400, code: 'bad_input', message: z.prettifyError(error) };
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500) return { status, code: 'bad_request', message: (error as Error).message };
    backend.log('Request failed', error);
    return { status: 500, code: 'server_error', message: 'Something broke on our side. Try again in a moment.' };
  };
  const spoken = (request: FastifyRequest): Language => languageOf(request.headers['accept-language']);
  app.setErrorHandler((error, request, reply) => {
    const { status, code, message } = fail(error, spoken(request));
    return reply.status(status).send({ code, message });
  });
  app.setNotFoundHandler((_request, reply) => reply.status(404).send({ code: 'not_found', message: 'Not found' }));

  // Cloudflare says how the visitor came. The address the host sees is the same either way.
  const secure = backend.config.PUBLIC_URL.startsWith('https://') ? backend.config.PUBLIC_URL.replace(/\/$/, '') : null;
  app.addHook('onRequest', async (request, reply) => {
    if (!secure) return;
    if (String(request.headers['cf-visitor']).includes('"scheme":"http"')) return reply.redirect(secure + request.url, 308);
    reply.header('strict-transport-security', 'max-age=15552000');
  });

  const tokenOf = (request: FastifyRequest): string => {
    const header = request.headers.authorization ?? '';
    return header.startsWith('Bearer ') ? header.slice(7) : '';
  };
  const digest = (text: string) => createHash('sha256').update(text).digest();
  const botKey = backend.config.BOT_KEY ? digest(backend.config.BOT_KEY) : null;
  const isBot = (request: FastifyRequest): boolean => botKey !== null && timingSafeEqual(digest(tokenOf(request)), botKey);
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
    if (request.url.startsWith(SITE_FILES) || request.url.startsWith(MAP_TILES) || request.url.startsWith(BANNERS)) return;
    // The dashboard counts its own visitors.
    if (request.url.startsWith('/bot/') && isBot(request)) return;
    // Players may share an address, so a signed-in one is also counted by token.
    const address = addressOf(request.headers, request.ip);
    const token = tokenOf(request);
    // The shared allowance comes last, so that whoever is refused takes nothing from the others.
    if (!addressLimit.allow(address) || !requestLimit.allow(TOKEN.test(token) ? token : address) || !totalLimit.allow('all'))
      throw new UserError('slow_down', 'Too many requests. Wait a moment.', 429);
  });

  const signedIn = async (request: FastifyRequest): Promise<PlayerDoc> => {
    const token = tokenOf(request);
    const doc = token ? await backend.auth.session(token) : null;
    if (!doc) throw new UserError('signed_out', 'Sign in again.', 401);
    return doc;
  };

  /**
   * One of the app's requests, as packages/shared lists them. `body` and `query` read what was sent, and are called
   * after it is known who asks, so that a stranger is not told what was wrong with it.
   */
  const on = <K extends AppRoute>(
    route: K,
    handler: (request: FastifyRequest<{ Params: Record<string, string> }>, read: { body: () => AppBody<K>; query: () => AppQuery<K> }, reply: FastifyReply) => Promise<AppReply<K> | void>,
    options: { bodyLimit?: number } = {},
  ): void => {
    const [method, url] = route.split(' ') as ['GET' | 'POST' | 'PATCH', string];
    const asked = appApi[route] as { body?: z.ZodType; query?: z.ZodType };
    app.route<{ Params: Record<string, string> }>({
      ...options,
      method,
      url,
      handler: (request, reply) =>
        handler(request, { body: () => asked.body!.parse(request.body) as AppBody<K>, query: () => asked.query!.parse(request.query) as AppQuery<K> }, reply),
    });
  };

  // ------------------------------------------------------------ website

  const html = (body: string) => ({ type: 'text/html; charset=utf-8', body });
  const site = (path: string, build: () => { type: string; body: string }) =>
    app.get(path, (_request, reply) => {
      const { type, body } = build();
      return reply.header('content-type', type).send(body);
    });
  site('/', () => html(homePage(backend.status(), backend.links)));
  // Discord, Roblox and Microsoft are given these addresses, so they stay the same.
  for (const [path, page] of [['/legal', legalPage], ['/privacy', privacyPage], ['/terms', termsPage], ['/delete-data', deleteDataPage]] as const)
    site(path, () => html(page({ links: backend.links, email: backend.config.CONTACT_EMAIL })));
  site('/wordmark.svg', () => ({ type: 'image/svg+xml', body: wordmark }));
  app.get<{ Params: { name: string } }>(`${SITE_FILES}:name`, (request, reply) => {
    const file = siteFile(request.params.name);
    if (!file) return reply.callNotFound();
    // The address changes with the content, so a browser never has to ask again.
    return reply.header('content-type', file.type).header('cache-control', 'public, max-age=31536000, immutable').send(file.body);
  });
  // Pictures of a public map, without anybody on it. A browser cannot send a token with a picture.
  app.get<{ Params: { level: string; name: string } }>(`${MAP_TILES}:level/:name`, async (request, reply) => {
    const at = /^(\d{1,2})_(\d{1,2})\.webp$/.exec(request.params.name);
    const tile = at && /^\d$/.test(request.params.level) ? await backend.county.tile(Number(request.params.level), Number(at[1]), Number(at[2])) : null;
    if (!tile) return reply.status(404).header('cache-control', 'public, max-age=60').send();
    return reply.header('content-type', 'image/webp').header('cache-control', 'public, max-age=2592000, immutable').send(tile);
  });
  // The address of a picture is new with every upload, and nobody can guess it.
  app.get<{ Params: { name: string } }>(`${BANNERS}:name`, async (request, reply) => {
    const picture = await backend.cosmetics.read(request.params.name);
    if (!picture) return reply.status(404).header('cache-control', 'no-store').send();
    return reply
      .header('content-type', picture.type)
      .header('content-length', picture.size)
      // Staff can remove one, so it is not kept for long.
      .header('cache-control', 'public, max-age=3600')
      .send(picture.body);
  });
  app.get<{ Params: { name: string } }>(`${PICTURES}:name`, async (request, reply) => {
    const picture = await backend.pictures.read(request.params.name);
    if (!picture) return reply.status(404).header('cache-control', 'no-store').send();
    return reply
      .header('content-type', picture.type)
      .header('content-length', picture.size)
      .header('cache-control', 'public, max-age=31536000, immutable')
      .send(picture.body);
  });
  app.get('/download', async (_request, reply) => reply.redirect(await downloadUrl(backend.config.GITHUB_REPO)));
  app.get('/health', async () => ({ ok: true, erlc: backend.status().state }));

  // ------------------------------------------------------------ signing in

  on('GET /v1/info', async () => ({ status: backend.status(), providers: backend.auth.providers }));

  on('POST /v1/auth/discord', async (request, { body }) => {
    if (!signInLimit.allow(addressOf(request.headers, request.ip))) throw new UserError('slow_down', 'Too many tries. Wait a minute.', 429);
    return backend.auth.begin('discord', body(), null, addressOf(request.headers, request.ip));
  });
  on('POST /v1/auth/roblox', async (request, { body }) => {
    const doc = await signedIn(request);
    if (doc.roblox) throw new UserError('already_linked', 'Your Roblox account is already linked.');
    return backend.auth.begin('roblox', body(), doc._id, addressOf(request.headers, request.ip));
  });
  for (const provider of ['discord', 'roblox'] as const) {
    app.get(`/auth/${provider}/callback`, async (request, reply) => {
      try {
        return await reply.redirect(await backend.auth.answer(provider, oauthQuery.parse(request.query)));
      } catch (error) {
        const { status, message } = failure(error);
        return reply.status(status).header('content-type', 'text/html; charset=utf-8').send(resultPage(message));
      }
    });
  }
  on('POST /v1/auth/claim', async (request, { body }) => {
    if (!signInLimit.allow(addressOf(request.headers, request.ip))) throw new UserError('slow_down', 'Too many tries. Wait a minute.', 429);
    const result = await backend.auth.claim(body());
    const doc = backend.people.cached(result.me.id);
    if (doc) backend.linked(doc);
    return result;
  });
  on('POST /v1/auth/code/begin', async (request, { body }) => {
    const doc = await signedIn(request);
    if (doc.roblox) throw new UserError('already_linked', 'Your Roblox account is already linked.');
    return backend.linkCodes.begin(doc._id, body().username);
  });
  on('POST /v1/auth/code/finish', async (request, { body }) => {
    const doc = await signedIn(request);
    if (doc.roblox) return { me: backend.people.me(doc) };
    const { code } = body();
    const linked = await backend.auth.link(doc._id, await backend.auth.named(backend.linkCodes.finish(doc._id, code)));
    backend.linked(linked);
    return { me: backend.people.me(linked) };
  });
  on('POST /v1/auth/review', async (request, { body }) => {
    if (!signInLimit.allow(addressOf(request.headers, request.ip))) throw new UserError('slow_down', 'Too many tries. Wait a minute.', 429);
    const result = await backend.auth.reviewSignIn(body().code);
    const doc = backend.people.cached(result.me.id);
    if (doc) backend.linked(doc);
    return result;
  });
  on('POST /v1/auth/out', async (request) => {
    await backend.auth.signOut(tokenOf(request));
    return { ok: true };
  });
  if (backend.config.DEV_LOGIN) {
    app.post('/v1/dev/sign-in', async (request) =>
      backend.auth.devSignIn(z.object({ name: z.string(), robloxId: z.string() }).parse(request.body)),
    );
  }

  // ------------------------------------------------------------ pages in the app

  on('GET /v1/me', async (request) => ({ me: backend.people.me(await signedIn(request)) }));
  on('PATCH /v1/me', async (request, { body }) => {
    const doc = await signedIn(request);
    const { bio } = body();
    const me = backend.people.me(await backend.people.update(doc._id, { $set: { bio } }));
    return { me };
  });
  on('GET /v1/fight-rules', async (request) => {
    await signedIn(request);
    return { rules: backend.fightRules.current };
  });
  on('POST /v1/fight-rules/accept', async (request, { body }) => {
    const doc = await signedIn(request);
    await backend.acceptFightRules(doc._id, body().version);
    return { ok: true };
  });
  on('POST /v1/legal/accept', async (request, { body }) => {
    const doc = await signedIn(request);
    await backend.acceptLegal(doc._id, body().version);
    return { ok: true };
  });
  on('GET /v1/programs', async (request) => ({ programs: backend.cheats.programsAsked(await signedIn(request)) }));
  on('POST /v1/programs', async (request, { body }) => {
    const doc = await signedIn(request);
    await backend.cheats.programs(doc, body().found);
    return { ok: true };
  });
  on('POST /v1/clicks', async (request, { body }) => {
    const doc = await signedIn(request);
    await backend.cheats.clicks(doc, body());
    return { ok: true };
  });
  on('POST /v1/device', async (request, { body }) => {
    const doc = await signedIn(request);
    await backend.cheats.device(doc, body().code);
    return { ok: true };
  });
  on('GET /v1/leaderboard/:board', async (request) => {
    const doc = await signedIn(request);
    const page = await backend.people.leaderboard(request.params.board as Board, doc._id);
    // The first three stand there with their whole avatar, whether or not they played lately.
    const podium = await backend.people.many(page.rows.slice(0, 3).map((row) => row.player.id));
    for (const best of podium.values()) backend.freshen(best);
    return page;
  });
  on('GET /v1/players', async (request, { query }) => {
    const viewer = await signedIn(request);
    const { q } = query();
    return { players: await backend.people.search(q, viewer) };
  });
  on('GET /v1/players/:id', async (request) => {
    const viewer = await signedIn(request);
    const doc = await backend.people.must(request.params.id!);
    backend.freshen(doc);
    return { profile: await backend.people.profile(doc, viewer, backend.presence(doc._id)) };
  });
  on('GET /v1/players/:id/matches', async (request, { query }) => {
    await signedIn(request);
    const { before } = query();
    return { matches: await backend.people.history(request.params.id!, before ?? null) };
  });
  on('GET /v1/matches/:id', async (request) => {
    await signedIn(request);
    return { match: await backend.people.match(request.params.id!, (id) => backend.arenas.find((a) => a.id === id)?.imageUrl ?? null) };
  });
  on('GET /v1/players/:id/trends', async (request) => {
    const viewer = await signedIn(request);
    return { trends: await backend.people.trends(await backend.people.must(request.params.id!), viewer._id) };
  });
  on('GET /v1/missions', async (request) => backend.people.missions(await signedIn(request)));

  // Somebody who is banned can still read why and ask to come back.
  on('GET /v1/record', async (request) => backend.files.own(await signedIn(request)));
  on('POST /v1/appeals', async (request, { body }) => {
    const doc = await signedIn(request);
    await backend.files.appeal(doc, body().text);
    return { ok: true };
  });
  const playing = async (request: FastifyRequest): Promise<PlayerDoc> => {
    const doc = await signedIn(request);
    return backend.eligibility.account(doc, doc._id);
  };
  on('POST /v1/reports', async (request, { body }) => {
    const doc = await playing(request);
    await backend.files.report(doc, body(), 'app');
    return { ok: true };
  });

  on('POST /v1/feedback', async (request, { body }) => {
    const doc = await playing(request);
    await backend.team.rate(doc, body());
    return { ok: true };
  });

  on('GET /v1/clans', async (request) => backend.clans.page((await signedIn(request))._id));
  on('GET /v1/clans/:id', async (request) => ({
    clan: await backend.clans.view(request.params.id!, (await signedIn(request))._id),
  }));
  on('GET /v1/stars', async (request) => backend.stars.page(await signedIn(request)));
  on('POST /v1/stars/number', async (request, { body }) => {
    const doc = await playing(request);
    const { length, price } = body();
    return { number: await backend.stars.drawNumber(doc._id, length, price, backend.cosmetics.off(doc)) };
  });
  on('POST /v1/bundles/buy', async (request, { body }) => {
    const doc = await playing(request);
    const { id, price } = body();
    await backend.cosmetics.buyBundle(doc._id, id, price);
    return { ok: true };
  });
  on('POST /v1/member', async (request, { body }) => {
    const doc = await playing(request);
    const { tier, price } = body();
    await backend.cosmetics.join(doc._id, tier, price);
    return { ok: true };
  });
  on('POST /v1/cosmetics/buy', async (request, { body }) => {
    const doc = await playing(request);
    const { id, price } = body();
    await backend.cosmetics.buy(doc._id, id, price);
    return { ok: true };
  });
  on('POST /v1/cosmetics/wear', async (request, { body }) => {
    const doc = await playing(request);
    const { part, id } = body();
    await backend.cosmetics.wear(doc._id, part, id);
    return { ok: true };
  });
  on('POST /v1/banner/remove', async (request) => {
    await backend.cosmetics.remove((await signedIn(request))._id);
    return { ok: true };
  });
  const uploadLimit = new Limiter(6, 0.5);
  /** Pictures are held in memory while they arrive, so not too many at once. */
  const uploadsLimit = new Limiter(8, 20);
  app.register(async (scope) => {
    scope.addContentTypeParser(['image/webp', 'image/gif'], { parseAs: 'buffer' }, (_request, body, done) => done(null, body));
    // Who it is and how large it is are known before the picture is read.
    scope.addHook('onRequest', async (request) => {
      const doc = await playing(request);
      backend.cosmetics.checkUpload(doc, Number(request.headers['content-length'] ?? Infinity));
      if (!uploadLimit.allow(doc._id)) throw new UserError('slow_down', 'You changed your picture many times. Wait a few minutes.', 429);
      if (!uploadsLimit.allow('all')) throw new UserError('slow_down', 'Too many requests. Wait a moment.', 429);
    });
    scope.post('/v1/banner', { bodyLimit: 20_000_000 }, async (request) => {
      if (!Buffer.isBuffer(request.body)) throw new UserError('bad_picture', 'That picture cannot be used. Try another one.');
      await backend.cosmetics.upload((await signedIn(request))._id, request.body);
      return { ok: true };
    });
  });
  on('POST /v1/clans', async (request, { body }) => {
    const doc = await playing(request);
    return { clan: await backend.clans.create(doc._id, body()) };
  });
  /** Something done in a Clan, answered with the Clan page as it is then. */
  const clanStep = <K extends Extract<AppRoute, `POST /v1/clan/${string}`>>(route: K, step: (doc: PlayerDoc, body: () => AppBody<K>) => unknown) =>
    on(route, async (request, { body }) => {
      const doc = await playing(request);
      await step(doc, body);
      return (await backend.clans.page(doc._id)) as AppReply<K>;
    });
  clanStep('POST /v1/clan/invite', async (doc, body) => {
    const { playerId } = body();
    const { name } = await backend.clans.invite(doc._id, playerId);
    backend.updates.notify(playerId, { tone: 'info', title: `${backend.people.card(doc).name} invited you to the gang ${name}` });
  });
  clanStep('POST /v1/clan/accept', (doc, body) => backend.clans.accept(doc._id, body().clanId));
  clanStep('POST /v1/clan/decline', (doc, body) => backend.clans.decline(doc._id, body().clanId));
  clanStep('POST /v1/clan/kick', (doc, body) => backend.clans.kick(doc._id, body().playerId));
  clanStep('POST /v1/clan/lead', (doc, body) => backend.clans.lead(doc._id, body().playerId));
  clanStep('POST /v1/clan/leave', (doc) => backend.clans.leave(doc._id));
  clanStep('POST /v1/clan/war', (doc, body) => backend.clanWars.ask(doc._id, body()));
  clanStep('POST /v1/clan/warAccept', (doc, body) => backend.clanWars.accept(doc._id, body().warId));
  clanStep('POST /v1/clan/warOff', (doc, body) => backend.clanWars.off(doc._id, body().warId));
  clanStep('POST /v1/clan/warTeam', (doc, body) => {
    const { warId, playerIds } = body();
    return backend.clanWars.lineup(doc._id, warId, playerIds);
  });

  on('GET /v1/arenas', async (request) => {
    await signedIn(request);
    return {
      arenas: backend.arenas
        .filter((a) => a.enabled)
        .map(({ id, name, imageUrl, modes }) => ({ id, name, imageUrl, modes })),
    };
  });
  /** What a Player sees of the map: no zones of the staff, and nobody's position. */
  on('GET /v1/map', async (request) => {
    await signedIn(request);
    const arenas = backend.arenas.flatMap((a) => (a.enabled && arenaOnMap(a, backend.settings.mapSize)) || []);
    return { county: await admin.county(), spots: { arenas, hub: null, marks: [], zones: backend.safeZones.zones.filter((zone) => zone.on) } };
  });
  on('GET /v1/live', async (request) => {
    await signedIn(request);
    return { matches: backend.live() };
  });
  on('GET /v1/week', async (request) => {
    await signedIn(request);
    return backend.bestWeek.page();
  });
  on('GET /v1/events', async (request) => {
    await signedIn(request);
    return { events: await backend.events.list(false) };
  });
  on('POST /v1/events/:id/join', async (request) => {
    const doc = await playing(request);
    const party = backend.parties.of(doc._id);
    if (party && party.leaderId !== doc._id) throw new UserError('party_leader', 'Only the party leader can sign the team up.');
    await backend.events.join(request.params.id!, party ? [doc._id, ...party.members.filter((id) => id !== doc._id)] : [doc._id]);
    return { events: await backend.events.list(false) };
  });
  on('POST /v1/events/:id/leave', async (request) => {
    await backend.events.leave(request.params.id!, (await signedIn(request))._id);
    return { events: await backend.events.list(false) };
  });
  on('POST /v1/voice', async (request) => backend.voiceAccess((await signedIn(request))._id));

  // ------------------------------------------------------------ RockHard Bot

  if (botKey) {
    const onlyBot = (request: FastifyRequest): void => {
      if (!isBot(request)) throw new UserError('no_access', 'Only for RockHard Bot.', 401);
    };
    app.get('/bot/players', async (request) => {
      onlyBot(request);
      const { since } = z.object({ since: z.string().max(64).optional() }).parse(request.query);
      return backend.roster.read(since ?? null);
    });
    // For the status message in Discord. The code of the Game Server is on its join link already.
    app.get('/bot/status', async (request) => {
      onlyBot(request);
      const events = (await backend.events.list(false)).map(({ id, title, startsAt }) => ({ id, title, startsAt }));
      return { ...backend.status(), code: backend.joinCode, events };
    });
    // Staff Access comes from the Discord roles, which only the bot sees.
    app.post('/bot/roles', { bodyLimit: 2 * 1024 * 1024 }, async (request) => {
      onlyBot(request);
      return backend.access.hear(discordRolesSchema.parse(request.body));
    });
    app.post('/bot/desk', async (request) => {
      onlyBot(request);
      return backend.deskAnswer(deskQuestionSchema.parse(request.body));
    });
    // The bot says who is signed in to the dashboard. What they may do is decided here, as for the app.
    const staffInput = z.object({
      discordId: z.string().regex(/^\d{5,25}$/),
      ask: z.enum(['access', 'see', 'do']),
      name: z.string().max(40).default(''),
      input: z.unknown().optional(),
      language: z.enum(['en', 'ar']).default('en'),
    });
    app.post('/bot/staff', { bodyLimit: STAFF_BODY }, async (request) => {
      onlyBot(request);
      const { discordId, ask, name, input, language } = staffInput.parse(request.body);
      const doc = await backend.people.byDiscord(discordId);
      if (ask === 'access') return { access: backend.access.of(discordId), robloxId: doc?.roblox?.id ?? null };
      if (!doc) throw new UserError('no_account', 'Sign in to the HARDPVP app with this Discord account once first.', 403);
      // What goes wrong is told by the same language, which the bot only knows from its own request.
      request.headers['accept-language'] = language;
      const result = ask === 'see' ? await admin.see(doc, name, input) : await admin.run(doc, name, input);
      return { result: said(language, result) };
    });
  }

  // ------------------------------------------------------------ ER:LC's Event Webhook

  app.register(async (hook) => {
    // The signature covers the exact bytes, so the body is not read as JSON before it was checked.
    hook.removeAllContentTypeParsers();
    hook.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, done) => done(null, body));
    hook.post('/erlc/webhook', async (request) => {
      const body = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
      const { 'x-signature-ed25519': signature, 'x-signature-timestamp': timestamp } = request.headers;
      const key = backend.config.ERLC_WEBHOOK_KEY ?? ERLC_WEBHOOK_KEY;
      if (!isFromErlc(key, signature, timestamp, body, backend.now())) throw new UserError('bad_signature', 'Only for ER:LC.', 401);
      backend.hearWebhook(body.toString('utf8'));
      return { ok: true };
    });
  });

  // ------------------------------------------------------------ staff

  app.get<{ Params: { view: string } }>('/v1/admin/see/:view', async (request) =>
    said(spoken(request), await admin.see(await signedIn(request), request.params.view, request.query)),
  );
  app.post<{ Params: { action: string } }>('/v1/admin/do/:action', { bodyLimit: STAFF_BODY }, async (request) =>
    said(spoken(request), await admin.run(await signedIn(request), request.params.action, request.body)),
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
    let language: Language = 'en';
    let alive = true;
    const limit = new Limiter(30, 600);
    const send = (message: ServerMessage) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(SPEAKING.has(message.t) ? said(language, message) : message));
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
        language = message.language;
        try {
          const doc = await backend.auth.session(message.token);
          if (!doc) return ws.close(4001, 'signed_out');
          if (ws.readyState !== ws.OPEN) return;
          connection = { playerId: doc._id, surface: message.surface, send };
          await backend.connect(connection, doc);
        } catch (error) {
          fail(error, language);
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
        const { code, message: text } = fail(error, language);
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

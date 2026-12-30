import { createHash, timingSafeEqual } from 'node:crypto';
import { appealInputSchema, arenaOnMap, buyBundleSchema, buyCosmeticSchema, buyMemberSchema, clanInputSchema, clanWarInputSchema, clickingSchema, clientMessageSchema, deskQuestionSchema, feedbackInputSchema, discordRolesSchema, drawNumberSchema, foundSchema, reportInputSchema, PICTURES, wearSchema, type Board, type LivePage, type ServerMessage } from '@hardpvp/shared';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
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
import { Limiter } from './limiter.ts';
import { SITE_FILES, siteFile } from './website/files.ts';
import { homePage } from './website/home.ts';
import { deleteDataPage, legalPage, privacyPage, termsPage } from './website/legal.ts';
import { downloadUrl, resultPage, wordmark } from './website/pages.ts';

const HEARTBEAT_MS = 25_000;
/** The live messages that carry texts of the backend. The others come too often to look through. */
const SPEAKING = new Set<ServerMessage['t']>(['notice', 'me']);
const said = <T>(language: Language, answer: T): T => (language === 'ar' ? inArabic(answer) : answer);

const beginInput = z.object({ challenge: z.string().length(43), port: z.number().int().min(1024).max(65535) });
const claimInput = z.object({ attemptId: z.string().max(64), code: z.string().max(64), verifier: z.string().min(43).max(128) });
const oauthQuery = z.object({ code: z.string().max(4000).optional(), state: z.string().max(64).optional() });

/** The address of the map's pictures. */
export const MAP_TILES = '/map/';
/** Room for a picture in base64. The dashboard takes no more either. */
const STAFF_BODY = 1024 * 1024;
export async function createServer(backend: Backend): Promise<FastifyInstance> {
  const app = Fastify({ trustProxy: true, bodyLimit: 64 * 1024, logger: false, forceCloseConnections: true });
  const admin = new Admin(backend);
  const signInLimit = new Limiter(30, 30);
  const requestLimit = new Limiter(80, 300);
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
        const { status, message } = failure(error);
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
  app.post('/v1/auth/code/begin', async (request) => {
    const doc = await signedIn(request);
    if (doc.roblox) throw new UserError('already_linked', 'Your Roblox account is already linked.');
    const { username } = z.object({ username: z.string().trim().min(3).max(20) }).parse(request.body);
    return backend.linkCodes.begin(doc._id, username);
  });
  app.post('/v1/auth/code/finish', async (request) => {
    const doc = await signedIn(request);
    if (doc.roblox) return { me: backend.people.me(doc) };
    const { code } = z.object({ code: z.string().max(80) }).parse(request.body);
    const linked = await backend.auth.link(doc._id, await backend.auth.named(backend.linkCodes.finish(doc._id, code)));
    backend.linked(linked);
    return { me: backend.people.me(linked) };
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
  app.get('/v1/fight-rules', async (request) => {
    await signedIn(request);
    return { rules: backend.fightRules.current };
  });
  app.post('/v1/fight-rules/accept', async (request) => {
    const doc = await signedIn(request);
    await backend.acceptFightRules(doc._id, z.object({ version: z.number().int() }).parse(request.body).version);
    return { ok: true };
  });
  app.post('/v1/legal/accept', async (request) => {
    const doc = await signedIn(request);
    await backend.acceptLegal(doc._id, z.object({ version: z.number().int() }).parse(request.body).version);
    return { ok: true };
  });
  app.get('/v1/programs', async (request) => ({ programs: backend.programsAsked(await signedIn(request)) }));
  app.post('/v1/programs', async (request) => {
    const doc = await signedIn(request);
    await backend.programsFound(doc, z.object({ found: z.array(foundSchema).max(50) }).parse(request.body).found);
    return { ok: true };
  });
  app.post('/v1/clicks', async (request) => {
    const doc = await signedIn(request);
    await backend.clicksFound(doc, clickingSchema.parse(request.body));
    return { ok: true };
  });
  app.post('/v1/device', async (request) => {
    const doc = await signedIn(request);
    await backend.deviceSeen(doc, z.object({ code: z.string().regex(/^[0-9a-f]{64}$/) }).parse(request.body).code);
    return { ok: true };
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
  app.get<{ Params: { id: string } }>('/v1/matches/:id', async (request) => {
    await signedIn(request);
    return { match: await backend.people.match(request.params.id, (id) => backend.arenas.find((a) => a.id === id)?.imageUrl ?? null) };
  });
  app.get<{ Params: { id: string } }>('/v1/players/:id/trends', async (request) => {
    const viewer = await signedIn(request);
    return { trends: await backend.people.trends(await backend.people.must(request.params.id), viewer._id) };
  });
  app.get('/v1/missions', async (request) => backend.people.missions(await signedIn(request)));

  // Somebody who is banned can still read why and ask to come back.
  app.get('/v1/record', async (request) => backend.files.own(await signedIn(request)));
  app.post('/v1/appeals', async (request) => {
    const doc = await signedIn(request);
    await backend.files.appeal(doc, appealInputSchema.parse(request.body).text);
    return { ok: true };
  });
  const playing = async (request: FastifyRequest): Promise<PlayerDoc> => {
    const doc = await signedIn(request);
    if (!doc.roblox) throw new UserError('no_roblox', 'Link your Roblox account first.');
    if (backend.people.isBanned(doc)) throw new UserError('banned', 'You are banned.', 403);
    return doc;
  };
  app.post('/v1/reports', async (request) => {
    const doc = await playing(request);
    await backend.files.report(doc, reportInputSchema.parse(request.body), 'app');
    return { ok: true };
  });

  app.post('/v1/feedback', async (request) => {
    const doc = await playing(request);
    await backend.team.rate(doc, feedbackInputSchema.parse(request.body));
    return { ok: true };
  });

  app.get('/v1/clans', async (request) => backend.clans.page((await signedIn(request))._id));
  app.get<{ Params: { id: string } }>('/v1/clans/:id', async (request) => ({
    clan: await backend.clans.view(request.params.id, (await signedIn(request))._id),
  }));
  app.get('/v1/stars', async (request) => backend.stars.page(await signedIn(request)));
  app.post('/v1/stars/number', async (request) => {
    const doc = await playing(request);
    const { length, price } = drawNumberSchema.parse(request.body);
    return { number: await backend.stars.drawNumber(doc._id, length, price, backend.cosmetics.off(doc)) };
  });
  app.post('/v1/bundles/buy', async (request) => {
    const doc = await playing(request);
    const { id, price } = buyBundleSchema.parse(request.body);
    await backend.cosmetics.buyBundle(doc._id, id, price);
    return { ok: true };
  });
  app.post('/v1/member', async (request) => {
    const doc = await playing(request);
    const { tier, price } = buyMemberSchema.parse(request.body);
    await backend.cosmetics.join(doc._id, tier, price);
    return { ok: true };
  });
  app.post('/v1/cosmetics/buy', async (request) => {
    const doc = await playing(request);
    const { id, price } = buyCosmeticSchema.parse(request.body);
    await backend.cosmetics.buy(doc._id, id, price);
    return { ok: true };
  });
  app.post('/v1/cosmetics/wear', async (request) => {
    const doc = await playing(request);
    const { part, id } = wearSchema.parse(request.body);
    await backend.cosmetics.wear(doc._id, part, id);
    return { ok: true };
  });
  app.post('/v1/banner/remove', async (request) => {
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
  app.post('/v1/clans', async (request) => {
    const doc = await playing(request);
    return { clan: await backend.clans.create(doc._id, clanInputSchema.parse(request.body)) };
  });
  const theirId = z.object({ playerId: z.string().max(64) });
  const clanId = z.object({ clanId: z.string().max(64) });
  const warId = z.object({ warId: z.string().max(64) });
  const warTeam = warId.extend({ playerIds: z.array(z.string().max(64)).min(1).max(3) });
  const clanSteps: Record<string, (doc: PlayerDoc, body: unknown) => Promise<unknown>> = {
    invite: async (doc, body) => {
      const { playerId } = theirId.parse(body);
      const { name } = await backend.clans.invite(doc._id, playerId);
      backend.notify(playerId, { tone: 'info', title: `${backend.people.card(doc).name} invited you to the clan ${name}` });
    },
    accept: (doc, body) => backend.clans.accept(doc._id, clanId.parse(body).clanId),
    decline: (doc, body) => backend.clans.decline(doc._id, clanId.parse(body).clanId),
    kick: (doc, body) => backend.clans.kick(doc._id, theirId.parse(body).playerId),
    lead: (doc, body) => backend.clans.lead(doc._id, theirId.parse(body).playerId),
    leave: (doc) => backend.clans.leave(doc._id),
    war: (doc, body) => backend.clanWars.ask(doc._id, clanWarInputSchema.parse(body)),
    warAccept: (doc, body) => backend.clanWars.accept(doc._id, warId.parse(body).warId),
    warOff: (doc, body) => backend.clanWars.off(doc._id, warId.parse(body).warId),
    warTeam: (doc, body) => {
      const { warId: id, playerIds } = warTeam.parse(body);
      return backend.clanWars.lineup(doc._id, id, playerIds);
    },
  };
  app.post<{ Params: { step: string } }>('/v1/clan/:step', async (request, reply) => {
    const doc = await playing(request);
    const { step } = request.params;
    if (!Object.hasOwn(clanSteps, step)) return reply.callNotFound();
    await clanSteps[step]!(doc, request.body);
    return backend.clans.page(doc._id);
  });

  app.get('/v1/arenas', async (request) => {
    await signedIn(request);
    return {
      arenas: backend.arenas
        .filter((a) => a.enabled)
        .map(({ id, name, imageUrl, modes }) => ({ id, name, imageUrl, modes })),
    };
  });
  /** What a Player sees of the map: no zones of the staff, and nobody's position. */
  app.get('/v1/map', async (request) => {
    await signedIn(request);
    const arenas = backend.arenas.flatMap((a) => (a.enabled && arenaOnMap(a, backend.settings.mapSize)) || []);
    return { county: await admin.county(), spots: { arenas, hub: null, marks: [], zones: backend.safeZones.zones.filter((zone) => zone.on) } };
  });
  app.get('/v1/live', async (request): Promise<LivePage> => {
    await signedIn(request);
    return { matches: backend.live() };
  });
  app.get('/v1/week', async (request) => {
    await signedIn(request);
    return backend.bestWeek.page();
  });
  app.get('/v1/events', async (request) => {
    await signedIn(request);
    return { events: await backend.events.list(false) };
  });
  app.post<{ Params: { id: string } }>('/v1/events/:id/join', async (request) => {
    const doc = await playing(request);
    const party = backend.parties.of(doc._id);
    if (party && party.leaderId !== doc._id) throw new UserError('party_leader', 'Only the party leader can sign the team up.');
    await backend.events.join(request.params.id, party ? [doc._id, ...party.members.filter((id) => id !== doc._id)] : [doc._id]);
    return { events: await backend.events.list(false) };
  });
  app.post<{ Params: { id: string } }>('/v1/events/:id/leave', async (request) => {
    await backend.events.leave(request.params.id, (await signedIn(request))._id);
    return { events: await backend.events.list(false) };
  });
  app.post('/v1/voice', async (request) => backend.voiceAccess((await signedIn(request))._id));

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

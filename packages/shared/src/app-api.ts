/**
 * What the app asks the backend over HTTP: every request, what it is sent with and what it answers.
 * The backend reads each one with the schema here, and both sides are checked against the types.
 * The staff pages have their own list in staff-api.ts, and the live connection its messages in protocol.ts.
 */
import { z } from 'zod';
import { clanInputSchema, clanWarInputSchema, type ClansPage, type ClanView } from './clans.ts';
import { buyCosmeticSchema, wearSchema } from './cosmetics.ts';
import type { FightRules } from './fight-rules.ts';
import type { CountyMap, MapSpots } from './map.ts';
import type { MissionsPage } from './missions.ts';
import type { Mode } from './modes.ts';
import { clickingSchema, foundSchema, type Program } from './programs.ts';
import type {
  BestWeekPage, EventsPage, GameServerStatus, LeaderboardPage, LivePage, MatchDetail, MatchSummary, Me, PlayerCard, PlayerProfile, PlayerTrends,
} from './protocol.ts';
import { feedbackInputSchema } from './server-care.ts';
import { appealInputSchema, reportInputSchema, type OwnRecord } from './staff.ts';
import { buyBundleSchema, buyMemberSchema, drawNumberSchema, type StarsPage } from './stars.ts';

/** Only the type of an answer, which is checked when this is built. */
const reply = <T>() => null as unknown as T;
type Done = { ok: true };

const theirId = z.object({ playerId: z.string().max(64) });
const clanId = z.object({ clanId: z.string().max(64) });
const warId = z.object({ warId: z.string().max(64) });
const version = z.object({ version: z.number().int() });
/** What the app sends to start a sign-in in the browser. */
const beginSignIn = z.object({ challenge: z.string().length(43), port: z.number().int().min(1024).max(65535) });
const clan = reply<ClansPage>();
const events = reply<EventsPage>();

export const appApi = {
  'GET /v1/info': { reply: reply<{ status: GameServerStatus; providers: { discord: boolean; roblox: boolean; review: boolean } }>() },

  'POST /v1/auth/discord': { body: beginSignIn, reply: reply<{ attemptId: string; url: string }>() },
  'POST /v1/auth/roblox': { body: beginSignIn, reply: reply<{ attemptId: string; url: string }>() },
  'POST /v1/auth/claim': {
    body: z.object({ attemptId: z.string().max(64), code: z.string().max(64), verifier: z.string().min(43).max(128) }),
    reply: reply<{ token: string | null; me: Me }>(),
  },
  'POST /v1/auth/code/begin': {
    body: z.object({ username: z.string().trim().min(3).max(20) }),
    /** `chat` is what to type in the game instead of reading the message. null while ER:LC does not pass that on. */
    reply: reply<{ username: string; chat: string | null; delivered: boolean }>(),
  },
  'POST /v1/auth/code/finish': { body: z.object({ code: z.string().max(80) }), reply: reply<{ me: Me }>() },
  /** For the people who check the app for the Microsoft Store. See docs/STORE.md. */
  'POST /v1/auth/review': { body: z.object({ code: z.string().max(128) }), reply: reply<{ token: string; me: Me }>() },
  'POST /v1/auth/out': { reply: reply<Done>() },

  'GET /v1/me': { reply: reply<{ me: Me }>() },
  'PATCH /v1/me': { body: z.object({ bio: z.string().trim().max(160) }), reply: reply<{ me: Me }>() },
  'GET /v1/fight-rules': { reply: reply<{ rules: FightRules }>() },
  'POST /v1/fight-rules/accept': { body: version, reply: reply<Done>() },
  'POST /v1/legal/accept': { body: version, reply: reply<Done>() },
  'GET /v1/programs': { reply: reply<{ programs: Program[] | null }>() },
  'POST /v1/programs': { body: z.object({ found: z.array(foundSchema).max(50) }), reply: reply<Done>() },
  'POST /v1/clicks': { body: clickingSchema, reply: reply<Done>() },
  'POST /v1/device': { body: z.object({ code: z.string().regex(/^[0-9a-f]{64}$/) }), reply: reply<Done>() },

  'GET /v1/leaderboard/:board': { reply: reply<LeaderboardPage>() },
  'GET /v1/players': { query: z.object({ q: z.string().max(40).default('') }), reply: reply<{ players: PlayerCard[] }>() },
  'GET /v1/players/:id': { reply: reply<{ profile: PlayerProfile }>() },
  'GET /v1/players/:id/matches': { query: z.object({ before: z.coerce.number().optional() }), reply: reply<{ matches: MatchSummary[] }>() },
  'GET /v1/players/:id/trends': { reply: reply<{ trends: PlayerTrends }>() },
  'GET /v1/matches/:id': { reply: reply<{ match: MatchDetail }>() },
  'GET /v1/missions': { reply: reply<MissionsPage>() },
  'GET /v1/week': { reply: reply<BestWeekPage>() },
  'GET /v1/live': { reply: reply<LivePage>() },
  'GET /v1/map': { reply: reply<{ county: CountyMap; spots: MapSpots }>() },
  'GET /v1/arenas': { reply: reply<{ arenas: { id: string; name: string; imageUrl: string | null; modes: Mode[] }[] }>() },

  'GET /v1/record': { reply: reply<OwnRecord>() },
  'POST /v1/appeals': { body: appealInputSchema, reply: reply<Done>() },
  'POST /v1/reports': { body: reportInputSchema, reply: reply<Done>() },
  'POST /v1/feedback': { body: feedbackInputSchema, reply: reply<Done>() },

  'GET /v1/stars': { reply: reply<StarsPage>() },
  'POST /v1/stars/number': { body: drawNumberSchema, reply: reply<{ number: number }>() },
  'POST /v1/bundles/buy': { body: buyBundleSchema, reply: reply<Done>() },
  'POST /v1/member': { body: buyMemberSchema, reply: reply<Done>() },
  'POST /v1/cosmetics/buy': { body: buyCosmeticSchema, reply: reply<Done>() },
  'POST /v1/cosmetics/wear': { body: wearSchema, reply: reply<Done>() },
  'POST /v1/banner/remove': { reply: reply<Done>() },

  'GET /v1/clans': { reply: clan },
  'GET /v1/clans/:id': { reply: reply<{ clan: ClanView }>() },
  'POST /v1/clans': { body: clanInputSchema, reply: reply<{ clan: ClanView }>() },
  'POST /v1/clan/invite': { body: theirId, reply: clan },
  'POST /v1/clan/accept': { body: clanId, reply: clan },
  'POST /v1/clan/decline': { body: clanId, reply: clan },
  'POST /v1/clan/kick': { body: theirId, reply: clan },
  'POST /v1/clan/lead': { body: theirId, reply: clan },
  'POST /v1/clan/leave': { reply: clan },
  'POST /v1/clan/war': { body: clanWarInputSchema, reply: clan },
  'POST /v1/clan/warAccept': { body: warId, reply: clan },
  'POST /v1/clan/warOff': { body: warId, reply: clan },
  'POST /v1/clan/warTeam': { body: warId.extend({ playerIds: z.array(z.string().max(64)).min(1).max(3) }), reply: clan },

  'GET /v1/events': { reply: events },
  'POST /v1/events/:id/join': { reply: events },
  'POST /v1/events/:id/leave': { reply: events },
  'POST /v1/voice': { reply: reply<{ url: string; token: string; room: string }>() },
} satisfies Record<string, { body?: z.ZodType; query?: z.ZodType; reply: unknown }>;

export type AppRoute = keyof typeof appApi;
export type AppReply<K extends AppRoute> = (typeof appApi)[K]['reply'];
type Schema<K extends AppRoute, P extends 'body' | 'query'> = (typeof appApi)[K] extends Record<P, infer S extends z.ZodType> ? S : never;
export type AppBody<K extends AppRoute> = z.output<Schema<K, 'body'>>;
export type AppQuery<K extends AppRoute> = z.output<Schema<K, 'query'>>;

type ParamName<P> = P extends `${string}:${infer Name}/${infer Rest}` ? Name | ParamName<Rest> : P extends `${string}:${infer Name}` ? Name : never;
/** What a caller gives with a request: the parts of the address, what is narrowed down by, and what is sent. */
export type AppArgs<K extends AppRoute> = ([ParamName<K>] extends [never] ? object : { params: Record<ParamName<K>, string> }) &
  ([Schema<K, 'body'>] extends [never] ? object : { body: z.input<Schema<K, 'body'>> }) &
  ([Schema<K, 'query'>] extends [never] ? object : { query?: { [Q in keyof z.input<Schema<K, 'query'>>]?: string } });
export type AppPath<M extends string> = AppRoute extends infer K ? (K extends `${M} ${infer Path}` ? Path : never) : never;

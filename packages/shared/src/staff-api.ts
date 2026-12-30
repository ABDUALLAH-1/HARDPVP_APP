/**
 * What the staff pages can ask the backend: every action and view, the right it takes, what it needs and what it answers.
 * The backend carries them out, and the pages in packages/ui are typed against the same list.
 */
import { z } from 'zod';
import type { Access } from './access.ts';
import { accessRulesSchema, type AccessPage } from './access.ts';
import { type ClanCard } from './clans.ts';
import { fightRulesInputSchema, type FightRules } from './fight-rules.ts';
import { LEVELS } from './levels.ts';
import { mapMarkSchema, type CountyMap, type MapSpots } from './map.ts';
import { LADDERS } from './modes.ts';
import { STAFF_FILTERS, type AdminOverview, type AuditRow, type SettingChanges, type StaffPlayers, type TeleportCheckResult } from './protocol.ts';
import { GAME_TEAMS, INFRACTION_KINDS, evidenceSchema, safeZoneInputSchema, type DeskPage, type Punishment, type RollbackRow, type TeamPage } from './server-care.ts';
import { STAR_SETTINGS, arenaInputSchema, eventInputSchema, positionSchema, settingsSchema, type Arena, type CommunityEvent, type Position, type Settings, type StarSetting } from './settings.ts';
import { LOG_KINDS, type Appeal, type PlayerFile, type Report, type ServerLogRow, type StaffActivityRow } from './staff.ts';
import { STAR_CHANGES, type ShopPage } from './stars.ts';

/** `partial()` alone would fill in the normal value of everything left out, and one saved rule would reset all others. */
function patchOf<T extends z.ZodObject>(schema: T): z.ZodType<Partial<z.output<T>>, Partial<z.output<T>>> {
  const fields = Object.entries(schema.shape).map(([key, field]) => [key, (field instanceof z.ZodDefault ? field.unwrap() : field).optional()]);
  return z.object(Object.fromEntries(fields)) as never;
}
const STAR_MASK = Object.fromEntries(STAR_SETTINGS.map((key) => [key, true])) as Record<StarSetting, true>;
const robloxId = z.string().regex(/^\d{1,20}$/);
const reason = z.string().trim().min(2).max(120);
/** Why something is taken back. It can be left out, as before 0.3.0. */
const takenBack = z.string().trim().max(120).default('');
const evidence = evidenceSchema;
const banHours = z.number().positive().max(24 * 365).nullable();
const answer = z.string().trim().max(300).default('');
const inBracket = { id: z.string(), round: z.number().int().min(0).max(5), index: z.number().int().min(0).max(15) };

/** Everything staff can do, the right it takes and what it needs. */
export const adminActions = {
  heal: { right: 'heal', input: z.object({ robloxId }) },
  teleport: {
    right: 'teleport',
    input: z.object({
      robloxId,
      to: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('hub') }),
        z.object({ kind: z.literal('arena'), arenaId: z.string(), team: z.union([z.literal(0), z.literal(1)]) }),
        z.object({ kind: z.literal('player'), robloxId }),
      ]),
    }),
  },
  kick: { right: 'kick', input: z.object({ robloxId, reason, evidence }) },
  /** The same for up to five Players. It also takes the right for what is done to them. */
  punishMany: {
    right: 'punishMany',
    input: z.object({
      kind: z.enum(['warn', 'kick', 'ban']), playerIds: z.array(z.string().max(64)).min(1).max(5), reason, evidence,
      hours: banHours.default(24), points: z.number().int().min(1).max(5).default(1),
    }),
  },
  teamBan: { right: 'teamBan', input: z.object({ playerId: z.string(), team: z.enum(GAME_TEAMS), hours: banHours, reason, evidence }) },
  /** Bans whoever has this Roblox account, whether they ever used HARDPVP or not. */
  bolo: { right: 'bolo', input: z.object({ username: z.string().trim().min(3).max(20), hours: banHours, reason, evidence }) },
  undoPunishment: { right: 'undoPunishment', input: z.object({ id: z.string(), reason }) },
  rollback: { right: 'rollback', input: z.object({ username: z.string().trim().min(3).max(20), minutes: z.number().int().min(5).max(1440), ids: z.array(z.string().max(220)).min(1).max(100) }) },
  saveZone: { right: 'saveZone', input: z.object({ id: z.string().nullable(), zone: safeZoneInputSchema }) },
  deleteZone: { right: 'saveZone', input: z.object({ id: z.string() }) },
  /** Their own Shift and Leave. Any Staff Access is enough. */
  shift: { right: null, input: z.object({ do: z.enum(['start', 'break', 'end']) }) },
  endShift: { right: 'manageShifts', input: z.object({ playerId: z.string() }) },
  endWave: { right: 'manageShifts', input: z.object({}) },
  askLeave: { right: null, input: z.object({ from: z.number().int(), until: z.number().int(), reason }) },
  decideLeave: { right: 'decideLeave', input: z.object({ id: z.string(), accepted: z.boolean() }) },
  endLeave: { right: null, input: z.object({ id: z.string() }) },
  infract: { right: 'infract', input: z.object({ playerId: z.string(), kind: z.enum(INFRACTION_KINDS), reason, evidence }) },
  voidInfraction: { right: 'infract', input: z.object({ id: z.string() }) },
  promote: { right: 'promote', input: z.object({ playerId: z.string(), to: z.string().max(25), reason }) },
  recommend: { right: 'team', input: z.object({ playerId: z.string(), reason }) },
  deleteFeedback: { right: 'deleteFeedback', input: z.object({ id: z.string() }) },
  clearPenalty: { right: 'clearPenalty', input: z.object({ playerId: z.string() }) },
  voidMatch: { right: 'voidMatch', input: z.object({ matchId: z.string() }) },
  replayRound: { right: 'replayRound', input: z.object({ matchId: z.string() }) },
  awardRound: { right: 'awardRound', input: z.object({ matchId: z.string(), team: z.union([z.literal(0), z.literal(1)]) }) },
  decideMatch: { right: 'decideMatch', input: z.object({ matchId: z.string(), team: z.union([z.literal(0), z.literal(1)]) }) },
  ban: { right: 'ban', input: z.object({ playerId: z.string(), hours: banHours, reason, evidence }) },
  unban: { right: 'unban', input: z.object({ playerId: z.string(), reason: takenBack }) },
  announce: { right: 'announce', input: z.object({ text: z.string().trim().min(2).max(160), inGame: z.boolean() }) },
  command: { right: 'command', input: z.object({ command: z.string().trim().min(2).max(200).startsWith(':') }) },
  settings: { right: 'settings', input: patchOf(settingsSchema.omit(STAR_MASK)) },
  saveShop: { right: 'saveShop', input: patchOf(settingsSchema.pick(STAR_MASK)) },
  /** Once, from the Hard Stars of before 0.2.0 to the ones that are worth more. */
  startStars: { right: 'owner', input: z.object({}) },
  /** For the Store, or for an Arena with the right to change those. */
  uploadPicture: { right: null, input: z.object({ shape: z.enum(['panel', 'banner', 'arena']), data: z.string().max(1_000_000) }) },
  giveStars: {
    right: 'giveStars',
    input: z.object({
      playerId: z.string(),
      amount: z.number().int().min(-10_000_000).max(10_000_000).refine((n) => n !== 0),
      kind: z.enum(STAR_CHANGES),
      reason,
    }),
  },
  giveCosmetic: { right: 'giveCosmetics', input: z.object({ playerId: z.string(), id: z.string().max(40), reason }) },
  takeCosmetic: { right: 'giveCosmetics', input: z.object({ playerId: z.string(), id: z.string().max(40), reason }) },
  /** Also takes back an earlier stop, with `stop` off. */
  removeBanner: { right: 'removeBanner', input: z.object({ playerId: z.string(), stop: z.boolean(), reason }) },
  /** Where a player stands, or a place picked on the map. */
  setHub: { right: 'saveArena', input: z.union([z.object({ robloxId }), z.object({ position: positionSchema })]) },
  saveArena: { right: 'saveArena', input: z.object({ id: z.string().nullable(), arena: arenaInputSchema }) },
  /** Brings a player to a spot that may not be saved yet, to see where it really is. */
  testSpot: { right: 'saveArena', input: z.object({ robloxId, position: positionSchema }) },
  saveMark: { right: 'owner', input: z.object({ id: z.string().nullable(), mark: mapMarkSchema }) },
  deleteMark: { right: 'owner', input: z.object({ id: z.string() }) },
  deleteArena: { right: 'deleteArena', input: z.object({ id: z.string() }) },
  saveEvent: { right: 'saveEvent', input: z.object({ id: z.string().nullable(), event: eventInputSchema }) },
  deleteEvent: { right: 'deleteEvent', input: z.object({ id: z.string() }) },
  removeTeam: { right: 'removeTeam', input: z.object({ id: z.string(), teamId: z.string() }) },
  startEvent: { right: 'startEvent', input: z.object({ id: z.string() }) },
  /** Calls both Teams of one place in the bracket to their Match. */
  playEventMatch: { right: 'playEventMatch', input: z.object(inBracket) },
  decideEventMatch: { right: 'decideEventMatch', input: z.object({ ...inBracket, teamId: z.string() }) },
  warn: { right: 'warn', input: z.object({ playerId: z.string(), reason, points: z.number().int().min(1).max(5).default(1), evidence }) },
  removeWarning: { right: 'removeWarning', input: z.object({ id: z.string(), reason: takenBack }) },
  addNote: { right: 'addNote', input: z.object({ playerId: z.string(), text: z.string().trim().min(2).max(500) }) },
  /** Anybody deletes their own. Somebody else's takes the right of the same name. */
  deleteNote: { right: 'players', input: z.object({ id: z.string() }) },
  closeReport: { right: 'closeReport', input: z.object({ id: z.string(), outcome: z.enum(['acted', 'nothing']), answer }) },
  closeAppeal: { right: 'closeAppeal', input: z.object({ id: z.string(), accepted: z.boolean(), answer }) },
  deleteClan: { right: 'deleteClan', input: z.object({ id: z.string() }) },
  teleportCheck: { right: 'teleportCheck', input: z.object({ robloxIds: z.array(robloxId).min(1).max(2) }) },
  /** For when a code cannot be delivered and staff know who the player is. */
  linkRoblox: { right: 'linkRoblox', input: z.object({ robloxId, number: z.number().int().positive() }) },
  /** Links without any proof and without the player being in the server, so it is for owners alone. */
  linkByName: {
    right: 'linkByName',
    input: z.object({ username: z.string().trim().min(3).max(20), number: z.number().int().positive() }),
  },
  setRank: {
    right: 'setRank',
    input: z.object({
      playerId: z.string(),
      ladder: z.enum(LADDERS),
      level: z.enum(LEVELS),
      tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    }),
  },
  unlinkRoblox: { right: 'unlinkRoblox', input: z.object({ playerId: z.string() }) },
  adjustStats: {
    right: 'adjustStats',
    input: z.object({
      playerId: z.string(),
      stat: z.enum(['kills', 'deaths', 'streetKills', 'streetDeaths']),
      amount: z.number().int().min(-1_000_000).max(1_000_000).refine((n) => n !== 0),
      reason,
    }),
  },
  changeNumber: {
    right: 'changeNumber',
    input: z.object({ playerId: z.string(), number: z.number().int().min(1).max(999_999_999), reason }),
  },
  saveFightRules: { right: 'owner', input: fightRulesInputSchema },
  saveAccess: { right: 'owner', input: z.object({ rules: accessRulesSchema }) },
} as const satisfies Record<string, { right: Access[number] | null; input: z.ZodType }>;

export type AdminAction = keyof typeof adminActions;

const isOpen = z.object({ open: z.stringbool().or(z.boolean()).default(true) });
/** Everything staff can look at, the rights of which one is enough (`null` is any at all), and how it is narrowed down. The app sends the input in the address, so all of it can be text. */
export const adminViews = {
  overview: { rights: null, input: z.object({}) },
  arenas: { rights: ['maps', 'teleportCheck'], input: z.object({}) },
  /** How often each side of each Arena won. */
  arenaSides: { rights: ['maps'], input: z.object({}) },
  county: { rights: ['live', 'maps'], input: z.object({}) },
  spots: { rights: ['live', 'maps'], input: z.object({}) },
  settingChanges: { rights: ['settings', 'shop'], input: z.object({}) },
  events: { rights: ['events'], input: z.object({}) },
  players: {
    rights: ['players'],
    input: z.object({ q: z.string().max(40).default(''), filter: z.enum(STAFF_FILTERS).default('all'), skip: z.coerce.number().int().min(0).max(1_000_000).default(0) }),
  },
  file: { rights: ['players'], input: z.object({ playerId: z.string() }) },
  reports: { rights: ['reports'], input: isOpen },
  clans: { rights: ['clans'], input: z.object({}) },
  appeals: { rights: ['appeals'], input: isOpen },
  log: {
    rights: ['log'],
    input: z.object({ kind: z.enum(LOG_KINDS).optional(), robloxId: robloxId.optional(), before: z.coerce.number().optional() }),
  },
  shop: { rights: ['shop'], input: z.object({}) },
  audit: { rights: ['audit'], input: z.object({}) },
  activity: { rights: ['activity'], input: z.object({}) },
  team: { rights: ['team'], input: z.object({ back: z.coerce.number().int().min(0).max(52).default(0) }) },
  bolos: { rights: ['bolo'], input: z.object({}) },
  raid: { rights: ['rollback'], input: z.object({ username: z.string().trim().min(3).max(20), minutes: z.coerce.number().int().min(5).max(1440).default(15) }) },
  /** The channels and roles of Discord, to pick from in the Rules. */
  desk: { rights: ['settings'], input: z.object({}) },
  capture: { rights: ['saveArena'], input: z.object({ robloxId }) },
  fightRules: { rights: ['owner'], input: z.object({}) },
  access: { rights: ['owner'], input: z.object({}) },
} as const satisfies Record<string, { rights: readonly Access[number][] | null; input: z.ZodType }>;
export type AdminView = keyof typeof adminViews;



type Sides = Record<string, [number, number]>;
/** What each view answers. */
export interface AdminViewResults {
  overview: AdminOverview;
  arenas: { arenas: Arena[]; lastCheck: TeleportCheckResult | null };
  arenaSides: { sides: Sides };
  county: CountyMap;
  spots: MapSpots;
  settingChanges: { changes: SettingChanges };
  events: { events: CommunityEvent[] };
  players: StaffPlayers;
  file: PlayerFile;
  reports: { reports: Report[] };
  clans: { clans: ClanCard[] };
  appeals: { appeals: Appeal[] };
  log: { rows: ServerLogRow[] };
  shop: ShopPage;
  audit: { rows: AuditRow[] };
  activity: { rows: StaffActivityRow[] };
  team: TeamPage;
  bolos: { bolos: Punishment[] };
  raid: { rows: RollbackRow[] };
  desk: DeskPage;
  capture: { position: Position };
  fightRules: FightRules;
  access: AccessPage;
}
/** What the actions answer that answer more than that they were done. */
interface ActionResultsWithSomethingToSay {
  punishMany: { done: string[]; failed: { name: string; why: string }[] };
  bolo: { banned: boolean };
  uploadPicture: { url: string };
  teleportCheck: TeleportCheckResult;
  saveArena: { id: string };
  saveMark: { id: string };
  saveEvent: { id: string };
  setHub: Settings;
  settings: Settings;
  saveShop: Settings;
}
export type AdminResult<A extends AdminAction> = A extends keyof ActionResultsWithSomethingToSay ? ActionResultsWithSomethingToSay[A] : unknown;
/** What an action is asked with. What has a normal value can be left out. */
export type AdminInput<A extends AdminAction> = z.input<(typeof adminActions)[A]['input']>;

/** The same value as text, since the app sends a view's input in the address. */
type Text<T> = [NonNullable<T>] extends [string] ? NonNullable<T> : string;
type AsText<T> = { [K in keyof T]: Text<T[K]> };
export type AdminQuery<V extends AdminView> = AsText<z.input<(typeof adminViews)[V]['input']>>;

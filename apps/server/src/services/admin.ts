import { randomUUID } from 'node:crypto';
import {
  LADDERS,
  STAR_CHANGES,
  STAR_SETTINGS,
  LEVELS,
  GAME_TEAMS,
  INFRACTION_KINDS,
  LOG_KINDS,
  evidenceSchema,
  safeZoneInputSchema,
  STAFF_FILTERS,
  arenaOnMap,
  mapMarkSchema,
  toPoint,
  rules,
  accessRulesSchema,
  arenaInputSchema,
  barsAt,
  eventInputSchema,
  fightRulesInputSchema,
  positionSchema,
  settingsSchema,
  toMapPosition,
  type Access,
  type AdminOverview,
  type AdminPlayerRow,
  type AuditRow,
  type CountyMap,
  type MapSpots,
  type StaffPlayer,
  type StaffPlayers,
  type PlayerFile,
  type DeskPage,
  type RollbackRow,
  type Position,
  type Settings,
  type DeskText,
  type StarSetting,
  type TeleportCheckResult,
} from '@hardpvp/shared';
import type { Filter } from 'mongodb';
import { z } from 'zod';
import type { Backend } from '../backend.ts';
import type { PlayerDoc } from '../db/store.ts';
import { PRIORITY } from '../erlc/command-queue.ts';
import * as commands from '../erlc/commands.ts';
import type { RobloxAccount } from './auth.ts';
import { UserError } from './errors.ts';
import { starsOf } from './stars.ts';
import { runTeleportCheck } from './teleport-check.ts';

/** `partial()` alone would fill in the normal value of everything left out, and one saved rule would reset all others. */
function patchOf<T extends z.ZodObject>(schema: T): z.ZodType<Partial<z.output<T>>> {
  const fields = Object.entries(schema.shape).map(([key, field]) => [key, (field instanceof z.ZodDefault ? field.unwrap() : field).optional()]);
  return z.object(Object.fromEntries(fields)) as never;
}
const STAR_MASK = Object.fromEntries(STAR_SETTINGS.map((key) => [key, true])) as Record<StarSetting, true>;
/** These hand out Discord roles, and so Staff Access, or show staff business to a channel. The right to change the Rules is not enough. */
const OWNER_SETTINGS = ['staffRanks', 'givenRoles', 'posts'] as const satisfies (keyof Settings)[];
/** How many players one page of the list has. */
const PAGE = 40;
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
type ViewInput<V extends AdminView> = z.output<(typeof adminViews)[V]['input']>;

type Input<A extends AdminAction> = z.output<(typeof adminActions)[A]['input']>;

export class Admin {
  readonly #b: Backend;
  #lastCheck: TeleportCheckResult | null = null;
  #checking = false;

  constructor(backend: Backend) {
    this.#b = backend;
  }

  #require(doc: PlayerDoc, oneOf: readonly Access[number][] | null): void {
    const access = this.#b.access.of(doc.discord.id);
    if (oneOf ? !oneOf.some((right) => access.includes(right)) : access.length === 0) {
      throw new UserError('not_allowed', 'Your Staff Access does not allow that.', 403);
    }
  }

  async see(viewer: PlayerDoc, view: string, query: unknown): Promise<unknown> {
    const definition = Object.hasOwn(adminViews, view) ? adminViews[view as AdminView] : null;
    if (!definition) throw new UserError('not_found', 'There is no such page.', 404);
    this.#require(viewer, definition.rights);
    const read = this.#views[view as AdminView] as (input: unknown, viewer: PlayerDoc) => unknown;
    return read(definition.input.parse(query ?? {}), viewer);
  }

  async county(): Promise<CountyMap> {
    return { tiles: `${this.#b.config.PUBLIC_URL.replace(/\/$/, '')}/map/`, places: await this.#b.county.places() };
  }

  readonly #views: { [V in AdminView]: (input: ViewInput<V>, viewer: PlayerDoc) => unknown } = {
    overview: (_, viewer) => this.#overview(this.#b.people.can(viewer, 'live')),
    arenas: () => ({ arenas: this.#b.arenas, lastCheck: this.#lastCheck }),
    events: async () => ({ events: await this.#b.events.list(true) }),
    arenaSides: async () => ({ sides: await this.#b.store.arenaSides() }),
    county: () => this.county(),
    spots: async (): Promise<MapSpots> => {
      const { mapSize, hub } = this.#b.settings;
      const marks = await this.#b.store.mapMarks.find().sort({ name: 1 }).limit(500).toArray();
      return {
        arenas: this.#b.arenas.flatMap((arena) => arenaOnMap(arena, mapSize) ?? []),
        hub: hub && toPoint(hub, mapSize),
        marks: marks.map(({ _id, ...mark }) => ({ id: _id, ...mark })),
        zones: this.#b.safeZones.zones,
      };
    },
    settingChanges: async () => ({ changes: await this.#b.store.loadSettingChanges() }),
    players: (input, viewer) => this.#players(input, viewer),
    file: async ({ playerId }, viewer): Promise<PlayerFile> => {
      const doc = await this.#b.people.must(playerId);
      const [file, history, punishments] = await Promise.all([
        this.#b.files.read(doc, viewer),
        this.#b.stars.history(playerId, 30),
        doc.roblox ? this.#b.punishments.of(doc.roblox.id) : [],
      ]);
      const { balance, total } = starsOf(doc);
      return { ...file, punishments, stars: { balance, total, history }, cosmetics: this.#b.cosmetics.wardrobe(doc) };
    },
    fightRules: () => this.#b.fightRules.current,
    shop: () => this.#b.stars.shop(),
    reports: async ({ open }) => ({ reports: await this.#b.files.reports(open) }),
    clans: async (_, viewer) => ({ clans: (await this.#b.clans.page(viewer._id)).clans }),
    appeals: async ({ open }) => ({ appeals: await this.#b.files.appeals(open) }),
    log: async (filter) => ({ rows: await this.#b.files.log(filter) }),
    audit: async () => ({ rows: await this.#auditLog() }),
    activity: async () => {
      return { rows: await this.#b.files.activity(this.#gameStaff, this.#b.access.everyone) };
    },
    team: ({ back }, viewer) => this.#b.team.page(viewer, back),
    bolos: async () => ({ bolos: await this.#b.punishments.bolos() }),
    raid: async ({ username, minutes }) => ({ rows: (await this.#raid(username, minutes)).rows }),
    desk: (): DeskPage => ({ channels: this.#b.desk.channels, roles: this.#b.access.roles, connected: this.#b.access.connected }),
    access: () => this.#b.access.page(),
    capture: ({ robloxId: id }) => ({ position: this.#capture(id), label: this.#inGame(id).location?.label ?? '' }),
  };

  async run(actor: PlayerDoc, action: string, body: unknown): Promise<unknown> {
    const definition = Object.hasOwn(adminActions, action) ? adminActions[action as AdminAction] : null;
    if (!definition) throw new UserError('not_found', 'There is no such action.', 404);
    this.#require(actor, definition.right && [definition.right]);
    const input = definition.input.parse(body);
    const handler = this.#handlers[action as AdminAction] as (input: unknown, actor: PlayerDoc) => Promise<Outcome>;
    const { detail, result } = await handler(input, actor);
    await this.#b.store.audit.insertOne({
      _id: randomUUID(),
      at: new Date(this.#b.now()),
      actor: this.#name(actor),
      actorId: actor._id,
      action,
      detail,
    });
    return result ?? { ok: true };
  }

  readonly #handlers: { [A in AdminAction]: (input: Input<A>, actor: PlayerDoc) => Promise<Outcome> } = {
    heal: async ({ robloxId: id }) => {
      const player = this.#inGame(id);
      this.#send(commands.refresh([player.name]), `Refresh ${player.name}`);
      return { detail: player.name };
    },
    teleport: async ({ robloxId: id, to }) => {
      const player = this.#inGame(id);
      const target = this.#destination(to);
      this.#send(commands.teleport([player.name], target.position), `Move ${player.name} to ${target.name}`);
      return { detail: `${player.name} to ${target.name}` };
    },
    kick: async ({ robloxId: id, reason: why, evidence: links }, actor) => {
      const player = this.#inGame(id);
      this.#send(commands.kick(player.name, why), `Kick ${player.name}`);
      const by = this.#name(actor);
      await this.#b.punishments.kicked(player, { reason: why, evidence: links, by });
      this.#post('kick', { who: player.name, by, reason: why, evidence: links.join('\n') });
      return { detail: `${player.name}: ${why}` };
    },
    clearPenalty: async ({ playerId }, actor) => {
      await this.#target(playerId, actor);
      const doc = await this.#b.people.update(playerId, { $set: { penalty: { level: 0, lastAt: 0, until: 0 } } });
      this.#b.sendMe(playerId);
      return { detail: this.#name(doc) };
    },
    voidMatch: async ({ matchId }) => {
      this.#match(matchId).void();
      return { detail: matchId };
    },
    replayRound: async ({ matchId }) => {
      const match = this.#match(matchId);
      match.replayRound();
      return { detail: `${matchId}, round ${match.round}` };
    },
    awardRound: async ({ matchId, team }) => {
      const match = this.#match(matchId);
      if (match.phase !== 'live') throw new UserError('not_live', 'The round is not being played right now.');
      match.awardRound(team);
      return { detail: `${matchId}, team ${team + 1}` };
    },
    decideMatch: async ({ matchId, team }) => {
      this.#match(matchId).decide(team);
      return { detail: `${matchId}, team ${team + 1}` };
    },
    punishMany: async ({ kind, playerIds, reason: why, evidence: links, hours, points }, actor) => {
      this.#require(actor, [kind]);
      const done: string[] = [];
      const failed: { name: string; why: string }[] = [];
      for (const playerId of new Set(playerIds)) {
        const target = await this.#b.people.must(playerId);
        try {
          const handlers = this.#handlers;
          if (kind === 'warn') await handlers.warn({ playerId, reason: why, points, evidence: links }, actor);
          else if (kind === 'ban') await handlers.ban({ playerId, hours, reason: why, evidence: links }, actor);
          else {
            this.#mayChange(target, actor);
            await handlers.kick({ robloxId: target.roblox?.id ?? '', reason: why, evidence: links }, actor);
          }
          done.push(this.#name(target));
        } catch (error) {
          // One who left does not save the others.
          if (!(error instanceof UserError)) throw error;
          failed.push({ name: this.#name(target), why: error.message });
        }
      }
      return { detail: `${kind}: ${done.join(', ') || 'nobody'}: ${why}`, result: { done, failed } };
    },
    teamBan: async ({ playerId, team, hours, reason: why, evidence: links }, actor) => {
      const target = await this.#target(playerId, actor);
      if (!target.roblox) throw new UserError('no_roblox_yet', 'They have no Roblox account linked.');
      const by = this.#name(actor);
      await this.#b.punishments.teamBan({ id: target.roblox.id, name: target.roblox.username }, team, hours, { reason: why, evidence: links, by });
      this.#post('teamBan', { who: this.#name(target), by, reason: why, team, until: this.#until(hours), evidence: links.join('\n') });
      return { detail: `${this.#name(target)}, ${team}, ${hours === null ? 'for good' : `${hours} hours`}: ${why}` };
    },
    bolo: async ({ username, hours, reason: why, evidence: links }, actor) => {
      const found = await this.#b.auth.findRoblox(username);
      const by = this.#name(actor);
      const known = await this.#b.store.players.findOne({ 'roblox.id': found.id });
      if (known) {
        // They have an account, so this is an ordinary Game Ban and takes the right for one.
        this.#require(actor, ['ban']);
        await this.#handlers.ban({ playerId: known._id, hours, reason: why, evidence: links }, actor);
        return { detail: `${found.username}: ${why}`, result: { banned: true } };
      }
      if (this.#b.people.roleOfRoblox(found.id) !== 'player') throw new UserError('staff_target', 'Only owners can do that to staff.', 403);
      await this.#b.punishments.bolo({ id: found.id, name: found.username }, hours, { reason: why, evidence: links, by });
      if (this.#b.people.inServer(found.id)) this.#b.gate.ban(found.id);
      this.#post('bolo', { who: found.username, by, reason: why, until: this.#until(hours), evidence: links.join('\n') });
      return { detail: `${found.username}: ${why}`, result: { banned: false } };
    },
    undoPunishment: async ({ id, reason: why }, actor) => {
      const { name, kind, robloxId: about } = await this.#b.punishments.undo(id, this.#name(actor), why);
      if (kind === 'bolo') this.#b.gate.unban(about);
      this.#post('undone', { who: name, by: this.#name(actor), reason: why, kind });
      return { detail: `${kind}, ${name}: ${why}` };
    },
    rollback: async ({ username, minutes, ids }, actor) => {
      const { rows, found } = await this.#raid(username, minutes);
      const chosen = rows.filter((row) => ids.includes(row.id));
      if (chosen.length === 0) throw new UserError('gone', 'There is nothing left to take back.', 409);
      if (found.id === actor.roblox?.id) throw new UserError('staff_self', 'You cannot do that to yourself.', 403);
      for (const { id, undo } of chosen) {
        if (id.startsWith('ban:')) {
          const ban = await this.#b.store.bans.findOne({ _id: id.slice(4) });
          if (ban) await this.#unban(ban.playerId, actor, 'Raid Rollback');
        } else {
          // Newest first, as they are listed, so that two that cancel each other end where it began.
          this.#send(undo, `Raid Rollback: ${found.username}`);
        }
      }
      this.#post('rollback', { who: found.username, by: this.#name(actor), count: String(chosen.length) });
      return { detail: `${found.username}: ${chosen.map((row) => row.undo).join(', ')}`.slice(0, 1000), result: { count: chosen.length } };
    },
    saveZone: async ({ id, zone }) => ({ detail: zone.name, result: { id: await this.#b.safeZones.save(id, zone) } }),
    deleteZone: async ({ id }) => ({ detail: await this.#b.safeZones.remove(id) }),
    shift: async ({ do: what }, actor) => {
      if (what === 'start') await this.#b.team.start(actor);
      else if (what === 'break') await this.#b.team.pause(actor);
      else await this.#b.team.end(actor);
      return { detail: what };
    },
    endShift: async ({ playerId }) => {
      const doc = await this.#b.people.must(playerId);
      await this.#b.team.end(doc);
      return { detail: this.#name(doc) };
    },
    endWave: async (_, actor) => {
      await this.#changeSettings({ waveFrom: this.#b.now() }, actor);
      return { detail: 'A new Wave began' };
    },
    askLeave: async ({ from, until, reason: why }, actor) => {
      await this.#b.team.askLeave(actor, from, until, why);
      return { detail: why };
    },
    decideLeave: async ({ id, accepted }, actor) => ({ detail: `${await this.#b.team.decideLeave(id, actor, accepted)}: ${accepted ? 'accepted' : 'refused'}` }),
    endLeave: async ({ id }, actor) => ({ detail: await this.#b.team.endLeave(id, actor) }),
    infract: async ({ playerId, kind, reason: why, evidence: links }, actor) => ({
      detail: `${await this.#b.team.infract(playerId, actor, kind, why, links)}, ${kind}: ${why}`,
    }),
    voidInfraction: async ({ id }, actor) => ({ detail: await this.#b.team.voidInfraction(id, actor) }),
    promote: async ({ playerId, to, reason: why }, actor) => ({ detail: `${await this.#b.team.promote(playerId, actor, to, why)}: ${why}` }),
    recommend: async ({ playerId, reason: why }, actor) => ({ detail: `${await this.#b.team.recommend(playerId, actor, why)}: ${why}` }),
    deleteFeedback: async ({ id }, actor) => ({ detail: await this.#b.team.deleteFeedback(id, actor) }),
    ban: async ({ playerId, hours, reason: why, evidence: links }, actor) => {
      const target = await this.#target(playerId, actor);
      await this.#ban(target, hours, why, actor, links);
      return { detail: `${this.#name(target)}, ${hours === null ? 'for good' : `${hours} hours`}: ${why}` };
    },
    unban: async ({ playerId, reason: why }, actor) => {
      await this.#target(playerId, actor);
      return { detail: `${await this.#unban(playerId, actor, why)}${why && `: ${why}`}` };
    },
    warn: async ({ playerId, reason: why, points, evidence: links }, actor) => {
      const target = await this.#target(playerId, actor);
      const { points: total, banHours } = await this.#b.files.warn(playerId, actor, why, points, links);
      this.#post('warn', { who: this.#name(target), by: this.#name(actor), reason: why, points: String(points), evidence: links.join('\n') });
      const limit = this.#b.settings.warningLimit;
      this.#b.notify(playerId, { tone: 'bad', title: 'You got a warning', body: `${why} (${Math.min(total, limit)} of ${limit} points)` });
      const until = target.ban?.until;
      const longer = this.#b.people.isBanned(target) && (until === null || until! > this.#b.now() + (banHours ?? 0) * 3_600_000);
      if (banHours !== null && !longer) await this.#ban(target, banHours, `Too many warnings. The last one: ${why}`.slice(0, 160), actor);
      return {
        detail: `${this.#name(target)}, ${points}: ${why}${banHours === null ? '' : `. Banned for ${banHours} hours`}`,
        result: { points: total, banHours },
      };
    },
    removeWarning: async ({ id, reason: undone }, actor) => {
      const warning = await this.#b.store.warnings.findOne({ _id: id });
      if (warning) await this.#target(warning.playerId, actor);
      const { playerId, reason: why } = await this.#b.files.removeWarning(id, undone);
      const name = this.#name(await this.#b.people.must(playerId));
      this.#post('undone', { who: name, by: this.#name(actor), reason: undone, kind: 'warn' });
      return { detail: `${name}: ${why}${undone && `. ${undone}`}` };
    },
    addNote: async ({ playerId, text }, actor) => {
      const doc = await this.#b.people.must(playerId);
      await this.#b.files.note(playerId, actor, text);
      return { detail: this.#name(doc) };
    },
    deleteNote: async ({ id }, actor) => {
      const others = this.#b.people.can(actor, 'deleteNote');
      const playerId = await this.#b.files.deleteNote(id, (writtenBy) => others || writtenBy === actor._id);
      return { detail: this.#name(await this.#b.people.must(playerId)) };
    },
    closeReport: async ({ id, outcome, answer: text }, actor) => {
      const report = await this.#b.files.closeReport(id, actor, outcome, text);
      const about = report.about.map((a) => a.name).join(' and ');
      if (report.banner) await this.#b.cosmetics.tidy(report.banner.split('/').at(-1)!);
      if (report.from) {
        const title = outcome === 'acted' ? `Staff acted on your report about ${about}` : `Staff looked at your report about ${about}`;
        this.#b.notify(report.from.id, { tone: 'info', title, ...(text ? { body: text } : {}) });
      }
      return { detail: `${about}: ${outcome === 'acted' ? 'acted on' : 'nothing to do'}` };
    },
    closeAppeal: async ({ id, accepted, answer: text }, actor) => {
      const appeal = await this.#b.store.appeals.findOne({ _id: id });
      if (appeal) await this.#target(appeal.player.id, actor);
      const { player, ban } = await this.#b.files.closeAppeal(id, actor, accepted, text);
      const doc = await this.#b.people.must(player.id);
      // They may have been banned again since they wrote it.
      if (accepted && doc.ban?.at === ban.at) await this.#unban(player.id, actor);
      this.#b.notify(player.id, {
        tone: accepted ? 'good' : 'bad',
        title: accepted ? 'Your appeal was accepted' : 'Your appeal was refused',
        ...(text ? { body: text } : {}),
      });
      return { detail: `${player.name}: ${accepted ? 'accepted' : 'refused'}` };
    },
    deleteClan: async ({ id }) => ({ detail: await this.#b.clans.remove(id) }),
    announce: async ({ text, inGame }) => {
      for (const id of this.#b.sockets.players) this.#b.notify(id, { tone: 'info', title: text });
      if (inGame) {
        this.#b.commands.add({
          command: commands.message(text),
          label: 'Announcement',
          priority: PRIORITY.notice,
          retryable: false,
        });
      }
      return { detail: text };
    },
    command: async ({ command }) => {
      this.#b.commands.add({ command: command.replace(/\s+/g, ' '), label: 'Typed by staff', priority: PRIORITY.staff, retryable: false });
      return { detail: command };
    },
    settings: (patch, actor) => {
      const given = OWNER_SETTINGS.find((key) => patch[key] !== undefined && JSON.stringify(patch[key]) !== JSON.stringify(this.#b.settings[key]));
      if (given && !this.#b.access.isOwner(actor.discord.id)) throw new UserError('not_allowed', 'Only owners can change Staff Ranks, given roles and where RockHard Bot writes.', 403);
      return this.#changeSettings(patch, actor);
    },
    saveShop: async (patch, actor) => {
      const { madeItems } = patch;
      const gone = madeItems && this.#b.settings.madeItems.filter(({ id }) => !madeItems.some((made) => made.id === id));
      for (const { id, name } of gone ?? []) {
        if (await this.#b.store.players.countDocuments({ 'cosmetics.owned': id }, { limit: 1 })) {
          throw new UserError('owned', `Players have ${name}. Take it off sale instead.`, 409);
        }
      }
      return this.#changeSettings(patch, actor);
    },
    startStars: async () => {
      const players = await this.#b.startNewStars();
      return { detail: `${players} players` };
    },
    uploadPicture: async ({ shape, data }, actor) => {
      this.#require(actor, [shape === 'arena' ? 'saveArena' : 'saveShop']);
      return { detail: shape, result: { url: await this.#b.pictures.save(data) } };
    },
    giveStars: async ({ playerId, amount, kind, reason: why }, actor) => {
      await this.#target(playerId, actor);
      const doc = await this.#b.stars.staffChange(playerId, amount, kind, why, actor, !this.#b.access.isOwner(actor.discord.id));
      return { detail: `${this.#name(doc)}, ${amount > 0 ? '+' : ''}${amount} Hard Stars (${kind}): ${why}` };
    },
    giveCosmetic: async ({ playerId, id, reason: why }, actor) => {
      const target = await this.#target(playerId, actor);
      const { name } = await this.#b.cosmetics.give(playerId, id);
      this.#b.notify(playerId, { tone: 'good', title: `Staff gave you ${name}`, body: 'Find it on your profile.' });
      return { detail: `${this.#name(target)}, ${name}: ${why}` };
    },
    takeCosmetic: async ({ playerId, id, reason: why }, actor) => {
      const target = await this.#target(playerId, actor);
      const { name } = await this.#b.cosmetics.take(playerId, id);
      this.#b.notify(playerId, { tone: 'info', title: `Staff took ${name} back`, body: why });
      return { detail: `${this.#name(target)}, ${name}: ${why}` };
    },
    removeBanner: async ({ playerId, stop, reason: why }, actor) => {
      const target = await this.#target(playerId, actor);
      const had = await this.#b.cosmetics.moderate(playerId, stop);
      if (had) this.#b.notify(playerId, { tone: 'bad', title: 'Staff removed your profile banner', body: why });
      return { detail: `${this.#name(target)}, ${stop ? 'uploads stopped' : 'uploads allowed'}: ${why}` };
    },
    setHub: async (where) => {
      const hub = 'position' in where ? where.position : this.#capture(where.robloxId);
      return { detail: '', result: await this.#b.changeSettings({ hub }) };
    },
    saveArena: async ({ id, arena }) => {
      const _id = id ?? randomUUID();
      await this.#b.store.arenas.replaceOne({ _id }, arena, { upsert: true });
      await this.#b.reloadArenas();
      return { detail: arena.name, result: { id: _id } };
    },
    testSpot: async ({ robloxId: id, position }) => {
      const player = this.#inGame(id);
      if ([...this.#b.director.matches.values()].some((match) => !match.over && match.fighters.some((f) => f.robloxId === id))) {
        throw new UserError('in_match', 'That player is in a match right now.', 409);
      }
      this.#send(commands.teleport([player.name], position), `Move ${player.name} to a spot`);
      return { detail: player.name };
    },
    saveMark: async ({ id, mark }) => {
      const _id = id ?? randomUUID();
      await this.#b.store.mapMarks.replaceOne({ _id }, mark, { upsert: true });
      return { detail: mark.name, result: { id: _id } };
    },
    deleteMark: async ({ id }) => {
      const gone = await this.#b.store.mapMarks.findOneAndDelete({ _id: id });
      return { detail: gone?.name ?? id };
    },
    deleteArena: async ({ id }) => {
      const name = this.#b.arenas.find((a) => a.id === id)?.name ?? id;
      await this.#b.store.arenas.deleteOne({ _id: id });
      await this.#b.reloadArenas();
      return { detail: name };
    },
    saveEvent: async ({ id, event }, actor) => {
      const before = id ? await this.#b.store.events.findOne({ _id: id }) : null;
      if (event.prizeStars !== (before?.prizeStars ?? 0)) this.#require(actor, ['giveStars']);
      return { detail: event.title, result: { id: await this.#b.events.save(id, event) } };
    },
    deleteEvent: async ({ id }) => ({ detail: await this.#b.events.remove(id) }),
    removeTeam: async ({ id, teamId }) => ({ detail: await this.#b.events.removeTeam(id, teamId) }),
    startEvent: async ({ id }) => ({ detail: await this.#b.events.start(id) }),
    playEventMatch: async ({ id, round, index }) => ({ detail: await this.#b.events.play(id, round, index) }),
    decideEventMatch: async ({ id, round, index, teamId }) => ({ detail: await this.#b.events.decide(id, round, index, teamId) }),
    teleportCheck: async ({ robloxIds }) => {
      if (this.#checking) throw new UserError('check_running', 'A check is already running.', 409);
      const poller = this.#b.poller;
      if (!poller) throw new UserError('not_configured', 'The ER:LC server key is not set.', 503);
      this.#checking = true;
      try {
        const { result, mapSize } = await runTeleportCheck(
          {
            now: this.#b.now,
            commands: this.#b.commands,
            settings: () => this.#b.settings,
            snapshot: () => poller.latest,
            hurry: () => poller.hurry(),
          },
          robloxIds.map((id) => this.#inGame(id)),
        );
        this.#lastCheck = result;
        await this.#b.changeSettings({
          ...(mapSize ? { mapSize } : {}),
          // A little more than what was measured, since the delay is not the same every time.
          ...(result.lagMs === null ? {} : { positionLagMs: Math.min(30_000, Math.max(3_000, result.lagMs * 1.4)) }),
          ...(result.multiTarget === 'skipped' ? {} : { multiTarget: result.multiTarget === 'works' }),
        });
        return { detail: `coordinates ${result.coordinates}, group ${result.multiTarget}`, result };
      } finally {
        this.#checking = false;
      }
    },
    setRank: async ({ playerId, ladder, level, tier }, actor) => {
      await this.#target(playerId, actor);
      const bars = barsAt(level, tier);
      const at = `ladders.${ladder}`;
      const doc = await this.#b.people.update(playerId, [
        {
          $set: {
            [`${at}.bars`]: bars,
            [`${at}.streak`]: 0,
            [`${at}.peak`]: { $max: [`$${at}.peak`, bars] },
            // Whoever is given a rank has no placement matches left to play.
            [`${at}.played`]: { $max: [`$${at}.played`, rules.placementMatches] },
          },
        },
      ] as never);
      await this.#b.people.refreshBest();
      this.#b.sendMe(playerId);
      return { detail: `${this.#name(doc)} ${ladder === 'solo' ? '1v1' : 'teams'}: ${this.#b.people.rank(doc, ladder).label}` };
    },
    linkRoblox: async ({ robloxId: id, number }, actor) => {
      const player = this.#inGame(id);
      return this.#link(number, await this.#b.auth.named({ id: player.id, username: player.name }), actor);
    },
    linkByName: async ({ username, number }, actor) => this.#link(number, await this.#b.auth.findRoblox(username), actor),
    unlinkRoblox: async ({ playerId }, actor) => {
      if (this.#b.director.busyWith(playerId)) throw new UserError('in_match', 'They are in a match.');
      const doc = await this.#target(playerId, actor);
      this.#b.director.queue.leave(playerId);
      await this.#b.people.update(playerId, { $set: { roblox: null } });
      this.#b.sendMe(playerId);
      return { detail: this.#name(doc) };
    },
    adjustStats: async ({ playerId, stat, amount, reason: why }, actor) => {
      const { stats } = await this.#target(playerId, actor);
      const doc = await this.#b.people.update(playerId, [
        { $set: { [`stats.${stat}`]: { $max: [0, { $add: [`$stats.${stat}`, amount] }] } } },
      ] as never);
      return { detail: `${this.#name(doc)}, ${stat} ${stats[stat]} to ${doc.stats[stat]}: ${why}` };
    },
    changeNumber: async ({ playerId, number, reason: why }, actor) => {
      const target = await this.#target(playerId, actor);
      const holder = await this.#b.store.byNumber(number);
      if (holder && (holder._id !== playerId || holder.number === number)) {
        throw new UserError('number_taken', `ID ${number} belongs to somebody already.`, 409);
      }
      const doc = await this.#b.people.update(playerId, { $set: { number }, $addToSet: { oldNumbers: target.number } });
      this.#b.sendMe(playerId);
      return { detail: `${this.#name(doc)}, ${target.number} to ${number}: ${why}` };
    },
    saveFightRules: async (input) => {
      await this.#b.saveFightRules(input);
      return { detail: input.important ? 'Everybody accepts them again' : 'Small change' };
    },
    saveAccess: async ({ rules }) => ({ detail: (await this.#b.access.save(rules)).join(', ') }),
  };

  /** The live part is only for those with that right. The other staff pages need who is in the server and the Rules. */
  #overview(live: boolean): AdminOverview {
    const b = this.#b;
    const rate = b.poller?.latest ? b.pollRate() : null;
    const players: AdminPlayerRow[] = (b.poller?.latest?.players ?? []).map((p) => {
      const doc = b.people.cachedByRoblox(p.id);
      return {
        robloxId: p.id,
        robloxName: p.name,
        playerId: doc?._id ?? null,
        number: doc?.number ?? null,
        avatarUrl: doc ? b.people.card(doc).avatarUrl : '',
        role: b.people.roleOfRoblox(p.id),
        team: p.team,
        hasApp: !!doc && b.sockets.hasOverlay(doc._id),
        inMatch: doc ? (b.director.busyWith(doc._id)?.id ?? null) : null,
        location: p.location,
        kickAt: b.gate.kickAt(p.id),
      };
    });
    return {
      status: b.status(),
      api: {
        healthy: b.poller?.healthy ?? false,
        lastPollAt: b.poller?.latest?.receivedAt ?? 0,
        ageMs: b.poller?.latest ? Math.max(0, b.now() - b.poller.latest.receivedAt) : null,
        pollMs: Math.round(b.poller?.intervalMs ?? 0),
        remaining: rate?.remaining ?? null,
        limit: rate?.limit ?? null,
        lastError: b.poller?.lastError?.message ?? null,
      },
      commands: {
        waiting: b.commands.length,
        perMinute: b.commands.sentInLast(60_000),
        recent: b.commands.recent.slice(0, live ? 40 : 0).map((job) => ({
          id: job.id,
          command: job.command,
          label: job.label,
          state: job.state,
          at: job.updatedAt,
          detail: job.detail,
        })),
      },
      players,
      matches: live ? [...b.director.matches.values()].filter((m) => !m.over).map((m) => m.view(0)) : [],
      queues: b.director.queue.counts(),
      alerts: live ? b.alerts : [],
      calls: live ? b.serverLog.calls : [],
      open: { ...b.files.waiting },
      settings: b.settings,
    };
  }

  /** Everybody with an account, whoever was here last first. A search looks at all of them. */
  async #players({ q, filter, skip }: ViewInput<'players'>, viewer: PlayerDoc): Promise<StaffPlayers> {
    const b = this.#b;
    const inServer = new Set((b.poller?.latest?.players ?? []).map((p) => p.id));
    const row = (doc: PlayerDoc): StaffPlayer => ({
      ...b.people.card(doc),
      presence: b.presence(doc._id),
      inServer: inServer.has(doc.roblox!.id),
      lastSeenAt: doc.lastSeenAt,
      role: b.people.role(doc),
      banned: b.people.isBanned(doc),
    });
    if (q.trim()) return { players: (await b.people.find(q, viewer)).map(row), more: false };

    const online = b.sockets.players;
    const only: Record<typeof filter, Filter<PlayerDoc>> = {
      all: {},
      match: { _id: { $in: online.filter((id) => b.director.busyWith(id)) } },
      server: { 'roblox.id': { $in: [...inServer] } },
      app: { _id: { $in: online } },
      noApp: { 'roblox.id': { $in: [...inServer] }, _id: { $nin: online.filter((id) => b.sockets.hasOverlay(id)) } },
      staff: { $or: [{ 'discord.id': { $in: b.access.everyone } }, { 'roblox.id': { $in: this.#gameStaff } }] },
      banned: { ban: { $ne: null }, $or: [{ 'ban.until': null }, { 'ban.until': { $gt: b.now() } }] },
    };
    const docs = await b.store.players
      .find({ $and: [{ roblox: { $ne: null } }, only[filter]] } as Filter<PlayerDoc>)
      .sort({ lastSeenAt: -1, _id: 1 })
      .skip(skip)
      .limit(PAGE + 1)
      .toArray();
    return { players: docs.slice(0, PAGE).map(row), more: docs.length > PAGE };
  }
  /** The Roblox accounts of everyone with a staff role in the Game Server. */
  get #gameStaff(): string[] {
    const { staff } = this.#b.people;
    return staff ? [staff.owner, ...staff.coOwners, ...staff.admins, ...staff.mods, ...staff.helpers] : [];
  }

  async #changeSettings(patch: Partial<Settings>, actor: PlayerDoc): Promise<Outcome> {
    const before: Record<string, unknown> = this.#b.settings;
    const result = await this.#b.changeSettings(patch);
    const changed = Object.entries(patch).filter(([key, value]) => JSON.stringify(before[key]) !== JSON.stringify(value));
    await this.#b.store.saveSettingChanges(changed.map(([key]) => key), { by: this.#name(actor), at: this.#b.now() });
    return { detail: changed.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join(', '), result };
  }

  async #auditLog(): Promise<AuditRow[]> {
    const rows = await this.#b.store.audit.find().sort({ at: -1 }).limit(100).toArray();
    return rows.map(({ _id, at, ...rest }) => ({ id: _id, at: at.getTime(), ...rest }));
  }

  /** Punishing or changing staff is for owners, so nobody else does it to themselves either. */
  async #target(playerId: string, actor: PlayerDoc): Promise<PlayerDoc> {
    const target = await this.#b.people.must(playerId);
    this.#mayChange(target, actor);
    return target;
  }
  #mayChange(target: PlayerDoc, actor: PlayerDoc): void {
    if (this.#b.people.isStaff(target) && !this.#b.access.isOwner(actor.discord.id)) {
      throw new UserError('staff_target', 'Only owners can do that to staff.', 403);
    }
  }
  #ban(target: PlayerDoc, hours: number | null, why: string, actor: PlayerDoc, links: string[] = []): Promise<void> {
    return this.#b.ban(target, { hours, reason: why, by: this.#name(actor), byId: actor._id, evidence: links });
  }
  #post(text: DeskText, data: Record<string, string>): void {
    this.#b.desk.post('punishment', text, data);
  }
  #until(hours: number | null): string {
    return hours === null ? '' : String(this.#b.now() + hours * 3_600_000);
  }
  async #raid(username: string, minutes: number): Promise<{ found: RobloxAccount; rows: RollbackRow[] }> {
    const doc = await this.#b.store.players.findOne({ 'roblox.username': { $regex: `^${username.replace(/\W/g, '')}$`, $options: 'i' } });
    const found = doc?.roblox ?? (await this.#b.auth.findRoblox(username));
    return { found, rows: await this.#b.punishments.raid(doc, found.id, minutes) };
  }
  async #unban(playerId: string, actor: PlayerDoc, why = ''): Promise<string> {
    const doc = await this.#b.people.update(playerId, { $set: { ban: null } });
    await this.#b.files.unbanned(playerId, this.#name(actor), why);
    if (doc.roblox) this.#b.gate.unban(doc.roblox.id);
    this.#b.sendMe(playerId);
    this.#post('unban', { who: this.#name(doc), by: this.#name(actor), reason: why });
    return this.#name(doc);
  }
  async #link(number: number, roblox: RobloxAccount, actor: PlayerDoc): Promise<Outcome> {
    const doc = await this.#b.store.byNumber(number);
    if (!doc) throw new UserError('no_player', `There is no HARDPVP player with ID ${number}.`, 404);
    this.#mayChange(doc, actor);
    if (doc.roblox) throw new UserError('already_linked', `ID ${number} is already linked to ${doc.roblox.username}.`, 409);
    this.#b.linked(await this.#b.auth.link(doc._id, roblox, false));
    return { detail: `${roblox.username} to ID ${number}` };
  }
  #name(doc: PlayerDoc): string {
    return this.#b.people.card(doc).name;
  }
  #inGame(id: string) {
    const player = this.#b.poller?.latest?.players.find((p) => p.id === id);
    if (!player) throw new UserError('not_in_server', 'That player is not in the server any more.', 404);
    return player;
  }
  #match(id: string) {
    const match = this.#b.director.matches.get(id);
    if (!match || match.over) throw new UserError('match_over', 'That match is already over.', 404);
    return match;
  }
  #capture(id: string): Position {
    const player = this.#inGame(id);
    if (!player.location) throw new UserError('no_location', 'ER:LC has not reported a position for that player yet.');
    const position = toMapPosition(player.location, this.#b.settings.mapSize);
    if (!position) throw new UserError('off_map', 'ER:LC reports that player outside the map. Check the width of the map in the server settings.');
    return position;
  }
  #destination(to: Input<'teleport'>['to']): { name: string; position: Position } {
    if (to.kind === 'player') return { name: this.#inGame(to.robloxId).name, position: this.#capture(to.robloxId) };
    if (to.kind === 'hub') {
      if (!this.#b.settings.hub) throw new UserError('no_hub', 'The hub has no position yet. Set it in the settings.');
      return { name: 'the hub', position: this.#b.settings.hub };
    }
    const arena = this.#b.arenas.find((a) => a.id === to.arenaId);
    const position = arena?.spawns[to.team][0];
    if (!arena || !position) throw new UserError('no_arena', 'That map has no start position yet.');
    return { name: arena.name, position };
  }
  #send(command: string, label: string): void {
    this.#b.commands.add({ command, label, priority: PRIORITY.staff });
  }
}

interface Outcome {
  detail: string;
  result?: unknown;
}

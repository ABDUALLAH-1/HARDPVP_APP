import { randomInt } from 'node:crypto';
import {
  LADDERS,
  LEVELS,
  NEW_ID_DIGITS,
  PROGRAMS_VERSION,
  barsAt,
  defaultSettings,
  rules,
  settingsSchema,
  withLater,
  type AccessRules,
  type Arena,
  type Appeal,
  type AuditRow,
  type BanRecord,
  type BarsReason,
  type Skill,
  type ClanWarState,
  type ClanWarView,
  type CommunityEvent,
  type EventInput,
  type FightRules,
  type Ladder,
  type Member,
  type LogKind,
  type MapMarkInput,
  type MatchResultView,
  type Mode,
  type PlayerStats,
  type Program,
  type Infraction,
  type Leave,
  type Punishment,
  type Report,
  type SafeZoneInput,
  type StaffFeedback,
  type StaffPromotion,
  type RoundView,
  type SettingChanges,
  type Settings,
  type StaffName,
  type StaffNote,
  type StarEntry,
  type Stars,
  type TeamIndex,
  type Tier,
  type Warning,
  type WeekCounts,
  type DiscordRoles, type WeekPlayer, type Wardrobe } from '@hardpvp/shared';
import type { SavedMatch } from '../engine/match.ts';
import { replaySkills } from '../services/skills.ts';
import { MongoClient, type Collection, type Db, type Filter } from 'mongodb';

export interface LadderDoc {
  /** Counted from the bottom of the ladder. The rank follows from it. */
  bars: number;
  /** The most bars ever held. */
  peak: number;
  /** Ranked wins in a row. */
  streak: number;
  played: number;
  wins: number;
  losses: number;
  /** Missing until the first Ranked Match on this Ladder. */
  skill?: Skill;
}
export interface RobloxIdentity {
  id: string;
  username: string;
  displayName: string;
  /** The whole avatar. Roblox links stop working after a while, so it is fetched again now and then. */
  bodyUrl: string;
}
export interface PlayerDoc {
  _id: string;
  number: number;
  /** IDs they had before. Nobody else ever gets one of these, and searching for one still finds them. */
  oldNumbers?: number[];
  createdAt: number;
  lastSeenAt: number;
  /** `username` is the unique handle, `name` is what the player shows to others. */
  discord: { id: string; username: string; name: string; avatarUrl: string; checkedAt: number };
  roblox: (RobloxIdentity & { linkedAt: number; avatarAt: number }) | null;
  bio: string;
  ban: { until: number | null; reason: string; by: string; at: number } | null;
  penalty: { level: number; lastAt: number; until: number };
  ladders: Record<Ladder, LadderDoc>;
  stats: PlayerStats;
  /** Mission progress. Missing until the first Match after missions came. */
  weekly?: {
    week: number;
    counts: WeekCounts;
    finished: boolean;
    /** The places in the list whose Mission gave its Hard Stars, so changing the Missions never pays one twice. */
    paid?: number[];
  };
  weeksDone?: number;
  /** Events won. */
  titles?: number;
  /** The weeks they were the Player of the Week. */
  bestWeeks?: number[];
  /** Missing until the first Hard Stars. Read it with `starsOf`. */
  stars?: Partial<Stars>;
  /** Their Hard Stars from before 0.2.0 were converted. */
  starsDivided?: true;
  /** Players whose Challenges, invites and friend requests they do not see, and whose voice they do not hear. */
  blocked?: string[];
  /** The Membership they bought last, which may have run out. */
  member?: Member;
  /** Missing until the first Cosmetic or picture. */
  cosmetics?: {
    owned?: string[];
    wearing?: Wardrobe['wearing'];
    /** `file` is its name in the folder of banners. */
    picture?: { file: string; moving: boolean; bytes: number; at: number };
    stopped?: boolean;
  };
  /** The version of the Fight Rules they accepted last. */
  rulesAccepted?: number;
  /** The version of the terms and the privacy policy they accepted last. */
  legalAccepted?: number;
}
/** One line in the book of Hard Stars. */
export interface StarDoc extends Omit<StarEntry, 'id'> {
  _id: string;
  playerId: string;
  /** Their name at the time. */
  name: string;
  /** The staff member behind it. */
  by: StaffName | null;
  /** When the line is deleted. Missing for everything bought, given or spent. */
  until?: Date;
}
export interface SessionDoc {
  /** SHA-256 of the token, so a leaked database does not hand out logins. */
  _id: string;
  playerId: string;
  createdAt: Date;
  expiresAt: Date;
}
export interface MatchPlayerDoc {
  id: string;
  name: string;
  avatarUrl: string;
  team: TeamIndex;
  kills: number;
  deaths: number;
  forfeited: boolean;
  /** Bars won or lost. null when the Match was not ranked. */
  bars: number | null;
  /** Bars held afterwards. Missing in Matches from before 0.1.10. */
  after?: number;
  /** Why the Bars moved by something else than one. */
  why?: BarsReason;
}
/** `_id` is `playerId:code`. */
export interface DeviceDoc {
  _id: string;
  playerId: string;
  code: string;
  at: number;
  /** When the line is deleted. */
  until: Date;
}
export interface LiveMatchDoc {
  _id: string;
  version: number;
  savedAt: number;
  match: SavedMatch;
}
export interface MatchDoc {
  _id: string;
  mode: Mode;
  ranked: boolean;
  /** Missing in Matches from before 0.1.10, when there were none. */
  friendly?: boolean;
  arenaId: string | null;
  arenaName: string;
  startedAt: number;
  endedAt: number;
  winner: TeamIndex | null;
  reason: MatchResultView['reason'];
  score: [number, number];
  /** At most six players and a handful of rounds, so both stay inside the match. */
  players: MatchPlayerDoc[];
  rounds: RoundView[];
}
/** The last week whose Player of the Week was worked out. `row` is null when nobody played enough. */
export interface BestWeekState {
  week: number;
  row: (Omit<WeekPlayer, 'player'> & { id: string }) | null;
}
export interface FriendDoc {
  /** Both ids in order, so a pair can only exist once. */
  _id: string;
  players: [string, string];
  state: 'pending' | 'friends';
  from: string;
  at: number;
}
export interface KillDoc {
  _id: string;
  at: Date;
  killer: string;
  victim: string;
  matchId: string | null;
}
export interface WarningDoc extends Omit<Warning, 'id' | 'state'> {
  _id: string;
  playerId: string;
  removed: boolean;
  /** It was one of the Warnings a Game Ban was given for. */
  paid: boolean;
}
export type NoteDoc = Omit<StaffNote, 'id'> & { _id: string; playerId: string };
/** `byId` is missing when HARDPVP gave it by itself, and before 0.3.0. */
export type BanDoc = Omit<BanRecord, 'id'> & { _id: string; playerId: string; byId?: string };
export type ReportDoc = Omit<Report, 'id'> & { _id: string };
export type AppealDoc = Omit<Appeal, 'id'> & { _id: string };
/** One line of ER:LC's own logs. The id is made from its content, so reading a line twice stores it once. */
export interface ServerLogDoc {
  _id: string;
  at: Date;
  kind: LogKind;
  robloxId: string;
  name: string;
  text: string;
}
export interface SafeZoneDoc extends SafeZoneInput {
  _id: string;
}
export type PunishmentDoc = Omit<Punishment, 'id'> & { _id: string };
export interface ShiftDoc {
  _id: string;
  playerId: string;
  startedAt: number;
  endedAt: number | null;
  /** The last one has no end while they are on it. */
  breaks: { from: number; until: number | null }[];
}
export type LeaveDoc = Omit<Leave, 'id'> & { _id: string };
export type InfractionDoc = Omit<Infraction, 'id' | 'counts'> & { _id: string };
export type StaffPromotionDoc = Omit<StaffPromotion, 'id'> & { _id: string };
export type StaffFeedbackDoc = Omit<StaffFeedback, 'id' | 'from'> & { _id: string; from: StaffName };
/** Somebody who is or was on the Staff Team, by the ID of the Player. */
export interface StaffMemberDoc {
  _id: string;
  name: string;
  since: number;
  leftAt: number | null;
}
export interface ClanDoc {
  _id: string;
  name: string;
  /** Lower case, so two Clans cannot differ by capitals alone. */
  key: string;
  tag: string;
  leaderId: string;
  members: string[];
  invited: string[];
  createdAt: number;
  points: number;
  wins: number;
}
/** The Clan that asked comes first, in every pair here. */
export interface ClanWarDoc {
  _id: string;
  state: ClanWarState;
  mode: Mode;
  matches: number;
  startsAt: number;
  /** As they were called when it was asked for. */
  clans: [ClanWarView['sides'][0]['clan'], ClanWarView['sides'][0]['clan']];
  /** Who each leader chose for the next Match. */
  lineups: [string[], string[]];
  score: [number, number];
  winner: TeamIndex | null;
  /** The Match being played, or `waiting` until there is an Arena for it. */
  playing: string | null;
  /** Everybody was told that it starts. */
  announced: boolean;
  points: number;
  endedAt: number | null;
}
/** Sign-ups and results are kept apart from what staff type about an Event, so saving one never loses the other. */
export type EventPlayDoc = Pick<CommunityEvent, 'teams' | 'bracket' | 'playing'> & {
  _id: string;
  /** The Hard Stars that were given to the winners. */
  paid?: { teamId: string; amount: number } | null;
};

const DAY = 86_400;
/** What was in force before 0.2.0 where an owner had not changed it. */
const OLD_STARS = {
  starsWin: 10, starsLoss: 3, starsDayMax: 50, starsDaily: 10, starsDailyStep: 5, starsMission: 60, starsAllMissions: 100, starsLevel: 100,
  starsFirstMatch: 100, starStep2: 100, starStep3: 1000, starStep4: 5000, starStep5: 15_000, starStep6: 40_000, clanPrice: 2000, starsStaffLimit: 20_000,
};
/** Everything that is an amount of Hard Stars, or a price, goes back to normal with them. */
export const STAR_RESET = [
  ...(Object.keys(OLD_STARS) as (keyof typeof OLD_STARS)[]),
  'idPrice1', 'idPrice2', 'idPrice3', 'cosmetics', 'salePercent', 'saleUntil', 'shopOpen',
] as const satisfies (keyof Settings)[];
/** Every ID of this length that is not taken. */
const freeIds = (length: number, taken: ReadonlySet<number>): number[] => {
  const from = 10 ** (length - 1);
  return Array.from({ length: from * 9 }, (_, i) => from + i).filter((number) => !taken.has(number));
};

export const pairId = (a: string, b: string): string => [a, b].sort().join('|');

const newLadder = (): LadderDoc => ({ bars: 0, peak: 0, streak: 0, played: 0, wins: 0, losses: 0 });

export const newPlayer = (
  id: string,
  number: number,
  discord: PlayerDoc['discord'],
  now: number,
): PlayerDoc => {
  return {
    _id: id,
    number,
    createdAt: now,
    lastSeenAt: now,
    discord,
    roblox: null,
    bio: '',
    ban: null,
    penalty: { level: 0, lastAt: 0, until: 0 },
    ladders: { solo: newLadder(), team: newLadder() },
    stats: {
      kills: 0,
      deaths: 0,
      wins: 0,
      losses: 0,
      roundsWon: 0,
      roundsLost: 0,
      streak: 0,
      bestStreak: 0,
      streetKills: 0,
      streetDeaths: 0,
    },
  };
};

export type PlayerReads = Pick<Collection<PlayerDoc>, 'find' | 'findOne' | 'countDocuments' | 'aggregate' | 'distinct'>;

export class Store {
  readonly #client: MongoClient;
  readonly db: Db;
  /** For reading. A Player is only written through `People`, which keeps its copy right and says what changed. */
  readonly players: PlayerReads;
  /** For `People`, and for the changes this file makes before anybody is loaded. */
  readonly playerWrites: Collection<PlayerDoc>;
  readonly sessions: Collection<SessionDoc>;
  readonly matches: Collection<MatchDoc>;
  readonly friends: Collection<FriendDoc>;
  readonly kills: Collection<KillDoc>;
  readonly arenas: Collection<Omit<Arena, 'id'> & { _id: string }>;
  readonly mapMarks: Collection<MapMarkInput & { _id: string }>;
  readonly events: Collection<EventInput & { _id: string }>;
  readonly eventPlay: Collection<EventPlayDoc>;
  readonly liveMatches: Collection<LiveMatchDoc>;
  readonly devices: Collection<DeviceDoc>;
  readonly clans: Collection<ClanDoc>;
  readonly clanWars: Collection<ClanWarDoc>;
  readonly stars: Collection<StarDoc>;
  readonly warnings: Collection<WarningDoc>;
  readonly notes: Collection<NoteDoc>;
  readonly bans: Collection<BanDoc>;
  readonly reports: Collection<ReportDoc>;
  readonly appeals: Collection<AppealDoc>;
  readonly serverLog: Collection<ServerLogDoc>;
  readonly safeZones: Collection<SafeZoneDoc>;
  readonly punishments: Collection<PunishmentDoc>;
  readonly shifts: Collection<ShiftDoc>;
  readonly leaves: Collection<LeaveDoc>;
  readonly infractions: Collection<InfractionDoc>;
  readonly staffPromotions: Collection<StaffPromotionDoc>;
  readonly staffFeedback: Collection<StaffFeedbackDoc>;
  readonly staffMembers: Collection<StaffMemberDoc>;
  readonly audit: Collection<Omit<AuditRow, 'id' | 'at'> & { _id: string; at: Date }>;
  /** Single documents: settings, the last known staff list and which one-time changes are done. */
  readonly state: Collection<{ _id: string; [key: string]: unknown }>;

  /** Balances and prices are still the ones from before 0.2.0. The Store stays closed until an owner starts the new ones. */
  oldStars = false;

  constructor(uri: string, name: string) {
    // One small process on a small host talking to a shared free cluster.
    this.#client = new MongoClient(uri, {
      appName: 'hardpvp-backend',
      maxPoolSize: 10,
      minPoolSize: 1,
      serverSelectionTimeoutMS: 10_000,
    });
    this.db = this.#client.db(name);
    this.playerWrites = this.db.collection('players');
    this.players = this.playerWrites;
    this.sessions = this.db.collection('sessions');
    this.matches = this.db.collection('matches');
    this.friends = this.db.collection('friends');
    this.kills = this.db.collection('kills');
    this.arenas = this.db.collection('arenas');
    this.mapMarks = this.db.collection('mapMarks');
    this.events = this.db.collection('events');
    this.eventPlay = this.db.collection('eventPlay');
    this.liveMatches = this.db.collection('liveMatches');
    this.devices = this.db.collection('devices');
    this.clans = this.db.collection('clans');
    this.clanWars = this.db.collection('clanWars');
    this.stars = this.db.collection('stars');
    this.warnings = this.db.collection('warnings');
    this.notes = this.db.collection('notes');
    this.bans = this.db.collection('bans');
    this.reports = this.db.collection('reports');
    this.appeals = this.db.collection('appeals');
    this.serverLog = this.db.collection('serverLog');
    this.safeZones = this.db.collection('safeZones');
    this.punishments = this.db.collection('punishments');
    this.shifts = this.db.collection('shifts');
    this.leaves = this.db.collection('leaves');
    this.infractions = this.db.collection('infractions');
    this.staffPromotions = this.db.collection('staffPromotions');
    this.staffFeedback = this.db.collection('staffFeedback');
    this.staffMembers = this.db.collection('staffMembers');
    this.audit = this.db.collection('audit');
    this.state = this.db.collection('state');
  }

  async open(): Promise<void> {
    await this.#client.connect();
    await this.#replaceRatings();
    await this.#splitDiscordNames();
    await this.#addSkills();
    await this.#findOldStars();
    await this.#randomIds();
    await Promise.all([
      this.playerWrites.createIndexes([
        { key: { number: 1 }, unique: true },
        { key: { oldNumbers: 1 }, sparse: true },
        { key: { 'discord.id': 1 }, unique: true },
        {
          key: { 'roblox.id': 1 },
          unique: true,
          partialFilterExpression: { 'roblox.id': { $type: 'string' } },
        },
        { key: { lastSeenAt: -1 } },
        { key: { 'ladders.solo.bars': -1 } },
        { key: { 'ladders.team.bars': -1 } },
      ]),
      this.sessions.createIndexes([{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }, { key: { playerId: 1 } }]),
      this.matches.createIndexes([{ key: { 'players.id': 1, endedAt: -1 } }, { key: { endedAt: -1 } }]),
      this.devices.createIndexes([{ key: { until: 1 }, expireAfterSeconds: 0 }, { key: { code: 1 } }, { key: { playerId: 1, at: -1 } }]),
      this.friends.createIndexes([{ key: { players: 1 } }]),
      this.kills.createIndexes([{ key: { at: 1 }, expireAfterSeconds: 30 * DAY }]),
      this.audit.createIndexes([{ key: { at: -1 }, expireAfterSeconds: 90 * DAY }]),
      this.warnings.createIndexes([{ key: { playerId: 1, at: -1 } }]),
      this.notes.createIndexes([{ key: { playerId: 1, at: -1 } }]),
      this.bans.createIndexes([{ key: { playerId: 1, at: -1 } }]),
      this.reports.createIndexes([{ key: { at: -1 } }, { key: { 'about.id': 1, at: -1 } }]),
      this.appeals.createIndexes([{ key: { at: -1 } }, { key: { 'player.id': 1, at: -1 } }]),
      this.serverLog.createIndexes([{ key: { at: 1 }, expireAfterSeconds: 30 * DAY }, { key: { robloxId: 1, at: -1 } }]),
      this.punishments.createIndexes([{ key: { robloxId: 1, at: -1 } }, { key: { kind: 1, undone: 1 } }]),
      this.shifts.createIndexes([{ key: { startedAt: -1 } }, { key: { playerId: 1, startedAt: -1 } }]),
      this.leaves.createIndexes([{ key: { 'player.id': 1, from: -1 } }]),
      this.infractions.createIndexes([{ key: { 'player.id': 1, at: -1 } }]),
      this.staffPromotions.createIndexes([{ key: { 'player.id': 1, at: -1 } }]),
      this.staffFeedback.createIndexes([{ key: { 'about.id': 1, at: -1 } }, { key: { 'from.id': 1, at: -1 } }]),
      this.stars.createIndexes([
        { key: { playerId: 1, at: -1 } },
        { key: { at: -1 } },
        { key: { 'by.id': 1, at: -1 }, sparse: true },
        { key: { until: 1 }, expireAfterSeconds: 0 },
      ]),
      this.clanWars.createIndexes([{ key: { endedAt: -1 } }]),
      this.clans.createIndexes([
        // A Player is in one Clan at most, and the database is what makes sure of it.
        { key: { members: 1 }, unique: true },
        { key: { key: 1 }, unique: true },
        { key: { tag: 1 }, unique: true },
        { key: { points: -1 } },
      ]),
    ]);
  }

  /**
   * Versions before 0.1.3 kept rating points. Fifty points were one tier and Bronze began at 750,
   * so everyone keeps the rank they had.
   */
  async #replaceRatings(): Promise<void> {
    const tierOf = (points: number) => {
      const tiers = Math.min(17, Math.max(0, Math.floor((points - 750) / 50)));
      return barsAt(LEVELS[Math.floor(tiers / 3)]!, ((tiers % 3) + 1) as Tier);
    };
    for await (const doc of this.players.find({ 'ladders.solo.bars': { $exists: false } })) {
      const ladders = { solo: newLadder(), team: newLadder() };
      for (const ladder of LADDERS) {
        const { rating, peak, played, wins, losses } = doc.ladders[ladder] as LadderDoc & { rating: number };
        if (played > 0) ladders[ladder] = { bars: tierOf(rating), peak: tierOf(peak), streak: 0, played, wins, losses };
      }
      await this.playerWrites.updateOne({ _id: doc._id }, { $set: { ladders } });
    }
  }

  /** Versions before 0.1.13 had no Skill. It comes from the Matches already played, and nobody's Rank moves. */
  async #addSkills(): Promise<void> {
    if (await this.state.countDocuments({ _id: 'skills' })) return;
    const ranked = this.matches.find({ ranked: true, friendly: { $ne: true }, winner: { $ne: null } });
    const skills = await replaySkills(ranked.sort({ endedAt: 1 }).allowDiskUse());
    const writes = [...skills].map(([id, own]) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: Object.fromEntries(Object.entries(own).map(([ladder, skill]) => [`ladders.${ladder}.skill`, skill])) },
      },
    }));
    if (writes.length > 0) await this.playerWrites.bulkWrite(writes, { ordered: false });
    await this.state.insertOne({ _id: 'skills', at: Date.now() });
  }

  async #findOldStars(): Promise<void> {
    if (await this.state.countDocuments({ _id: 'newStars' })) return;
    // Nobody has anything to convert in an empty database.
    if (await this.players.countDocuments({}, { limit: 1 })) this.oldStars = true;
    else await this.state.insertOne({ _id: 'newStars', at: Date.now() });
  }
  /**
   * Versions before random IDs counted up (docs/adr/0022). Everybody gets a random ID, once. Short ones that were bought
   * or given stay, and only those leave an old number behind. Short ones that came with the account are free again, or
   * there would be none to sell. `idsBefore` keeps what everybody had, and tells after a crash who is done.
   */
  async #randomIds(): Promise<void> {
    if (await this.state.countDocuments({ _id: 'randomIds' })) return;
    const before = this.db.collection<{ _id: string; number: number; at: number }>('idsBefore');
    const done = new Map((await before.find().toArray()).map(({ _id, number }) => [_id, number]));
    const players = await this.players.find({}, { projection: { number: 1, oldNumbers: 1 } }).toArray();
    const taken = new Set([...(await this.loadSettings()).reservedIds, ...players.flatMap((p) => [p.number, ...(p.oldNumbers ?? [])])]);
    const short = (number: number) => number < 10 ** (NEW_ID_DIGITS - 1);
    const waiting = players.filter(({ _id, number, oldNumbers }) => {
      if (done.has(_id)) return done.get(_id) === number;
      return !(number < 10 ** NEW_ID_DIGITS && oldNumbers?.length);
    });
    let length = NEW_ID_DIGITS;
    let free = freeIds(length, taken);
    const draw = (): number => {
      while (free.length === 0) free = freeIds(++length, taken);
      const at = randomInt(free.length);
      const number = free[at]!;
      free[at] = free.at(-1)!;
      free.pop();
      return number;
    };
    for (let i = 0; i < waiting.length; i += 500) {
      const some = waiting.slice(i, i + 500);
      const at = Date.now();
      await before.bulkWrite(
        some.map(({ _id, number }) => ({ updateOne: { filter: { _id }, update: { $setOnInsert: { number, at } }, upsert: true } })),
        { ordered: false },
      );
      await this.playerWrites.bulkWrite(
        some.map(({ _id, number }) => ({
          updateOne: {
            filter: { _id, number },
            update: { $set: { number: draw() }, ...(short(number) ? {} : { $addToSet: { oldNumbers: number } }) },
          },
        })),
        { ordered: false },
      );
    }
    // Prices are saved together, so the old 0 of IDs that were not for sale would hide the new prices.
    for (const key of ['idPrice1', 'idPrice2']) {
      await this.state.updateOne({ _id: 'settings', [`value.${key}`]: 0 }, { $unset: { [`value.${key}`]: '' } });
    }
    await this.state.deleteOne({ _id: 'playerNumber' });
    await this.state.insertOne({ _id: 'randomIds', at: Date.now() });
  }

  /**
   * Divides every balance by four, once (docs/adr/0020). What everybody had is kept in `starsBefore`, and each Player is
   * marked in the same step, so starting again after a crash never divides anybody twice.
   */
  async convertStars(now: number): Promise<number> {
    await this.players
      .aggregate([
        { $match: { starsDivided: { $exists: false }, 'stars.total': { $exists: true } } },
        { $project: { stars: 1, at: { $literal: now } } },
        { $merge: { into: 'starsBefore', whenMatched: 'keepExisting' } },
      ])
      .toArray();
    const quarter = (key: string) => ({ $floor: { $divide: [{ $ifNull: [`$stars.${key}`, 0] }, 4] } });
    const { modifiedCount } = await this.playerWrites.updateMany({ starsDivided: { $exists: false }, 'stars.total': { $exists: true } }, [
      { $set: { 'stars.balance': quarter('balance'), 'stars.total': quarter('total'), 'stars.today': quarter('today'), starsDivided: true } },
    ]);
    this.oldStars = false;
    return modifiedCount;
  }
  /** Written last, so an interrupted change can be started again. */
  async newStarsDone(now: number): Promise<void> {
    await this.state.updateOne({ _id: 'newStars' }, { $set: { at: now } }, { upsert: true });
  }

  /** The Rounds each side of an Arena won, whichever Team stood there, in Matches that were played out. */
  async arenaSides(): Promise<Record<string, [number, number]>> {
    const rows = await this.matches
      .aggregate<{ _id: { arena: string; side: TeamIndex }; rounds: number }>([
        { $match: { arenaId: { $ne: null }, winner: { $ne: null } } },
        { $unwind: '$rounds' },
        { $match: { 'rounds.winner': { $in: [0, 1] } } },
        { $group: { _id: { arena: '$arenaId', side: { $cond: ['$rounds.switched', { $subtract: [1, '$rounds.winner'] }, '$rounds.winner'] } }, rounds: { $sum: 1 } } },
      ])
      .toArray();
    const sides: Record<string, [number, number]> = {};
    for (const { _id, rounds } of rows) (sides[_id.arena] ??= [0, 0])[_id.side] = rounds;
    return sides;
  }

  /** Versions up to 0.1.3 kept the shown name as the username and never saw the real one. */
  async #splitDiscordNames(): Promise<void> {
    await this.playerWrites.updateMany({ 'discord.name': { $exists: false } }, [
      { $set: { 'discord.name': '$discord.username', 'discord.username': '', 'discord.checkedAt': 0 } },
    ]);
  }

  async close(): Promise<void> {
    await this.#client.close();
  }

  /** A random ID of this length that nobody has or had and owners do not keep. null when all are gone. */
  async freeNumber(length: number): Promise<number | null> {
    const from = 10 ** (length - 1);
    const taken = new Set(rules.reservedIds);
    // Most IDs are free, so a few guesses are enough. Only when nearly all are gone it has to look at all of them.
    for (let tries = 0; tries < 30; tries++) {
      const number = randomInt(from, from * 10);
      if (!taken.has(number) && !(await this.byNumber(number))) return number;
    }
    const range = { $gte: from, $lt: from * 10 };
    for (const key of ['number', 'oldNumbers'] as const) {
      for (const number of (await this.players.distinct(key, { [key]: range } as Filter<PlayerDoc>)) as number[]) taken.add(number);
    }
    const free = freeIds(length, taken);
    return free.length === 0 ? null : free[randomInt(free.length)]!;
  }
  /** The ID of a new Player. */
  async newNumber(): Promise<number> {
    for (let length = NEW_ID_DIGITS; ; length++) {
      const number = await this.freeNumber(length);
      if (number !== null) return number;
    }
  }
  /** Whoever has this ID, or had it once. */
  async byNumber(number: number): Promise<PlayerDoc | null> {
    return this.players.findOne({ $or: [{ number }, { oldNumbers: number }] });
  }

  async loadSettings(): Promise<Settings> {
    const doc = await this.state.findOne({ _id: 'settings' });
    const saved = (doc?.value ?? {}) as Record<string, unknown>;
    if (this.oldStars) {
      for (const [key, value] of Object.entries(OLD_STARS)) saved[key] ??= value;
      saved.shopOpen = false;
    }
    if (Array.isArray(saved.programs)) {
      saved.programs = withLater(saved.programs as Program[], Number(saved.programsVersion ?? 1));
    }
    saved.programsVersion = PROGRAMS_VERSION;
    const parsed = settingsSchema.safeParse(saved);
    if (parsed.success) return parsed.data;
    // One value that no longer fits must not undo all the others.
    const wrong = new Set(parsed.error.issues.map(({ path }) => path[0]));
    return settingsSchema.parse(Object.fromEntries(Object.entries(saved).filter(([key]) => !wrong.has(key))));
  }
  async saveSettings(value: Settings): Promise<void> {
    await this.state.updateOne({ _id: 'settings' }, { $set: { value } }, { upsert: true });
  }
  /** Who changed each setting last. The staff log forgets after 90 days, and this does not. */
  async loadSettingChanges(): Promise<SettingChanges> {
    return ((await this.state.findOne({ _id: 'settingChanges' }))?.value ?? {}) as SettingChanges;
  }
  async saveSettingChanges(keys: string[], change: { by: string; at: number }): Promise<void> {
    if (keys.length === 0) return;
    await this.state.updateOne({ _id: 'settingChanges' }, { $set: Object.fromEntries(keys.map((key) => [`value.${key}`, change])) }, { upsert: true });
  }
  /** Whether ER:LC has ever passed on what players type after a semicolon. */
  async loadChatSeen(): Promise<boolean> {
    return (await this.state.countDocuments({ _id: 'chatSeen' })) > 0;
  }
  async saveChatSeen(): Promise<void> {
    await this.state.updateOne({ _id: 'chatSeen' }, { $set: { value: true } }, { upsert: true });
  }
  async loadBestWeek(): Promise<BestWeekState | null> {
    return ((await this.state.findOne({ _id: 'bestWeek' }))?.value as BestWeekState | undefined) ?? null;
  }
  async saveBestWeek(value: BestWeekState): Promise<void> {
    await this.state.updateOne({ _id: 'bestWeek' }, { $set: { value } }, { upsert: true });
  }
  async loadAccess(): Promise<unknown> {
    return (await this.state.findOne({ _id: 'access' }))?.value ?? {};
  }
  async saveAccess(value: AccessRules): Promise<void> {
    await this.state.updateOne({ _id: 'access' }, { $set: { value } }, { upsert: true });
  }
  async loadFightRules(): Promise<FightRules | null> {
    return ((await this.state.findOne({ _id: 'fightRules' }))?.value as FightRules | undefined) ?? null;
  }
  async saveFightRules(value: FightRules): Promise<void> {
    await this.state.updateOne({ _id: 'fightRules' }, { $set: { value } }, { upsert: true });
  }
  /** What RockHard Bot said last about the Discord roles. */
  async loadDiscordRoles(): Promise<unknown> {
    return (await this.state.findOne({ _id: 'discordRoles' }))?.value;
  }
  async saveDiscordRoles(value: DiscordRoles): Promise<void> {
    await this.state.updateOne({ _id: 'discordRoles' }, { $set: { value } }, { upsert: true });
  }
  async loadJoinKey(): Promise<string> {
    // The key used to be kept together with who was staff in ER:LC.
    const old = (await this.state.findOneAndDelete({ _id: 'staff' }))?.value as { joinKey?: string } | undefined;
    if (old?.joinKey) await this.saveJoinKey(old.joinKey);
    return ((await this.state.findOne({ _id: 'joinKey' }))?.value as string | undefined) ?? '';
  }
  async saveJoinKey(value: string): Promise<void> {
    await this.state.updateOne({ _id: 'joinKey' }, { $set: { value } }, { upsert: true });
  }
}

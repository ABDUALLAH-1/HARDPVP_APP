import {
  LADDERS,
  LEVELS,
  START_BARS,
  barsAt,
  defaultSettings,
  settingsSchema,
  type Arena,
  type AuditRow,
  type CommunityEvent,
  type Ladder,
  type MatchResultView,
  type Mode,
  type PlayerStats,
  type RoundView,
  type Settings,
  type TeamIndex,
  type Tier,
} from '@hardpvp/shared';
import { MongoClient, type Collection, type Db } from 'mongodb';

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
}
export interface MatchDoc {
  _id: string;
  mode: Mode;
  ranked: boolean;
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
export interface StaffDoc {
  owner: string;
  coOwners: string[];
  admins: string[];
  mods: string[];
  helpers: string[];
  /** Kept so players can still join while the server is empty and says nothing about itself. */
  joinKey: string;
}

const DAY = 86_400;
export const pairId = (a: string, b: string): string => [a, b].sort().join('|');

const newLadder = (): LadderDoc => ({ bars: START_BARS, peak: START_BARS, streak: 0, played: 0, wins: 0, losses: 0 });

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

export class Store {
  readonly #client: MongoClient;
  readonly db: Db;
  readonly players: Collection<PlayerDoc>;
  readonly sessions: Collection<SessionDoc>;
  readonly matches: Collection<MatchDoc>;
  readonly friends: Collection<FriendDoc>;
  readonly kills: Collection<KillDoc>;
  readonly arenas: Collection<Omit<Arena, 'id'> & { _id: string }>;
  readonly events: Collection<Omit<CommunityEvent, 'id'> & { _id: string }>;
  readonly audit: Collection<Omit<AuditRow, 'id' | 'at'> & { _id: string; at: Date }>;
  /** Single documents: settings, the last known staff list and the player number counter. */
  readonly state: Collection<{ _id: string; [key: string]: unknown }>;

  constructor(uri: string, name: string) {
    // One small process on a small host talking to a shared free cluster.
    this.#client = new MongoClient(uri, {
      appName: 'hardpvp-backend',
      maxPoolSize: 10,
      minPoolSize: 1,
      serverSelectionTimeoutMS: 10_000,
    });
    this.db = this.#client.db(name);
    this.players = this.db.collection('players');
    this.sessions = this.db.collection('sessions');
    this.matches = this.db.collection('matches');
    this.friends = this.db.collection('friends');
    this.kills = this.db.collection('kills');
    this.arenas = this.db.collection('arenas');
    this.events = this.db.collection('events');
    this.audit = this.db.collection('audit');
    this.state = this.db.collection('state');
  }

  async open(): Promise<void> {
    await this.#client.connect();
    await this.#replaceRatings();
    await this.#splitDiscordNames();
    await Promise.all([
      this.players.createIndexes([
        { key: { number: 1 }, unique: true },
        { key: { 'discord.id': 1 }, unique: true },
        {
          key: { 'roblox.id': 1 },
          unique: true,
          partialFilterExpression: { 'roblox.id': { $type: 'string' } },
        },
        { key: { 'ladders.solo.bars': -1 } },
        { key: { 'ladders.team.bars': -1 } },
      ]),
      this.sessions.createIndexes([{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }, { key: { playerId: 1 } }]),
      this.matches.createIndexes([{ key: { 'players.id': 1, endedAt: -1 } }]),
      this.friends.createIndexes([{ key: { players: 1 } }]),
      this.kills.createIndexes([{ key: { at: 1 }, expireAfterSeconds: 30 * DAY }]),
      this.audit.createIndexes([{ key: { at: -1 }, expireAfterSeconds: 90 * DAY }]),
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
      await this.players.updateOne({ _id: doc._id }, { $set: { ladders } });
    }
  }

  /** Versions up to 0.1.3 kept the shown name as the username and never saw the real one. */
  async #splitDiscordNames(): Promise<void> {
    await this.players.updateMany({ 'discord.name': { $exists: false } }, [
      { $set: { 'discord.name': '$discord.username', 'discord.username': '', 'discord.checkedAt': 0 } },
    ]);
  }

  async close(): Promise<void> {
    await this.#client.close();
  }

  async nextNumber(): Promise<number> {
    const doc = await this.state.findOneAndUpdate(
      { _id: 'playerNumber' },
      { $inc: { value: 1 } as never },
      { upsert: true, returnDocument: 'after' },
    );
    return Number(doc!.value);
  }

  async loadSettings(): Promise<Settings> {
    const doc = await this.state.findOne({ _id: 'settings' });
    const parsed = settingsSchema.safeParse(doc?.value ?? {});
    return parsed.success ? parsed.data : defaultSettings();
  }
  async saveSettings(value: Settings): Promise<void> {
    await this.state.updateOne({ _id: 'settings' }, { $set: { value } }, { upsert: true });
  }
  async loadStaff(): Promise<StaffDoc | null> {
    const doc = await this.state.findOne({ _id: 'staff' });
    return (doc?.value as StaffDoc | undefined) ?? null;
  }
  async saveStaff(value: StaffDoc): Promise<void> {
    await this.state.updateOne({ _id: 'staff' }, { $set: { value } }, { upsert: true });
  }
}

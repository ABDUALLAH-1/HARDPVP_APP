import {
  START_RATING,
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
} from '@hardpvp/shared';
import { MongoClient, type Collection, type Db } from 'mongodb';

export interface LadderDoc {
  rating: number;
  peak: number;
  played: number;
  wins: number;
  losses: number;
}
export interface RobloxIdentity {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
}
export interface PlayerDoc {
  _id: string;
  number: number;
  createdAt: number;
  lastSeenAt: number;
  discord: { id: string; username: string; avatarUrl: string };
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
  ratingBefore: number | null;
  ratingAfter: number | null;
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

export const newPlayer = (
  id: string,
  number: number,
  discord: PlayerDoc['discord'],
  now: number,
): PlayerDoc => {
  const ladder = (): LadderDoc => ({ rating: START_RATING, peak: START_RATING, played: 0, wins: 0, losses: 0 });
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
    ladders: { solo: ladder(), team: ladder() },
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
    await Promise.all([
      this.players.createIndexes([
        { key: { number: 1 }, unique: true },
        { key: { 'discord.id': 1 }, unique: true },
        {
          key: { 'roblox.id': 1 },
          unique: true,
          partialFilterExpression: { 'roblox.id': { $type: 'string' } },
        },
        { key: { 'ladders.solo.rating': -1 } },
        { key: { 'ladders.team.rating': -1 } },
      ]),
      this.sessions.createIndexes([{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }, { key: { playerId: 1 } }]),
      this.matches.createIndexes([{ key: { 'players.id': 1, endedAt: -1 } }]),
      this.friends.createIndexes([{ key: { players: 1 } }]),
      this.kills.createIndexes([{ key: { at: 1 }, expireAfterSeconds: 30 * DAY }]),
      this.audit.createIndexes([{ key: { at: -1 }, expireAfterSeconds: 90 * DAY }]),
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

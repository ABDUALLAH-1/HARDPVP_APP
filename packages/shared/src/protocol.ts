import { z } from 'zod';
import type { Ladder, Mode, TeamIndex } from './modes.ts';
import { MODES } from './modes.ts';
import type { BarsReason, Rank } from './ranks.ts';
import type { Access, StaffRole } from './access.ts';
import type { Look, ProfileBanner, Wardrobe } from './cosmetics.ts';
import type { BadgeId } from './missions.ts';
import type { Arena, CommunityEvent, PublicRules, Settings } from './settings.ts';
import type { ModCall } from './staff.ts';
import type { ZoneNotice } from './server-care.ts';
import type { StarEarning, Stars } from './stars.ts';

// ---------------------------------------------------------------- people

export type PresenceState = 'offline' | 'app' | 'ingame' | 'queue' | 'match';

/** The little that everyone may see about a player next to their name. */
export interface PlayerCard {
  id: string;
  /** The ID, shown as #42. */
  number: number;
  /** Roblox username. */
  name: string;
  /** The name the player chose on Discord. Decoration: it proves nothing. */
  discordName: string;
  /** Discord picture. */
  avatarUrl: string;
  /** The whole Roblox avatar on a transparent background. Empty when Roblox has not answered yet. */
  bodyUrl: string;
  ranks: Record<Ladder, Rank>;
  /** The tag of their Clan. */
  clan: string | null;
  /** The Cosmetics they wear next to their name. Missing when they wear none. */
  look?: Look;
}

export interface LadderStats {
  /** All bars from the bottom of the ladder up. */
  bars: number;
  best: Rank;
  played: number;
  wins: number;
  losses: number;
  place: number | null;
  rank: Rank;
}

export interface PlayerProfile extends PlayerCard {
  banner: ProfileBanner | null;
  /** The Cosmetic behind their character. */
  panel: string | null;
  bio: string;
  joinedAt: number;
  staffRole: StaffRole | null;
  presence: PresenceState;
  ladders: Record<Ladder, LadderStats>;
  stats: PlayerStats;
  /** How the viewer relates to this player. */
  relation: 'self' | 'none' | 'friends' | 'sent' | 'received' | 'blocked';
  bannedUntil: number | null;
  badges: BadgeId[];
  clanId: string | null;
  /** Only for the player and for staff who may see it. The username is empty until Discord has told us. */
  discord: { id: string; username: string } | null;
}

export interface PlayerStats {
  kills: number;
  deaths: number;
  wins: number;
  losses: number;
  roundsWon: number;
  roundsLost: number;
  streak: number;
  bestStreak: number;
  streetKills: number;
  streetDeaths: number;
}

export interface Me {
  id: string;
  number: number;
  /** What they may do on the staff pages. */
  access: Access;
  discord: { username: string; name: string; avatarUrl: string };
  roblox: { id: string; username: string; displayName: string } | null;
  bio: string;
  banned: { until: number | null; reason: string } | null;
  cooldownUntil: number | null;
  stars: Pick<Stars, 'balance' | 'total'>;
  /** Missing from a backend before 0.1.16. */
  wardrobe?: Wardrobe;
  card: PlayerCard | null;
  /** The Game Server's player list has this player in it. */
  inServer: boolean;
  /** Since when, in server time. null while they are not in it. */
  inServerSince: number | null;
  /** They still have to accept the Fight Rules before a Match. */
  rulesDue: boolean;
  /** They still have to accept the terms and the privacy policy. Missing from an older backend. */
  legalDue?: boolean;
}

// ---------------------------------------------------------------- live state

export interface GameServerStatus {
  state: 'unconfigured' | 'connecting' | 'online' | 'empty' | 'unreachable';
  name: string;
  players: number;
  maxPlayers: number;
  waiting: number;
  joinUrl: string | null;
  appPlayers: number;
  liveMatches: number;
  queued: number;
  /** Who searches in which Mode. Somebody who searches in two counts in both. */
  searching: { mode: Mode; ranked: boolean; players: number }[];
  queueOpen: boolean;
  serverOpen: boolean;
  updatedAt: number;
}

export interface QueueView {
  modes: Mode[];
  ranked: boolean;
  since: number;
  /** Set when a match is ready but every arena or command slot is busy. */
  holding: boolean;
}

export interface PartyMember extends PlayerCard {
  presence: PresenceState;
}
export interface PartyView {
  id: string;
  leaderId: string;
  members: PartyMember[];
  invited: PlayerCard[];
}

/** The room of a Private Match, as its members see it. */
export interface PrivateMatchView {
  /** Whoever has it can join. */
  code: string;
  /** Chooses the Arena and runs the Match. */
  hostId: string;
  mode: Mode;
  arenaId: string | null;
  arenas: ArenaCard[];
  roundsToWin: number;
  maxRounds: number;
  /** Without a Team they watch from the room. */
  members: (PartyMember & { team: TeamIndex | null })[];
  invited: PlayerCard[];
  /** The host started it, and it waits for its Arena. */
  starting: boolean;
  running: { phase: MatchPhase; round: number; score: [number, number]; pausedUntil: number | null } | null;
}
export interface PrivateInvite {
  code: string;
  mode: Mode;
  from: PlayerCard;
  at: number;
}

export interface FriendView extends PlayerCard {
  presence: PresenceState;
}
export interface FriendsView {
  friends: FriendView[];
  received: PlayerCard[];
  sent: PlayerCard[];
  /** Only this Player knows about these. */
  blocked: PlayerCard[];
}

export type MatchPhase =
  | 'accept'
  | 'vote'
  /** Refreshes and teleports are on their way. Ends when the fight goes live. */
  | 'transition'
  /** A player left and still has time to come back. */
  | 'waiting'
  | 'live'
  | 'finished'
  | 'cancelled';

export interface MatchPlayerView extends PlayerCard {
  team: TeamIndex;
  accepted: boolean;
  alive: boolean;
  /** False while the player is gone but may still return. */
  present: boolean;
  forfeited: boolean;
  /** Seen outside the Arena. Staying out counts as a death. */
  outside: boolean;
  kills: number;
  deaths: number;
  returnBy: number | null;
}

export interface RoundView {
  number: number;
  winner: TeamIndex | null;
  durationMs: number;
  /** The Teams started from each other's Spawn Slots. */
  switched?: boolean;
  kills: { killerId: string; victimId: string }[];
}

export type ArenaCard = Pick<Arena, 'id' | 'name' | 'imageUrl'>;

export interface VoteView {
  options: ArenaCard[];
  /** What each player picked, by player id. */
  picks: Record<string, string>;
  /** The pick that stands for each team, once voting is over. */
  teamPicks: [string | null, string | null];
}

export interface MatchResultView {
  winner: TeamIndex | null;
  reason: 'score' | 'forfeit' | 'admin' | 'void';
  mvpId: string | null;
  /** How a Ranked Match moved each player, by player id. Empty when nothing was at stake. */
  moves: Record<string, { bars: number; why: BarsReason | null; from: Rank; to: Rank }>;
  /** The Hard Stars it gave each player, by player id. */
  stars: Record<string, StarEarning[]>;
}

export interface MatchView {
  id: string;
  mode: Mode;
  kind: MatchKind;
  ranked: boolean;
  phase: MatchPhase;
  yourTeam: TeamIndex;
  roundsToWin: number;
  round: number;
  score: [number, number];
  players: MatchPlayerView[];
  rounds: RoundView[];
  arena: ArenaCard | null;
  vote: VoteView | null;
  /** When the current phase ends, in server time. null when it has no fixed end. */
  endsAt: number | null;
  /** When the screen goes black, in server time. Only during a transition. */
  blackoutAt: number | null;
  liveSince: number | null;
  countdownSeconds: number;
  /** The backend restarted, and the Match goes on once everybody is back. */
  resuming: boolean;
  /** The current round is being played again without a point for anyone. */
  replaying: boolean;
  /** Players who asked to replay this round. */
  replayVotes: string[];
  /** Players who want to play the same Teams again. null while there can be no Rematch. */
  rematchVotes: string[] | null;
  /** Players arranged it themselves, so it changes no rank and no statistics. */
  friendly: boolean;
  /** Without a score, until either Player ends it. */
  practice: boolean;
  /** Who runs a Private Match. null for every other Match. */
  hostId: string | null;
  /** The host stopped it, and it goes on by itself then. During a Round it stops once the Round is over. */
  pausedUntil: number | null;
  result: MatchResultView | null;
}

export interface KillFeedItem {
  id: string;
  at: number;
  killer: string;
  victim: string;
  matchId: string | null;
}

export interface VoicePeer {
  id: string;
  name: string;
  avatarUrl: string;
  /** Target volume from 0 to 1. The client moves towards it gradually. */
  volume: number;
}
export interface VoicePlan {
  /** null means the player should not be connected. */
  room: string | null;
  kind: 'proximity' | 'team' | 'off';
  peers: VoicePeer[];
}

export interface Notice {
  id: string;
  tone: 'info' | 'good' | 'bad';
  title: string;
  body?: string;
}

// ---------------------------------------------------------------- sockets

/** The other places that belong to HARDPVP. Null when they are not set up. */
export interface Links {
  website: string;
  discord: string | null;
  dashboard: string | null;
  /** The Discord application, for the activity on a Player's Discord profile. */
  discordApp: string | null;
  /** ER:LC passes on what players type after a semicolon, such as `;link 1234`. True once it has. */
  chat: boolean;
}

export type ServerMessage =
  | { t: 'hello'; now: number; me: Me; voiceEnabled: boolean; links: Links; rules: PublicRules }
  /** An owner changed them. */
  | { t: 'rules'; links: Links; rules: PublicRules }
  | { t: 'pong'; id: number; now: number }
  | { t: 'me'; me: Me }
  | { t: 'server'; status: GameServerStatus }
  | { t: 'queue'; queue: QueueView | null }
  | { t: 'party'; party: PartyView | null; invites: PartyInvite[] }
  | { t: 'friends'; friends: FriendsView }
  | { t: 'match'; match: MatchView | null }
  | { t: 'private'; room: PrivateMatchView | null; invites: PrivateInvite[] }
  | { t: 'challenges'; received: ChallengeView[]; sent: ChallengeView | null }
  /** Something about the Clan wars of the Player changed. */
  | { t: 'clan' }
  | { t: 'feed'; item: KillFeedItem }
  | { t: 'voice'; plan: VoicePlan }
  /** The Safe Zone they are in. */
  | { t: 'zone'; zone: ZoneNotice | null }
  | { t: 'notice'; notice: Notice }
  | { t: 'ok'; id: number }
  | { t: 'fail'; id: number; code: string; message: string };

/** One Player asked another for an Unranked 1v1, without the Queue. */
export interface ChallengeView {
  player: PlayerCard;
  /** A 1v1 without a score, until either Player ends it. */
  practice: boolean;
  expiresAt: number;
}

export interface PartyInvite {
  partyId: string;
  from: PlayerCard;
  at: number;
}

const id = z.string().min(1).max(64);
export const clientMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('auth'), token: z.string().min(20).max(200), surface: z.enum(['launcher', 'overlay']), language: z.enum(['en', 'ar']).default('en') }),
  z.object({ t: z.literal('ping'), id: z.number() }),
  z.object({ t: z.literal('queue.join'), id: z.number(), modes: z.array(z.enum(MODES)).min(1).max(3), ranked: z.boolean() }),
  z.object({ t: z.literal('queue.leave'), id: z.number() }),
  z.object({ t: z.literal('match.accept'), id: z.number() }),
  z.object({ t: z.literal('match.decline'), id: z.number() }),
  z.object({ t: z.literal('match.vote'), id: z.number(), arenaId: id }),
  z.object({ t: z.literal('match.replay'), id: z.number() }),
  z.object({ t: z.literal('match.forfeit'), id: z.number() }),
  z.object({ t: z.literal('match.close'), id: z.number() }),
  z.object({ t: z.literal('match.rematch'), id: z.number() }),
  z.object({ t: z.literal('challenge.send'), id: z.number(), playerId: id, practice: z.boolean().optional() }),
  z.object({ t: z.literal('challenge.accept'), id: z.number(), playerId: id }),
  z.object({ t: z.literal('challenge.decline'), id: z.number(), playerId: id }),
  z.object({ t: z.literal('challenge.cancel'), id: z.number() }),
  z.object({ t: z.literal('party.invite'), id: z.number(), playerId: id }),
  z.object({ t: z.literal('party.accept'), id: z.number(), partyId: id }),
  z.object({ t: z.literal('party.decline'), id: z.number(), partyId: id }),
  z.object({ t: z.literal('party.leave'), id: z.number() }),
  z.object({ t: z.literal('party.kick'), id: z.number(), playerId: id }),
  z.object({ t: z.literal('private.open'), id: z.number(), mode: z.enum(MODES) }),
  z.object({ t: z.literal('private.join'), id: z.number(), code: z.string().trim().min(1).max(20) }),
  z.object({ t: z.literal('private.decline'), id: z.number(), code: z.string().max(20) }),
  z.object({ t: z.literal('private.invite'), id: z.number(), playerId: id }),
  z.object({ t: z.literal('private.kick'), id: z.number(), playerId: id }),
  z.object({ t: z.literal('private.leave'), id: z.number() }),
  z.object({ t: z.literal('private.team'), id: z.number(), team: z.union([z.literal(0), z.literal(1), z.null()]) }),
  z.object({ t: z.literal('private.set'), id: z.number(), mode: z.enum(MODES).optional(), arenaId: id.optional(), roundsToWin: z.number().int().min(1).max(99).optional() }),
  z.object({ t: z.literal('private.start'), id: z.number() }),
  /** What the host does with the running Match. */
  z.object({ t: z.literal('private.run'), id: z.number(), what: z.enum(['replay', 'team1', 'team2', 'pause', 'resume', 'end']) }),
  z.object({ t: z.literal('friend.add'), id: z.number(), playerId: id }),
  z.object({ t: z.literal('friend.accept'), id: z.number(), playerId: id }),
  z.object({ t: z.literal('friend.remove'), id: z.number(), playerId: id }),
  z.object({ t: z.literal('player.block'), id: z.number(), playerId: id, on: z.boolean() }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

// ---------------------------------------------------------------- pages

export const BOARDS = ['solo', 'team', 'wins', 'kills', 'kd', 'streak', 'street'] as const;
export type Board = (typeof BOARDS)[number];

export interface LeaderboardRow {
  place: number;
  player: PlayerCard;
  value: number;
  wins: number;
  losses: number;
  kills: number;
  deaths: number;
}
export interface LeaderboardPage {
  board: Board;
  rows: LeaderboardRow[];
  total: number;
  you: LeaderboardRow | null;
}

export interface MatchSummary {
  id: string;
  mode: Mode;
  ranked: boolean;
  friendly: boolean;
  arenaName: string;
  endedAt: number;
  durationMs: number;
  won: boolean | null;
  reason: MatchResultView['reason'];
  score: [number, number];
  kills: number;
  deaths: number;
  /** Bars won or lost. null when the Match was not ranked. */
  bars: number | null;
  opponents: { id: string; name: string; avatarUrl: string }[];
  teammates: { id: string; name: string; avatarUrl: string }[];
}

/** A Match that is over, with everything that is known about it. */
export interface MatchDetail extends Pick<MatchSummary, 'id' | 'mode' | 'ranked' | 'friendly' | 'arenaName' | 'endedAt' | 'durationMs' | 'reason' | 'score'> {
  arenaImage: string | null;
  winner: TeamIndex | null;
  players: { id: string; name: string; avatarUrl: string; team: TeamIndex; kills: number; deaths: number; forfeited: boolean; bars: number | null; why: BarsReason | null; /** The Rank they left the Match with. Only in Ranked. */ rank: Rank | null }[];
  rounds: RoundView[];
}

/** What the numbers on a profile look like over time. */
export interface PlayerTrends {
  /** Bars after each of the last Ranked Matches, oldest first. */
  bars: Record<Ladder, { at: number; bars: number }[]>;
  arenas: { name: string; played: number; wins: number }[];
  /** The viewer against this Player, in Matches where they were on different Teams. */
  versus: { played: number; wins: number; losses: number; lastAt: number } | null;
}

// ---------------------------------------------------------------- admin

export interface AdminPlayerRow {
  robloxId: string;
  robloxName: string;
  playerId: string | null;
  number: number | null;
  avatarUrl: string;
  staffRole: StaffRole | null;
  team: string;
  hasApp: boolean;
  inMatch: string | null;
  location: { x: number; z: number; label: string } | null;
  /** When this player will be kicked for not having the app. */
  kickAt: number | null;
}

export interface AdminCommandRow {
  id: string;
  command: string;
  label: string;
  state: 'waiting' | 'sending' | 'sent' | 'failed' | 'dropped';
  at: number;
  detail: string;
}

export interface AdminOverview {
  status: GameServerStatus;
  api: {
    healthy: boolean;
    lastPollAt: number;
    /** How old the positions of the players are. */
    ageMs: number | null;
    pollMs: number;
    remaining: number | null;
    limit: number | null;
    lastError: string | null;
  };
  commands: { waiting: number; perMinute: number; recent: AdminCommandRow[] };
  players: AdminPlayerRow[];
  matches: Omit<MatchView, 'kind'>[];
  queues: { mode: Mode; ranked: boolean; players: number }[];
  alerts: { id: string; at: number; text: string; matchId: string | null }[];
  calls: ModCall[];
  /** Waiting for staff. */
  open: { reports: number; appeals: number };
  settings: Settings;
}

/** Who changed each setting last, by its name. */
export type SettingChanges = Record<string, { by: string; at: number } | undefined>;

export const STAFF_FILTERS = ['all', 'match', 'server', 'app', 'noApp', 'staff', 'banned'] as const;
export type StaffFilter = (typeof STAFF_FILTERS)[number];
/** A player in the staff panel, with where they are. */
export interface StaffPlayer extends PlayerCard {
  presence: PresenceState;
  /** They are in the Game Server, with or without the app. */
  inServer: boolean;
  lastSeenAt: number;
  staffRole: StaffRole | null;
  banned: boolean;
}
export interface StaffPlayers {
  players: StaffPlayer[];
  /** There are more after these. */
  more: boolean;
}

export interface AuditRow {
  id: string;
  at: number;
  actor: string;
  actorId?: string;
  action: string;
  detail: string;
}

export interface TeleportCheckResult {
  ranAt: number;
  coordinates: 'works' | 'failed';
  /** Distance between where the player was sent and where ER:LC says they are. */
  offBy: number | null;
  /** How long a teleport took to show up in the reported position. */
  lagMs: number | null;
  multiTarget: 'works' | 'failed' | 'skipped';
  notes: string[];
}

/** What a Match counts for. */
export type MatchKind = 'ranked' | 'casual' | 'friendly' | 'event' | 'war' | 'practice' | 'private';
/** A Match being played, as everybody can follow it. It never has a position in it. */
export interface LiveMatch extends Pick<MatchView, 'id' | 'mode' | 'phase' | 'round' | 'score' | 'roundsToWin' | 'liveSince'> {
  kind: MatchKind;
  arenaName: string | null;
  startedAt: number;
  players: (PlayerCard & Pick<MatchPlayerView, 'team' | 'alive' | 'forfeited' | 'kills' | 'deaths'>)[];
}
export interface LivePage {
  matches: LiveMatch[];
}

export interface WeekPlayer {
  player: PlayerCard;
  /** Won minus lost. */
  bars: number;
  matches: number;
  wins: number;
}
export interface BestWeekPage {
  /** The Player of the last week. null when nobody played enough. */
  last: WeekPlayer | null;
  /** The best of this week so far. */
  leaders: WeekPlayer[];
  endsAt: number;
}

export interface EventsPage {
  events: CommunityEvent[];
}

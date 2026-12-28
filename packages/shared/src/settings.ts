import { z } from 'zod';
import { LEVELS } from './levels.ts';
import type { Bracket } from './brackets.ts';

/**
 * A place players are teleported to.
 * `map` uses 0 to 1 coordinates on the map image and lands on the ground.
 * `world` is an exact in-game position in studs (y is the height), needed for anything above ground level.
 */
export const positionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('map'), x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
  z.object({ kind: z.literal('world'), x: z.number(), y: z.number(), z: z.number() }),
]);
export type Position = z.infer<typeof positionSchema>;

type NumberRange = readonly [normal: number, min: number, max: number];
/** Everything about Hard Stars. It is changed on the Shop page, with a right of its own. */
export const STAR_NUMBERS = {
  // What playing gives
  starsWin: [10, 0, 1000],
  starsLoss: [3, 0, 1000],
  /** The most Ranked Matches give in a day. The daily bonus comes on top. */
  starsDayMax: [50, 0, 10_000],
  starsDaily: [10, 0, 1000],
  starsDailyStep: [5, 0, 1000],
  starsDailyDays: [7, 1, 30],
  starsMission: [60, 0, 10_000],
  starsAllMissions: [100, 0, 10_000],
  starsLevel: [100, 0, 10_000],
  starsFirstMatch: [100, 0, 10_000],
  // The icons
  starStep2: [100, 1, 10_000_000],
  starStep3: [1000, 1, 10_000_000],
  starStep4: [5000, 1, 10_000_000],
  starStep5: [15_000, 1, 10_000_000],
  starStep6: [40_000, 1, 10_000_000],
  // Prices. 0 makes Clans free and takes IDs of that length off sale.
  clanPrice: [2000, 0, 10_000_000],
  idPrice1: [40_000, 0, 10_000_000],
  idPrice2: [20_000, 0, 10_000_000],
  idPrice3: [8000, 0, 10_000_000],
  idPrice4: [3000, 0, 10_000_000],
  idPrice5: [1500, 0, 10_000_000],
  idPrice6: [1000, 0, 10_000_000],
  /** New Players get IDs from here on, so shorter ones are only bought or given. */
  newIdsFrom: [10_000, 1, 1_000_000],
  /** The largest picture for a Profile Banner. 0 stops new ones. */
  bannerMb: [2, 0, 8],
  movingBannerMb: [8, 0, 20],
  /** All uploaded pictures together, so that they never fill the disk of the server. */
  bannersMb: [500, 0, 100_000],
  salePercent: [0, 0, 90],
  /** How many Hard Stars one staff member can add and take away in 24 hours. */
  starsStaffLimit: [20_000, 0, 10_000_000],
} as const satisfies Record<string, NumberRange>;

/** Whole numbers an owner can change: what it is without a change, the lowest and the highest. */
export const NUMBERS = {
  ...STAR_NUMBERS,
  // Matches
  roundsToWin: [3, 1, 10],
  maxMatches: [4, 1, 10],
  acceptSeconds: [15, 5, 60],
  voteSeconds: [12, 5, 60],
  countdownSeconds: [6, 3, 15],
  returnSeconds: [60, 15, 300],
  /** How long somebody can be out of the Arena before the Round counts them as dead. */
  outsideSeconds: [4, 2, 60],
  resultSeconds: [30, 5, 300],
  stallMinutes: [8, 2, 60],
  /** How long both Teams of a Friendly or Event Match have to be free. */
  arrangedSeconds: [90, 30, 600],
  // Finding a Match
  /** In Skill, like the costs below. Not the names from before Skill, whose saved values counted Bars. */
  skillGap: [100, 10, 2000],
  skillGrowth: [5, 0, 100],
  repeatCost: [120, 0, 2000],
  repeatCostOlder: [60, 0, 2000],
  partyCost: [40, 0, 1000],
  searchAnyoneSeconds: [60, 5, 900],
  declineSeconds: [30, 0, 3600],
  leaveMinutes1: [5, 0, 1440],
  leaveMinutes2: [15, 0, 1440],
  leaveMinutes3: [60, 0, 10080],
  leaveForgetHours: [24, 1, 720],
  // Ranks
  placementMatches: [5, 1, 20],
  barsBronze: [3, 1, 20],
  barsSilver: [4, 1, 20],
  barsGold: [5, 1, 20],
  barsPlatinum: [6, 1, 20],
  barsDiamond: [7, 1, 20],
  barsMaster: [8, 1, 20],
  hardinetSlots: [10, 1, 100],
  /** The Bars of an average Player, and how many more somebody 200 Skill above has. */
  rankMiddle: [27, 0, 200],
  rankSpread: [24, 1, 100],
  /** How far somebody's Bars are from where they belong before a win gives more, a loss is free, or a loss costs more. */
  climbFrom: [14, 1, 200],
  shieldFrom: [15, 1, 200],
  dropFrom: [10, 1, 200],
  boardKills: [20, 1, 1000],
  // Badges
  badgeWins1: [25, 2, 10_000],
  badgeWins2: [100, 2, 100_000],
  badgeKills1: [100, 1, 100_000],
  badgeKills2: [1000, 1, 1_000_000],
  badgeStreak1: [5, 2, 1000],
  badgeStreak2: [10, 2, 1000],
  badgeWeeks: [10, 2, 520],
  /** Ranked Matches somebody needs in a week to be the Player of the Week. */
  bestWeekMatches: [5, 1, 200],
  // Friends, Parties and Clans
  friendLimit: [200, 10, 1000],
  challengeSeconds: [60, 10, 600],
  inviteSeconds: [120, 10, 600],
  awaySeconds: [60, 10, 600],
  clanSize: [20, 2, 100],
  clanWin: [1, 0, 100],
  clanWinOverClan: [3, 0, 100],
  /** Clan points for a won Clan war, and how long the same two Clans wait before a war gives points again. */
  clanWarWin: [10, 0, 1000],
  clanWarAgainDays: [7, 0, 365],
  /** How long after its start a Clan war has to be played. */
  clanWarHours: [3, 1, 48],
  /** Clan wars one Clan can have open at a time. */
  clanWarsOpen: [3, 1, 20],
  // The app and the chat of the game
  requireAppSeconds: [120, 30, 900],
  appWarnSeconds: [10, 0, 900],
  chatPerMinute: [6, 1, 60],
  // Warnings, Reports and Suspicions
  warningLimit: [3, 1, 20],
  warningBanHours: [24, 1, 24 * 365],
  warningDays: [30, 1, 365],
  reportsPerDay: [10, 1, 200],
  callMinutes: [30, 1, 1440],
  tradeMatches: [5, 2, 100],
  tradePercent: [80, 1, 100],
  burstKills1: [5, 2, 200],
  burstSeconds1: [3, 1, 60],
  burstKills2: [15, 2, 200],
  burstSeconds2: [60, 1, 60],
} as const satisfies Record<string, NumberRange>;
export type NumberSetting = keyof typeof NUMBERS;
const numbers = Object.fromEntries(
  Object.entries(NUMBERS).map(([key, [normal, min, max]]) => [key, z.number().int().min(min).max(max).default(normal)]),
) as Record<NumberSetting, z.ZodDefault<z.ZodNumber>>;

export const MISSION_COUNTS = ['matches', 'rounds', 'kills', 'wins', 'rankedWins', 'teamWins'] as const;
const missionSchema = z.object({ counts: z.enum(MISSION_COUNTS), goal: z.number().int().min(1).max(1000) });
export type MissionRule = z.infer<typeof missionSchema>;
const missionList = z.array(missionSchema).min(1).max(20);

const webLink = z.string().trim().max(500).regex(/^(https:\/\/\S+)?$/, 'A link starts with https://').default('');

const starPackSchema = z.object({
  stars: z.number().int().min(1).max(10_000_000),
  /** Written as Players should read it, such as "5 USD". */
  price: z.string().trim().min(1).max(30),
  url: webLink,
});
export type StarPack = z.infer<typeof starPackSchema>;

export const settingsSchema = z.object({
  ...numbers,
  /** Link the Join button opens. Empty means it is built from the server's own join code. */
  joinUrl: z.string().max(500).default(''),
  /** Invite of the Discord server. Empty means the one the backend was started with. */
  discordUrl: webLink,
  hub: positionSchema.nullable().default(null),
  /** Time to let a teleport land before the fight goes live. */
  settleSeconds: z.number().min(0).max(10).default(1.5),
  /** null until an admin has run the check. */
  multiTarget: z.boolean().nullable().default(null),
  /** Width of the whole map in the units ER:LC reports positions in. */
  mapSize: z.number().positive().default(5355),
  /** How old reported positions can be. Measured by the teleport check. */
  positionLagMs: z.number().min(1_000).max(30_000).default(3_000),
  voiceFullDistance: z.number().positive().default(45),
  voiceEnterDistance: z.number().positive().default(110),
  voiceLeaveDistance: z.number().positive().default(160),
  queueOpen: z.boolean().default(true),
  rankedOpen: z.boolean().default(true),
  challengesOpen: z.boolean().default(true),
  clansOpen: z.boolean().default(true),
  requireApp: z.boolean().default(false),
  shopOpen: z.boolean().default(true),
  /** When the sale ends. null keeps it until somebody ends it. */
  saleUntil: z.number().int().nullable().default(null),
  /** Where Hard Stars are sold for money. HARDPVP itself never takes a payment. */
  storeUrl: webLink,
  packs: z.array(starPackSchema).max(12).default([]),
  /** Cosmetics with another price than their own or a last day of sale. A price of 0 takes one off sale. */
  cosmetics: z
    .record(z.string().max(40), z.object({ price: z.number().int().min(0).max(10_000_000), until: z.number().int().nullable() }))
    .refine((all) => Object.keys(all).length <= 500)
    .default({}),
  /** Nothing is lost in Bronze. */
  bronzeSafe: z.boolean().default(true),
  /** Every week has one Mission from each list. */
  missions: z.tuple([missionList, missionList, missionList]).default([
    [
      { counts: 'matches', goal: 5 },
      { counts: 'matches', goal: 8 },
      { counts: 'rounds', goal: 15 },
    ],
    [
      { counts: 'kills', goal: 25 },
      { counts: 'kills', goal: 40 },
      { counts: 'wins', goal: 5 },
    ],
    [
      { counts: 'rankedWins', goal: 5 },
      { counts: 'teamWins', goal: 3 },
      { counts: 'wins', goal: 10 },
    ],
  ]),
});
export type Settings = z.infer<typeof settingsSchema>;
const OTHER_STARS = ['shopOpen', 'saleUntil', 'storeUrl', 'packs', 'cosmetics'] as const satisfies (keyof Settings)[];
export type StarSetting = keyof typeof STAR_NUMBERS | (typeof OTHER_STARS)[number];
export const STAR_SETTINGS = [...Object.keys(STAR_NUMBERS), ...OTHER_STARS] as StarSetting[];
export const defaultSettings = (): Settings => settingsSchema.parse({});

/**
 * The rules in force. The backend fills them from the database and the app from what the backend sends, so the
 * same code works out Ranks, Missions and Badges in both. Read them when needed and never keep a copy.
 */
export const rules: Settings = defaultSettings();
export const setRules = (next: Partial<Settings>): void => void Object.assign(rules, next);

/** What the app needs to explain the rules to Players. The rest, such as what looks suspicious, stays with staff. */
const PUBLIC = [
  'placementMatches', 'barsBronze', 'barsSilver', 'barsGold', 'barsPlatinum', 'barsDiamond', 'barsMaster', 'hardinetSlots',
  'bronzeSafe', 'boardKills',
  'badgeWins1', 'badgeWins2', 'badgeKills1', 'badgeKills2', 'badgeStreak1', 'badgeStreak2', 'badgeWeeks',
  'bestWeekMatches',
  'clanSize', 'clanWin', 'clanWinOverClan', 'clanWarWin', 'clanWarAgainDays', 'clanWarHours', 'clansOpen',
  ...STAR_SETTINGS.filter((key): key is Exclude<StarSetting, 'starsStaffLimit' | 'bannersMb'> => key !== 'starsStaffLimit' && key !== 'bannersMb'),
] as const satisfies (keyof Settings)[];
export type PublicRules = Pick<Settings, (typeof PUBLIC)[number]>;
export const publicRules = (settings: Settings): PublicRules =>
  Object.fromEntries(PUBLIC.map((key) => [key, settings[key]])) as unknown as PublicRules;

export const arenaInputSchema = z.object({
  name: z.string().trim().min(2).max(40),
  imageUrl: z.string().trim().max(500).default(''),
  modes: z.array(z.enum(['1v1', '2v2', '3v3'])).min(1),
  enabled: z.boolean().default(true),
  /** Up to three Spawn Slots per team. The first one is used when the whole team is moved at once. */
  spawns: z.tuple([z.array(positionSchema).max(3), z.array(positionSchema).max(3)]),
  /** How far from the middle of the Arena a player can be before counting as gone. */
  radius: z.number().min(20).max(2000).default(200),
});
export type ArenaInput = z.infer<typeof arenaInputSchema>;
export interface Arena extends ArenaInput {
  id: string;
}

export const IMPORTANCE = ['low', 'normal', 'high', 'featured'] as const;
export type Importance = (typeof IMPORTANCE)[number];

export const eventInputSchema = z.object({
  title: z.string().trim().min(3).max(60),
  description: z.string().trim().max(600).default(''),
  mode: z.enum(['1v1', '2v2', '3v3']),
  startsAt: z.number().int(),
  published: z.boolean().default(false),
  /** Teams sign up in the app and play a knockout. Without it an Event is only a date. */
  signUp: z.boolean().default(false),
  maxTeams: z.number().int().min(2).max(32).default(16),
  prize: z.string().trim().max(120).default(''),
  /** Hard Stars for each Player of the Team that wins. */
  prizeStars: z.number().int().min(0).max(100_000).default(0),
  /** A Featured Event is pinned above all others. */
  importance: z.enum(IMPORTANCE).default('normal'),
  imageUrl: webLink,
  /** Empty means the color of HARDPVP. */
  color: z.string().regex(/^(#[0-9a-f]{6})?$/i, 'A color looks like #ff3b3b').default(''),
  /** Checked for every Player of a Team at sign-up. With either one, a Player without a Rank cannot sign up. */
  minRank: z.enum(LEVELS).nullable().default(null),
  maxRank: z.enum(LEVELS).nullable().default(null),
});
export type EventInput = z.infer<typeof eventInputSchema>;

export interface EventTeam {
  id: string;
  name: string;
  players: { id: string; name: string; avatarUrl: string }[];
}
export interface CommunityEvent extends EventInput {
  id: string;
  teams: EventTeam[];
  /** null until staff start the Event. */
  bracket: Bracket | null;
  /** The Match each open place in the bracket is being played in, as `round:index`. */
  playing: Record<string, string>;
}

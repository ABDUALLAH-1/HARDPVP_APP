import { z } from 'zod';

/**
 * Every page of staff work and what can be done on it. The first right of a page opens the page, so every other
 * right of that page brings it along.
 */
export const RIGHT_PAGES = {
  live: ['live', 'heal', 'teleport', 'kick', 'replayRound', 'voidMatch', 'awardRound', 'decideMatch', 'announce', 'command'],
  players: [
    'players', 'discord', 'addNote', 'deleteNote', 'warn', 'removeWarning', 'ban', 'unban', 'clearPenalty',
    'setRank', 'adjustStats', 'changeNumber', 'linkRoblox', 'linkByName', 'unlinkRoblox', 'giveStars', 'giveCosmetics', 'removeBanner',
    'punishMany', 'bolo', 'teamBan', 'undoPunishment',
  ],
  reports: ['reports', 'closeReport', 'appeals', 'closeAppeal'],
  events: ['events', 'saveEvent', 'deleteEvent', 'startEvent', 'removeTeam', 'playEventMatch', 'decideEventMatch'],
  clans: ['clans', 'deleteClan'],
  shop: ['shop', 'saveShop'],
  team: ['team', 'manageShifts', 'decideLeave', 'infract', 'promote', 'deleteFeedback'],
  log: ['log', 'audit', 'activity', 'rollback'],
  maps: ['maps', 'saveArena', 'deleteArena', 'saveZone'],
  rules: ['settings'],
  check: ['teleportCheck'],
} as const;
export type RightPage = keyof typeof RIGHT_PAGES;
export type Right = (typeof RIGHT_PAGES)[RightPage][number];
export const RIGHTS = Object.values(RIGHT_PAGES).flat() as readonly Right[];

/** What someone may do on the staff pages. Only owners have `owner`, which no Discord role can give. */
export type Access = readonly (Right | 'owner')[];
export const OWNER_ACCESS: Access = ['owner', ...RIGHTS];

/** Adds the pages the rights belong to, drops doubles and keeps one order. */
export function withPages(rights: readonly Right[]): Right[] {
  return Object.values(RIGHT_PAGES).flatMap(([page, ...rest]: readonly Right[]) => {
    const own = rest.filter((right) => rights.includes(right));
    return own.length > 0 || rights.includes(page!) ? [page!, ...own] : [];
  });
}

const HELPER: Right[] = ['live', 'players', 'addNote', 'reports', 'events', 'clans', 'team'];
const MODERATOR: Right[] = [
  ...HELPER, 'discord', 'heal', 'teleport', 'kick', 'replayRound', 'voidMatch', 'warn', 'removeWarning', 'clearPenalty',
  'closeReport', 'appeals', 'removeBanner', 'removeTeam', 'playEventMatch', 'log', 'teamBan', 'undoPunishment',
];
const ONLY_BY_HAND: readonly Right[] = ['setRank', 'adjustStats', 'changeNumber', 'linkByName', 'unlinkRoblox', 'giveStars', 'giveCosmetics', 'shop', 'saveShop', 'infract', 'promote', 'deleteFeedback', 'rollback'];
/** Starting points for a Discord role. Every right can still be changed afterwards. */
export const ACCESS_PRESETS = {
  helper: withPages(HELPER),
  moderator: withPages(MODERATOR),
  admin: withPages(RIGHTS.filter((right) => !ONLY_BY_HAND.includes(right))),
} as const satisfies Record<string, readonly Right[]>;
export type AccessPreset = keyof typeof ACCESS_PRESETS;

const discordId = z.string().regex(/^\d{5,25}$/);
/** What each Discord role may do, by the ID of the role. */
export const accessRulesSchema = z
  .record(discordId, z.array(z.enum(RIGHTS)).transform(withPages))
  .refine((rules) => Object.keys(rules).length <= 100);
export type AccessRules = z.output<typeof accessRulesSchema>;

export interface DiscordRole {
  id: string;
  name: string;
  color: string;
}
/** The role everyone sees next to somebody who is staff: their highest Discord role with Staff Access. Without a name it is an owner who has none. */
export interface StaffRole {
  name: string | null;
  color: string;
}
/** What RockHard Bot says about the Discord server. `members` holds only those with a role somebody asked about, and `names` what they are called there. */
export const discordRolesSchema = z.object({
  roles: z.array(z.object({ id: discordId, name: z.string().max(100), color: z.string().max(20) })).max(1_000),
  members: z.record(discordId, z.array(discordId)),
  names: z.record(discordId, z.string().max(100)).optional(),
});
export type DiscordRoles = z.output<typeof discordRolesSchema>;

export interface StaffMember {
  discordId: string;
  name: string;
  /** null until they signed in to the app. */
  playerId: string | null;
  owner: boolean;
  /** Their roles with access, highest first. */
  roleIds: string[];
}
export interface AccessPage {
  /** Highest first. */
  roles: DiscordRole[];
  rules: AccessRules;
  /** Everyone with access, owners first and then by their highest role. */
  people: StaffMember[];
  /** RockHard Bot has said lately who has which role. Without it only owners get in. */
  connected: boolean;
}

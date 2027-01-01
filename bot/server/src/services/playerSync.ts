import { GAME_LEVELS, levelIndex } from '@rockhard/shared';
import { PermissionFlagsBits, type Client, type Guild, type GuildMember } from 'discord.js';
import type { GuildConfigDoc } from '../db/models/GuildConfig.js';
import { defaultSections } from '../db/models/GuildConfig.js';
import { PlayerRecordModel, type PlayerRecordDoc } from '../db/models/Players.js';
import { tr } from '../i18n/index.js';
import { allMembers } from './allMembers.js';
import { roleBlockReason } from './roleSafety.js';
import { gamePlayers, gameVersion, refreshGame, type Player } from './game.js';
import { getGuildConfig } from './guildConfigCache.js';
import { postAlert } from './securityAlerts.js';

/** Discord allows about one change a second, so a full server is brought up to date over a few rounds. */
const CHANGES_PER_ROUND = 20;
/** Everyone is looked at again this often, for roles and names that were changed by hand. */
const RECHECK_MS = 10 * 60_000;

type Kept = Pick<PlayerRecordDoc, 'linkedRoleId' | 'levelRoleId' | 'bestLevel'>;
type Outcome = 'same' | 'changed' | 'failed';

const isOn = (cfg: GuildConfigDoc) => Boolean(cfg.enabledPlugins?.players || cfg.enabledPlugins?.ranks);

/** The role, if it exists and is safe to give away. */
function giveable(guild: Guild, roleId: string | undefined): string | null {
  const role = roleId ? guild.roles.cache.get(roleId) : undefined;
  return role && !roleBlockReason(guild, role) ? role.id : null;
}

/** What the member should have. A plugin that is off leaves its part the way it is. */
function wanted(member: GuildMember, cfg: GuildConfigDoc, player: Player | undefined, now: Kept): Kept {
  const { players, ranks, enabledPlugins } = cfg;
  const levelRole = player?.level ? ranks.roles[player.level] : undefined;
  return {
    linkedRoleId: enabledPlugins.players ? giveable(member.guild, player && players.linkedRoleId) : now.linkedRoleId,
    levelRoleId: enabledPlugins.ranks ? giveable(member.guild, levelRole) : now.levelRoleId,
    bestLevel: levelIndex(player?.level) > levelIndex(now.bestLevel) ? player!.level : now.bestLevel,
  };
}

/** The longest nickname Discord takes. */
const NICK_MAX = 32;

/** The name a Player should have here. The Roblox name is shortened where it does not fit, never the tag or the ID. */
export function playerName(cfg: GuildConfigDoc, player: Player): string {
  const defaults = defaultSections().players as GuildConfigDoc['players'];
  const { nameFormat, nameFormatNoTag } = { ...defaults, ...cfg.players };
  const format = (player.tag ? nameFormat : nameFormatNoTag)!;
  const fill = (name: string) =>
    format.replace(/\{(tag|name|id)\}/g, (_, key: string) =>
      key === 'name' ? name : key === 'tag' ? (player.tag ?? '') : String(player.number)
    );
  const over = fill(player.robloxName).length - NICK_MAX;
  const name = over > 0 ? player.robloxName.slice(0, Math.max(1, player.robloxName.length - over)) : player.robloxName;
  return fill(name).slice(0, NICK_MAX).trim();
}

/** Somebody who joined this long ago still gets the member role, if the bot was away when they did. */
const NEW_MEMBER_MS = 24 * 60 * 60_000;
/** Members Discord refused to give the role to, and until when they are left alone. */
const refusedRole = new Map<string, number>();

/** Gives the member role to somebody who should have it. It is never taken back. */
export async function giveMemberRole(member: GuildMember, cfg: GuildConfigDoc): Promise<boolean> {
  const { memberRoleId, memberRoleAfterRules = true } = cfg.players;
  if (!cfg.enabledPlugins.players || member.user.bot || (memberRoleAfterRules && member.pending)) return false;
  const roleId = giveable(member.guild, memberRoleId);
  const key = `${member.guild.id}:${member.id}`;
  if (!roleId || member.roles.cache.has(roleId) || (refusedRole.get(key) ?? 0) > Date.now()) return false;
  try {
    await member.roles.add(roleId, tr(cfg, 'HARDPVP app'));
  } catch (err) {
    refusedRole.set(key, Date.now() + RECHECK_MS);
    console.warn(
      `[RockHard Bot] Could not give the member role to ${member.id}:`,
      err instanceof Error ? err.message : err
    );
  }
  return true;
}

/** Catches up on the member role, a few members at a time. */
async function syncMemberRole(guild: Guild): Promise<void> {
  const cfg = await getGuildConfig(guild.id);
  if (!cfg.enabledPlugins.players || !cfg.players.memberRoleId) return;
  await allMembers(guild);
  let left = CHANGES_PER_ROUND;
  for (const member of guild.members.cache.values()) {
    if (left <= 0) return;
    const isNew = Date.now() - (member.joinedTimestamp ?? 0) < NEW_MEMBER_MS;
    if ((cfg.players.memberRoleExisting || isNew) && (await giveMemberRole(member, cfg))) left--;
  }
}

/** Brings one member in line with the game: the Linked role, the role of their Level, and their name. */
async function syncMember(
  member: GuildMember,
  cfg: GuildConfigDoc,
  player: Player | undefined,
  record: PlayerRecordDoc | undefined
): Promise<Outcome> {
  const { guild } = member;
  if (member.user.bot || (!player && !record)) return 'same';
  const now: Kept = record ?? { linkedRoleId: null, levelRoleId: null, bestLevel: null };
  const next = wanted(member, cfg, player, now);

  const give = [
    cfg.enabledPlugins.players ? next.linkedRoleId : null,
    cfg.enabledPlugins.ranks ? next.levelRoleId : null,
  ].filter((id): id is string => Boolean(id && !member.roles.cache.has(id)));
  const kept = [next.linkedRoleId, next.levelRoleId];
  const take = [now.linkedRoleId, now.levelRoleId].filter((id): id is string =>
    Boolean(id && !kept.includes(id) && member.roles.cache.has(id))
  );
  const rename =
    player &&
    cfg.enabledPlugins.players &&
    cfg.players.syncNames &&
    member.displayName !== playerName(cfg, player) &&
    member.manageable &&
    guild.members.me?.permissions.has(PermissionFlagsBits.ManageNicknames);
  const changesDiscord = give.length > 0 || take.length > 0 || Boolean(rename);

  const who = { guildId: guild.id, userId: member.id };
  const save = (kept: Partial<Kept>) => PlayerRecordModel.updateOne(who, { $set: kept }, { upsert: true });
  const reason = tr(cfg, 'HARDPVP app');
  try {
    // The first time a Player is seen says nothing about when they reached their Level.
    if (record && next.bestLevel !== now.bestLevel) {
      await save({ bestLevel: next.bestLevel });
      if (cfg.enabledPlugins.ranks) await announce(member, cfg, next);
    }
    if (take.length > 0) await member.roles.remove(take, reason);
    // Written down before it is given, so no role is ever left behind.
    if (!player && !next.linkedRoleId && !next.levelRoleId) await PlayerRecordModel.deleteOne(who);
    else if (!record || next.linkedRoleId !== now.linkedRoleId || next.levelRoleId !== now.levelRoleId)
      await save(next);
    if (give.length > 0) await member.roles.add(give, reason);
    if (rename) await member.setNickname(playerName(cfg, player), reason);
  } catch (err) {
    console.warn(`[RockHard Bot] Could not update the Player ${member.id}:`, err instanceof Error ? err.message : err);
    return 'failed';
  }
  return changesDiscord ? 'changed' : 'same';
}

async function announce(member: GuildMember, cfg: GuildConfigDoc, { bestLevel }: Kept): Promise<void> {
  const level = GAME_LEVELS[levelIndex(bestLevel)];
  if (!level) return;
  await postAlert(member.guild, cfg.ranks.channelId, {
    title: level.name,
    description: tr(cfg, '<@{user}> reached **{level}**!', { user: member.id, level: level.name }),
    color: level.color,
  });
}

interface Round {
  /** What the server was last brought in line with. */
  settings: string;
  version: string;
  startedAt: number;
  waiting: string[];
  /** Members Discord refused to change, until the next recheck. */
  refused: Set<string>;
}
const rounds = new Map<string, Round>();
let running = false;

async function syncGuild(guild: Guild): Promise<void> {
  const cfg = await getGuildConfig(guild.id);
  const players = gamePlayers();
  if (!players || !isOn(cfg)) return void rounds.delete(guild.id);

  const settings = JSON.stringify([cfg.players, cfg.ranks, cfg.enabledPlugins.players, cfg.enabledPlugins.ranks]);
  const version = gameVersion();
  let round = rounds.get(guild.id);
  const recheck = !round || round.settings !== settings || Date.now() - round.startedAt > RECHECK_MS;
  if (recheck) await allMembers(guild);
  if (!round || recheck || round.version !== version) {
    const recorded = await PlayerRecordModel.find({ guildId: guild.id }).select('userId').lean<PlayerRecordDoc[]>();
    round = {
      settings,
      version,
      startedAt: recheck ? Date.now() : round!.startedAt,
      waiting: [...new Set([...players.keys(), ...recorded.map((r) => r.userId)])],
      refused: recheck ? new Set() : round!.refused,
    };
    rounds.set(guild.id, round);
  }

  const ids = round.waiting.filter((id) => !round.refused.has(id) && guild.members.cache.has(id));
  if (ids.length === 0) return void (round.waiting = []);
  const found = await PlayerRecordModel.find({ guildId: guild.id, userId: { $in: ids } }).lean<PlayerRecordDoc[]>();
  const records = new Map(found.map((r) => [r.userId, r]));
  let left = CHANGES_PER_ROUND;
  while (ids.length > 0 && left > 0) {
    const id = ids.shift()!;
    const member = guild.members.cache.get(id);
    if (!member) continue;
    const outcome = await syncMember(member, cfg, players.get(id), records.get(id));
    if (outcome === 'failed') round.refused.add(id);
    if (outcome !== 'same') left--;
  }
  round.waiting = ids;
}

/** Reads the game and brings the server in line with it. Runs every 15 seconds. */
export async function syncPlayers(client: Client): Promise<void> {
  if (running) return;
  running = true;
  try {
    await refreshGame();
    for (const guild of client.guilds.cache.values()) {
      await syncMemberRole(guild);
      await syncGuild(guild);
    }
  } finally {
    running = false;
  }
}

/** A Player who just joined the server gets their roles and name right away. */
export async function welcomePlayer(member: GuildMember, cfg: GuildConfigDoc): Promise<void> {
  const player = gamePlayers()?.get(member.id);
  if (!player || !isOn(cfg)) return;
  const record = await PlayerRecordModel.findOne({
    guildId: member.guild.id,
    userId: member.id,
  }).lean<PlayerRecordDoc | null>();
  await syncMember(member, cfg, player, record ?? undefined);
}

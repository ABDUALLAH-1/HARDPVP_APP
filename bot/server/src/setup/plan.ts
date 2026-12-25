import { ChannelType, PermissionFlagsBits, type Guild } from 'discord.js';
import type { SetupRecord } from '../db/models/GuildConfig.js';
import { CHANNELS, plainName, ROLES, STAFF, type ChannelKey, type RoleKey } from './blueprint.js';

export interface SetupItem {
  key: RoleKey | ChannelKey;
  kind: 'role' | 'text' | 'voice';
  /** The name it gets when Setup makes it. */
  name: string;
  category?: string;
  /** The one in the server that fits, or null when it is missing. */
  foundId: string | null;
  /** Staff left it out or deleted it since the last Setup, so it is not made again unless they ask. */
  leftOut: boolean;
}

/** For each key: make it, leave it out, or use this channel or role. */
export type SetupChoices = Partial<Record<RoleKey | ChannelKey, string>>;
export const MAKE = 'make';
export const SKIP = 'skip';

const TEXT_TYPES = [ChannelType.GuildText, ChannelType.GuildAnnouncement];

/** Staff roles are only named in the settings. The others are given to people, so they must be safe to give. */
export function isUsableRole(guild: Guild, roleId: string, key: RoleKey): boolean {
  const role = guild.roles.cache.get(roleId);
  if (!role || role.id === guild.id || role.managed) return false;
  if (STAFF.includes(key)) return true;
  const { Administrator, ManageGuild } = PermissionFlagsBits;
  return (
    role.position < (guild.members.me?.roles.highest.position ?? 0) &&
    !role.permissions.any([Administrator, ManageGuild])
  );
}

export function isUsableChannel(guild: Guild, channelId: string, kind: 'text' | 'voice'): boolean {
  const type = guild.channels.cache.get(channelId)?.type;
  if (type === undefined) return false;
  return kind === 'voice' ? type === ChannelType.GuildVoice : (TEXT_TYPES as ChannelType[]).includes(type);
}

/** What Setup would use and what is missing. Changes nothing. */
export function planSetup(guild: Guild, before?: SetupRecord): SetupItem[] {
  const taken = new Set<string>();
  const find = (
    remembered: string | undefined,
    names: string[],
    all: Array<{ id: string; name: string }>,
    usable: (id: string) => boolean
  ) => {
    const wanted = new Set(names.map(plainName));
    const fits = (id: string | undefined): id is string => Boolean(id && !taken.has(id) && usable(id));
    const id = fits(remembered)
      ? remembered
      : (all.find((one) => fits(one.id) && wanted.has(plainName(one.name)))?.id ?? null);
    if (id) taken.add(id);
    return id;
  };

  const leftOut = (key: string, foundId: string | null) =>
    !foundId && Boolean(before?.leftOut.includes(key) || before?.roles[key] || before?.channels[key]);

  const roles = [...guild.roles.cache.values()];
  const channels = [...guild.channels.cache.values()].filter((c) => !c.isThread());
  const items = [
    ...ROLES.map((role) => ({
      key: role.key,
      kind: 'role' as const,
      name: role.name,
      foundId: find(before?.roles[role.key], [role.name, ...role.aliases], roles, (id) =>
        isUsableRole(guild, id, role.key)
      ),
    })),
    ...CHANNELS.map((channel) => {
      const kind = channel.type === ChannelType.GuildVoice ? ('voice' as const) : ('text' as const);
      return {
        key: channel.key,
        kind,
        name: channel.name,
        category: channel.category,
        foundId: find(before?.channels[channel.key], [channel.name, ...channel.aliases], channels, (id) =>
          isUsableChannel(guild, id, kind)
        ),
      };
    }),
  ];
  return items.map((item) => ({ ...item, leftOut: leftOut(item.key, item.foundId) }));
}

/** The first thing wrong with what staff picked, or null. */
export function choiceProblem(guild: Guild, choices: SetupChoices): string | null {
  const items = planSetup(guild);
  const used = new Set<string>();
  for (const [key, choice] of Object.entries(choices)) {
    const item = items.find((i) => i.key === key);
    if (!item) return 'This list has changed. Reload the page and try again.';
    if (choice === MAKE || choice === SKIP) continue;
    const usable =
      item.kind === 'role'
        ? isUsableRole(guild, choice, item.key as RoleKey)
        : isUsableChannel(guild, choice, item.kind);
    if (!usable) return 'One of the picked channels or roles cannot be used. Pick another one.';
    if (used.has(choice)) return 'The same channel or role is picked twice.';
    used.add(choice);
  }
  return null;
}

/** New staff roles go right below the higher staff role, or above the lower one, or to the top. From the bottom up. */
export function orderStaff(today: string[], staff: string[], made: Set<string>): string[] {
  const order = today.filter((id) => !made.has(id));
  staff.forEach((id, i) => {
    if (!made.has(id)) return;
    const higher = staff.slice(0, i).findLast((other) => order.includes(other));
    const lower = staff.slice(i + 1).find((other) => order.includes(other));
    const at = higher ? order.indexOf(higher) : lower ? order.indexOf(lower) + 1 : order.length;
    order.splice(at, 0, id);
  });
  return order;
}

import { ChannelType, OverwriteType, PermissionFlagsBits as P, type Guild, type OverwriteData } from 'discord.js';
import { postJoinPrompt } from '../bot/plugins/joinVerification.js';
import { postTicketPanel } from '../bot/plugins/tickets.js';
import { loadEnv } from '../config/env.js';
import { SavedMessageModel } from '../db/models/Automation.js';
import { FormModel } from '../db/models/Community.js';
import type { GuildConfigDoc, SetupRecord } from '../db/models/GuildConfig.js';
import { tr } from '../i18n/index.js';
import { getGuildConfig, updateGuildConfig } from '../services/guildConfigCache.js';
import { publishSavedMessage } from '../services/savedMessages.js';
import {
  CATEGORIES,
  CHANNELS,
  ROLES,
  type Access,
  type CategoryKey,
  type ChannelKey,
  type RoleKey,
} from './blueprint.js';
import { MAKE, orderStaff, SKIP, type SetupChoices } from './plan.js';
import { setupMessages, staffForm } from './texts.js';
import { wireSettings, type SetupIds } from './wire.js';

export interface SetupJob {
  state: 'running' | 'done';
  done: number;
  total: number;
  /** Names of things Discord refused. */
  failed: string[];
}

const jobs = new Map<string, SetupJob>();
export const getSetupJob = (guildId: string): SetupJob | null => jobs.get(guildId) ?? null;

const STAFF: RoleKey[] = ['owner', 'admin', 'moderator', 'helper'];
const MAY_SEE: Partial<Record<Access, RoleKey[]>> = {
  staff: STAFF,
  moderators: ['owner', 'admin', 'moderator'],
  admins: ['owner', 'admin'],
};
const SEE = [P.ViewChannel, P.ReadMessageHistory, P.Connect];
const WRITE = [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads, P.SendMessagesInThreads];

/** Who may see and write in a new channel. Only channels Setup makes get these; existing ones keep theirs. */
export function accessRules(
  access: Access,
  everyoneId: string,
  botId: string,
  roles: SetupIds['roles']
): OverwriteData[] {
  const role = (id: string, allow: bigint[], deny: bigint[] = []): OverwriteData => ({
    id,
    type: OverwriteType.Role,
    allow,
    deny,
  });
  const forRoles = (keys: RoleKey[], allow: bigint[]) =>
    keys.flatMap((key) => (roles[key] ? role(roles[key], allow) : []));
  const bot: OverwriteData = {
    id: botId,
    type: OverwriteType.Member,
    allow: [...SEE, ...WRITE, P.EmbedLinks, P.AttachFiles, P.ManageMessages],
  };

  const hidden = MAY_SEE[access];
  if (hidden) return [role(everyoneId, [], [P.ViewChannel]), ...forRoles(hidden, [...SEE, ...WRITE]), bot];

  const readOnly = access !== 'members';
  const quiet = readOnly ? WRITE : [];
  const writers = readOnly ? forRoles(['owner', 'admin'], [...SEE, ...WRITE]) : [];
  // Without a Member role there is nothing to wait for, so everyone sees the channel.
  if (access === 'everyone-read' || !roles.member) return [role(everyoneId, SEE, quiet), ...writers, bot];
  return [
    role(everyoneId, [], [P.ViewChannel]),
    role(roles.member, readOnly ? SEE : [...SEE, ...WRITE], quiet),
    ...(readOnly ? writers : forRoles(STAFF, [...SEE, ...WRITE])),
    bot,
  ];
}

/** How many steps are known before it starts. Giving the Member role adds the members to it later. */
const stepsOf = (choices: SetupChoices) => Object.values(choices).filter((c) => c === MAKE).length + 5;

async function run(
  guild: Guild,
  cfg: GuildConfigDoc,
  choices: SetupChoices,
  giveMemberRole: boolean,
  job: SetupJob
): Promise<void> {
  const reason = 'Setup';
  const step = async (name: string, work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (err) {
      console.warn(`[RockHard Bot] Setup: "${name}" failed:`, err instanceof Error ? err.message : err);
      if (job.failed.length < 50) job.failed.push(name);
    }
    job.done++;
  };
  const picked = (key: RoleKey | ChannelKey) => {
    const choice = choices[key];
    return choice && choice !== MAKE && choice !== SKIP ? choice : undefined;
  };

  // Roles first: the channels name them in their permissions.
  const roles: SetupIds['roles'] = {};
  const madeRoles = new Set<string>();
  for (const { key, name, color, hoist, permissions } of ROLES) {
    const existing = picked(key);
    if (existing) roles[key] = existing;
    if (choices[key] !== MAKE) continue;
    await step(`@${name}`, async () => {
      const role = await guild.roles.create({ name, color, hoist, permissions, reason });
      roles[key] = role.id;
      madeRoles.add(role.id);
    });
  }
  await step(tr(cfg, 'Role order'), async () => {
    const staff = STAFF.flatMap((key) => roles[key] ?? []);
    const newStaff = new Set(staff.filter((id) => madeRoles.has(id)));
    if (newStaff.size === 0) return;
    const botTop = guild.members.me?.roles.highest.position ?? 0;
    const today = [...guild.roles.cache.values()]
      .filter((r) => r.id !== guild.id && r.position < botTop)
      .sort((a, b) => a.position - b.position)
      .map((r) => r.id);
    const order = orderStaff(today, staff, newStaff);
    await guild.roles.setPositions(order.map((role, i) => ({ role, position: i + 1 })));
  });

  const channels: SetupIds['channels'] = {};
  const madeChannels = new Set<string>();
  const categories = new Map<CategoryKey, string>();
  const categoryFor = async (key: CategoryKey): Promise<string> => {
    const known = categories.get(key);
    if (known) return known;
    const { name } = CATEGORIES.find((c) => c.key === key)!;
    // Running Setup again puts new channels next to the ones it made before.
    const neighbour = CHANNELS.filter((c) => c.category === key).flatMap((c) => cfg.setup?.channels[c.key] ?? []);
    const parentId = neighbour.map((id) => guild.channels.cache.get(id)?.parentId).find(Boolean);
    const id = parentId ?? (await guild.channels.create({ name, type: ChannelType.GuildCategory, reason })).id;
    categories.set(key, id);
    return id;
  };
  for (const { key, name, category, access, type } of CHANNELS) {
    const existing = picked(key);
    if (existing) channels[key] = existing;
    if (choices[key] !== MAKE) continue;
    await step(name, async () => {
      const channel = await guild.channels.create({
        name,
        type,
        parent: await categoryFor(category),
        permissionOverwrites: accessRules(access, guild.id, guild.client.user.id, roles),
        reason,
      });
      channels[key] = channel.id;
      madeChannels.add(channel.id);
    });
  }

  const helpCategoryId = guild.channels.cache.get(channels.support ?? '')?.parentId ?? null;
  const posted: SetupRecord['posted'] = { ...cfg.setup?.posted };
  const leftOut = Object.keys(choices).filter((key) => choices[key as ChannelKey] === SKIP);
  let current = cfg;
  const remember = async () => {
    const record = { channels, roles, leftOut, helpCategoryId, posted, ranAt: new Date() } as SetupRecord;
    current = await updateGuildConfig(guild.id, { $set: { setup: record } });
  };
  await step(tr(cfg, 'RockHard Bot settings'), async () => {
    // Read again: staff may have saved something while the channels were being made.
    const now = await getGuildConfig(guild.id);
    const wired = wireSettings(now, { channels, roles, helpCategoryId });
    const changed = Object.entries(wired).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(now[key as keyof GuildConfigDoc])
    );
    if (changed.length > 0) await updateGuildConfig(guild.id, { $set: Object.fromEntries(changed) });
    await remember();
  });

  await step(tr(cfg, 'Staff application form'), async () => {
    if (posted.form && (await FormModel.exists({ _id: posted.form, guildId: guild.id }))) return;
    const reviewers = (['owner', 'admin'] as const).flatMap((key) => roles[key] ?? []);
    const form = await FormModel.create({ ...staffForm(channels.applications ?? null, reviewers), guildId: guild.id });
    posted.form = String(form._id);
  });

  await step(tr(cfg, 'Rules and guides'), async () => {
    for (const { channel: key, name, payload } of setupMessages(loadEnv().publicUrl, (k) => channels[k])) {
      const channel = guild.channels.cache.get(channels[key] ?? '');
      // A channel that already has messages has its own rules or guide in it.
      if (posted[key] || !channel?.isTextBased() || (!madeChannels.has(channel.id) && channel.lastMessageId)) continue;
      const doc =
        (await SavedMessageModel.findOne({ guildId: guild.id, name })) ??
        (await SavedMessageModel.create({ guildId: guild.id, name, channelId: channel.id, payload }));
      const sent = await publishSavedMessage(guild, doc);
      if (sent) posted[key] = sent.messageId;
    }
  });

  await step(tr(cfg, 'Buttons for new members and tickets'), async () => {
    const { joinVerification, tickets } = current;
    const door = guild.channels.cache.get(joinVerification.channelId ?? '');
    if (!posted.door && door?.isTextBased() && guild.roles.cache.has(joinVerification.verifiedRoleId ?? '')) {
      await postJoinPrompt(guild, door as Parameters<typeof postJoinPrompt>[1], current);
      posted.door = door.id;
    }
    const panel = tickets.panels.find((p) => p.id === 'main');
    const desk = guild.channels.cache.get(panel?.channelId ?? '');
    if (panel && !current.ticketPanelPosts?.main && desk?.isTextBased()) {
      await postTicketPanel(guild, desk as Parameters<typeof postTicketPanel>[1], current, panel);
    }
  });
  await remember();

  const memberRole = roles.member;
  if (!giveMemberRole || !memberRole) return;
  const members = [...(await guild.members.fetch()).values()].filter(
    (m) => !m.user.bot && !m.roles.cache.has(memberRole)
  );
  job.total += members.length;
  // Discord allows about one role a second, and discord.js waits for it.
  for (const member of members) {
    await step(member.user.username, () => member.roles.add(memberRole, reason));
  }
}

/** Starts Setup. It runs on its own, because making everything takes a while. Null when it is already running. */
export async function startSetup(
  guild: Guild,
  choices: SetupChoices,
  giveMemberRole: boolean
): Promise<SetupJob | null> {
  if (jobs.get(guild.id)?.state === 'running') return null;
  const job: SetupJob = { state: 'running', done: 0, total: stepsOf(choices), failed: [] };
  jobs.set(guild.id, job);
  try {
    const cfg = await getGuildConfig(guild.id);
    void run(guild, cfg, choices, giveMemberRole, job)
      .catch((err) => {
        console.error('[RockHard Bot] Setup stopped:', err);
        job.failed.push('Setup');
      })
      .finally(() => {
        job.state = 'done';
      });
    return job;
  } catch (err) {
    jobs.delete(guild.id);
    throw err;
  }
}

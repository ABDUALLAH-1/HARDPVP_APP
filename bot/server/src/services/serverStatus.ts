import { DM_KINDS, type DmKind } from '@rockhard/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  StringSelectMenuBuilder,
  type Client,
  type Guild,
  type GuildMember,
  type MessageComponentInteraction,
  type ModalSubmitInteraction,
} from 'discord.js';
import { buildBotEmbed, isMemberAdmin } from '../bot/commands/helpers.js';
import { StatusStateModel, SubscriptionModel, type StatusStateDoc } from '../db/models/Community.js';
import { defaultSections, type GuildConfigDoc } from '../db/models/GuildConfig.js';
import { tr, type BotText } from '../i18n/index.js';
import { gameStatus, type ServerState } from './game.js';
import { getGuildConfig } from './guildConfigCache.js';

/** Discord takes a bot that sends many DMs at once for spam, so a few go out with each round. */
const DMS_PER_ROUND = 10;

export type SessionAction = 'vote' | 'start' | 'end';

const KIND_NAMES: Record<DmKind, BotText> = {
  queue1v1: 'Somebody is waiting for a 1v1',
  queue2v2: 'Somebody is waiting for a 2v2',
  queue3v3: 'Somebody is waiting for a 3v3',
  players: 'The server is getting busy',
  session: 'A session starts',
  event: 'A new Event',
};

const settingsOf = (cfg: GuildConfigDoc) => ({
  ...(defaultSections().status as GuildConfigDoc['status']),
  ...cfg.status,
});

/** The owners' words, or the bot's own. */
const own = (cfg: GuildConfigDoc, text: string, fallback: BotText, vars?: Record<string, string | number>) =>
  text ? text.replace(/\{(\w+)\}/g, (all, key: string) => String(vars?.[key] ?? all)) : tr(cfg, fallback, vars);

const stateOf = async (guildId: string): Promise<StatusStateDoc> =>
  (await StatusStateModel.findOne({ guildId }).lean<StatusStateDoc | null>()) ?? {
    guildId,
    channelId: null,
    messageId: null,
    sessionOn: false,
    vote: null,
  };
const saveState = (guildId: string, set: Partial<StatusStateDoc>) =>
  StatusStateModel.updateOne({ guildId }, { $set: set }, { upsert: true });

// ------------------------------------------------------------ the message

export function statusMessage(cfg: GuildConfigDoc, game: ServerState | null, state: StatusStateDoc) {
  const status = settingsOf(cfg);
  const reachable = game && (game.state === 'online' || game.state === 'empty');
  const closed = game?.serverOpen === false;
  const lines = [
    closed
      ? tr(cfg, 'The server is closed right now. Nobody can join until it opens again.')
      : own(cfg, status.text, 'The server is open all day. Press **Quick Join** and come in.'),
  ];
  const add = (label: BotText, value: string | number) => lines.push(`**${tr(cfg, label)}:** ${value}`);
  if (!reachable) lines.push(tr(cfg, 'The game server cannot be reached right now.'));
  else {
    if (status.showSession) add('Session', tr(cfg, state.sessionOn ? 'Running' : 'Not running'));
    if (status.showServer) {
      add('Server', game.name);
      if (game.code) add('Code', `\`${game.code}\``);
    }
    if (status.showPlayers) {
      add('Players', game.maxPlayers ? `${game.players}/${game.maxPlayers}` : game.players);
      if (game.waiting > 0) add('Waiting to get in', game.waiting);
    }
    if (status.showMatches) add('Matches running', game.liveMatches);
    if (status.showSearching) {
      if (!game.queueOpen) add('Queue', tr(cfg, 'Closed'));
      else {
        const waiting = searchingByMode(game);
        add(
          'Searching',
          Object.entries(waiting)
            .map(([mode, n]) => `${mode}: ${n}`)
            .join(' · ') || 0
        );
      }
    }
  }
  if (state.vote)
    lines.push(
      own(cfg, status.voteText, 'A vote for a session is open: **{votes}** of {needed}. It ends {ends}.', {
        votes: state.vote.voters.length,
        needed: status.votesNeeded,
        ends: `<t:${Math.floor(state.vote.endsAt / 1000)}:R>`,
      })
    );

  const embed = buildBotEmbed(own(cfg, status.title, 'Sessions'), lines.join('\n'), status.color);
  // A new time would make every round look like a change.
  embed.setTimestamp(null);
  if (status.thumbnailUrl) embed.setThumbnail(status.thumbnailUrl);
  if (status.imageUrl) embed.setImage(status.imageUrl);

  const buttons: ButtonBuilder[] = [];
  if (game?.joinUrl && !closed)
    buttons.push(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setURL(game.joinUrl)
        .setLabel(own(cfg, status.joinLabel, 'Quick Join'))
    );
  if (status.dmKinds.length > 0)
    buttons.push(
      new ButtonBuilder()
        .setCustomId('st:notify')
        .setStyle(ButtonStyle.Secondary)
        .setLabel(own(cfg, status.notifyLabel, 'Notify me'))
    );
  if (state.vote)
    buttons.push(
      new ButtonBuilder()
        .setCustomId('st:vote')
        .setStyle(ButtonStyle.Success)
        .setLabel(own(cfg, status.voteLabel, 'Vote'))
    );
  return {
    embeds: [embed],
    components: buttons.length > 0 ? [new ActionRowBuilder<ButtonBuilder>().addComponents(buttons)] : [],
    allowedMentions: { parse: [] },
  };
}

const searchingByMode = (game: ServerState): Record<string, number> => {
  const all: Record<string, number> = {};
  for (const { mode, players } of game.searching) if (players > 0) all[mode] = (all[mode] ?? 0) + players;
  return all;
};

/** What each message says now, so that it is edited only when that changes. */
const shown = new Map<string, string>();

async function show(guild: Guild, cfg: GuildConfigDoc, game: ServerState | null): Promise<void> {
  const { channelId } = settingsOf(cfg);
  if (!channelId) return;
  const channel = guild.channels.cache.get(channelId);
  if (!channel?.isSendable()) return;
  const state = await stateOf(guild.id);
  const message = statusMessage(cfg, game, state);
  const key = JSON.stringify(message);
  if (state.channelId === channelId && state.messageId) {
    if (shown.get(guild.id) === key) return;
    const found = await channel.messages.fetch(state.messageId).catch(() => null);
    if (found) {
      await found.edit(message);
      shown.set(guild.id, key);
      return;
    }
  }
  const sent = await channel.send(message);
  shown.set(guild.id, key);
  await saveState(guild.id, { channelId, messageId: sent.id });
}

const refresh = async (guild: Guild, cfg: GuildConfigDoc) => show(guild, cfg, await gameStatus());

// ------------------------------------------------------------ notifications

/** DMs that wait to be sent. */
let outbox: Array<{ guild: Guild; userId: string; kind: DmKind; detail: string }> = [];

/** Puts everyone who asked for this, and was not told lately, in line for a DM. */
export async function notify(guild: Guild, cfg: GuildConfigDoc, kind: DmKind, detail = ''): Promise<void> {
  const { dmKinds, dmCooldownMinutes } = settingsOf(cfg);
  if (!dmKinds.includes(kind)) return;
  const since = Date.now() - dmCooldownMinutes * 60_000;
  const wanted = await SubscriptionModel.find({ guildId: guild.id, kinds: kind }).lean();
  for (const { userId, sentAt } of wanted) {
    if ((sentAt?.[kind] ?? 0) > since) continue;
    if (outbox.some((d) => d.userId === userId && d.kind === kind && d.guild.id === guild.id)) continue;
    outbox.push({ guild, userId, kind, detail });
  }
}

async function sendDms(): Promise<void> {
  for (const { guild, userId, kind, detail } of outbox.splice(0, DMS_PER_ROUND)) {
    const cfg = await getGuildConfig(guild.id);
    const channelId = settingsOf(cfg).channelId;
    const words = own(
      cfg,
      settingsOf(cfg).dmText,
      '**{what}** {detail}\nTo stop these messages, press **Notify me** in {channel}.',
      {
        what: tr(cfg, KIND_NAMES[kind]),
        detail,
        channel: channelId ? `<#${channelId}>` : guild.name,
      }
    );
    // Written down first: a member is never told twice because saving failed.
    await SubscriptionModel.updateOne({ guildId: guild.id, userId }, { $set: { [`sentAt.${kind}`]: Date.now() } });
    const member = await guild.members.fetch(userId).catch(() => null);
    // Someone who left or closed their DMs is not tried again.
    const sent = await member?.send({ content: words, allowedMentions: { parse: [] } }).catch(() => null);
    if (!sent) await SubscriptionModel.deleteOne({ guildId: guild.id, userId });
  }
}

// ------------------------------------------------------------ the round

interface Seen {
  searching: Record<string, number>;
  players: number;
  events: Set<string>;
}
/** What the last answer said, so that only what is new is told. The first answer after a start tells nothing. */
let seen: Seen | null = null;
let running = false;

export function forgetStatus(): void {
  seen = null;
  outbox = [];
  shown.clear();
}

async function tellNews(guild: Guild, cfg: GuildConfigDoc, game: ServerState, before: Seen): Promise<void> {
  const searching = searchingByMode(game);
  for (const mode of ['1v1', '2v2', '3v3'] as const)
    if (searching[mode] && !before.searching[mode]) await notify(guild, cfg, `queue${mode}`);
  const { playersAt } = settingsOf(cfg);
  if (before.players < playersAt && game.players >= playersAt) await notify(guild, cfg, 'players', `(${game.players})`);
  for (const event of game.events) if (!before.events.has(event.id)) await notify(guild, cfg, 'event', event.title);
}

/** Runs with every round of the scheduler: the message, votes that ran out, and notifications. */
export async function updateStatus(client: Client): Promise<void> {
  if (running) return;
  running = true;
  try {
    const game = await gameStatus();
    const before = seen;
    for (const guild of client.guilds.cache.values()) {
      const cfg = await getGuildConfig(guild.id);
      if (!cfg.enabledPlugins.status) continue;
      const { vote } = await stateOf(guild.id);
      if (vote && vote.endsAt <= Date.now()) await saveState(guild.id, { vote: null });
      if (game && before) await tellNews(guild, cfg, game, before);
      await show(guild, cfg, game);
    }
    if (game)
      seen = {
        searching: searchingByMode(game),
        players: game.players,
        // Events that were seen stay seen, so one that is hidden and shown again is not news.
        events: new Set([...(before?.events ?? []), ...game.events.map((e) => e.id)]),
      };
    await sendDms();
  } finally {
    running = false;
  }
}

// ------------------------------------------------------------ sessions

const isStaff = (member: GuildMember, roles: string[]) =>
  isMemberAdmin(member) || roles.some((id) => member.roles.cache.has(id));

async function announce(guild: Guild, cfg: GuildConfigDoc, text: string, voters: string[] = []): Promise<void> {
  const status = settingsOf(cfg);
  const channelId = status.announceChannelId || status.channelId;
  const channel = channelId ? guild.channels.cache.get(channelId) : undefined;
  if (!channel?.isSendable()) return;
  const roles = status.pingRoleId ? [status.pingRoleId] : [];
  const mentions = [...roles.map((id) => `<@&${id}>`), ...voters.slice(0, 50).map((id) => `<@${id}>`)].join(' ');
  await channel
    .send({
      content: `${text}\n${mentions}`.trim().slice(0, 2000),
      allowedMentions: { roles, users: voters.slice(0, 50) },
    })
    .catch((err: unknown) => console.warn('[RockHard Bot] Could not announce the session:', err));
}

async function startSession(guild: Guild, cfg: GuildConfigDoc, voters: string[]): Promise<void> {
  await announce(guild, cfg, own(cfg, settingsOf(cfg).startText, '**A session starts now.** Come and join.'), voters);
  await notify(guild, cfg, 'session');
}

/** What `/session` does. The answer is said to whoever used it. */
export async function runSession(member: GuildMember, cfg: GuildConfigDoc, action: SessionAction): Promise<string> {
  const status = settingsOf(cfg);
  const { guild } = member;
  if (!cfg.enabledPlugins.status) return tr(cfg, 'Server Status is off in this server.');
  if (!isStaff(member, status.staffRoles)) return tr(cfg, 'Only staff can do this.');
  const state = await stateOf(guild.id);
  let answer: BotText;
  if (action === 'vote') {
    if (!status.channelId) return tr(cfg, 'Pick a channel for the status message on the dashboard first.');
    if (state.sessionOn) return tr(cfg, 'A session is already running.');
    if (state.vote) return tr(cfg, 'A vote is already open.');
    await saveState(guild.id, { vote: { voters: [], endsAt: Date.now() + status.voteMinutes * 60_000 } });
    answer = 'The vote is open on the status message.';
  } else if (action === 'start') {
    if (state.sessionOn) return tr(cfg, 'A session is already running.');
    await saveState(guild.id, { sessionOn: true, vote: null });
    await startSession(guild, cfg, state.vote?.voters ?? []);
    answer = 'The session has started.';
  } else {
    if (!state.sessionOn && !state.vote) return tr(cfg, 'There is no session or vote to end.');
    await saveState(guild.id, { sessionOn: false, vote: null });
    if (state.sessionOn)
      await announce(guild, cfg, own(cfg, status.endText, 'The session has ended. Thank you for playing.'));
    answer = 'Done.';
  }
  await refresh(guild, cfg);
  return tr(cfg, answer);
}

// ------------------------------------------------------------ buttons

const privately = { flags: MessageFlags.Ephemeral } as const;

async function vote(guild: Guild, cfg: GuildConfigDoc, userId: string): Promise<string> {
  const state = await stateOf(guild.id);
  if (!state.vote || state.vote.endsAt <= Date.now()) return tr(cfg, 'There is no vote open right now.');
  const had = state.vote.voters.includes(userId);
  // One step each, so that two people who press at once both count.
  await StatusStateModel.updateOne(
    { guildId: guild.id, vote: { $ne: null } },
    had ? { $pull: { 'vote.voters': userId } } : { $addToSet: { 'vote.voters': userId } }
  );
  const now = await stateOf(guild.id);
  if (now.vote && now.vote.voters.length >= settingsOf(cfg).votesNeeded) {
    // Only whoever closes the vote starts the session, so it is announced once.
    const closed = await StatusStateModel.updateOne(
      { guildId: guild.id, vote: { $ne: null } },
      { $set: { vote: null, sessionOn: true } }
    );
    if (closed.modifiedCount > 0) await startSession(guild, cfg, now.vote.voters);
  }
  await refresh(guild, cfg);
  return tr(cfg, had ? 'Your vote was taken back.' : 'Your vote is counted.');
}

function kindsMenu(cfg: GuildConfigDoc, mine: DmKind[]) {
  const offered = DM_KINDS.filter((kind) => settingsOf(cfg).dmKinds.includes(kind));
  const menu = new StringSelectMenuBuilder()
    .setCustomId('st:kinds')
    .setPlaceholder(tr(cfg, 'Nothing'))
    .setMinValues(0)
    .setMaxValues(offered.length)
    .addOptions(
      offered.map((kind) => ({ label: tr(cfg, KIND_NAMES[kind]), value: kind, default: mine.includes(kind) }))
    );
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu);
}

export async function handleStatusInteraction(
  interaction: MessageComponentInteraction<'cached'> | ModalSubmitInteraction<'cached'>
): Promise<void> {
  const { guild, member, customId } = interaction;
  const cfg = await getGuildConfig(guild.id);
  if (!cfg.enabledPlugins.status)
    return void (await interaction.reply({ content: tr(cfg, 'Server Status is off in this server.'), ...privately }));
  const who = { guildId: guild.id, userId: member.id };

  if (customId === 'st:vote') {
    await interaction.deferReply(privately);
    return void (await interaction.editReply(await vote(guild, cfg, member.id)));
  }
  if (customId === 'st:notify') {
    if (settingsOf(cfg).dmKinds.length === 0) return;
    const mine = await SubscriptionModel.findOne(who).lean();
    return void (await interaction.reply({
      content: tr(cfg, 'Pick what to be told by DM. Pick nothing to stop.'),
      components: [kindsMenu(cfg, mine?.kinds ?? [])],
      ...privately,
    }));
  }
  if (customId === 'st:kinds' && interaction.isStringSelectMenu()) {
    await interaction.deferUpdate();
    const kinds = DM_KINDS.filter((kind) => interaction.values.includes(kind));
    let content: string;
    if (kinds.length === 0) {
      await SubscriptionModel.deleteOne(who);
      content = tr(cfg, 'You will get no more messages.');
    } else {
      // Tried now, so that closed DMs are said at once and not found out later.
      const sent = await member
        .send(tr(cfg, 'You will be told here. Press **Notify me** again to change it.'))
        .catch(() => null);
      if (sent) await SubscriptionModel.updateOne(who, { $set: { kinds } }, { upsert: true });
      content = tr(
        cfg,
        sent
          ? 'Saved. A test message is in your DMs.'
          : 'Your DMs are closed. Allow them for this server and try again.'
      );
    }
    await interaction.editReply({ content, components: [] });
  }
}

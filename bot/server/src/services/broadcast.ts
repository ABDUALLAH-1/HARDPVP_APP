import { BROADCAST_AUDIENCES, type BroadcastAudience, type BroadcastConfig } from '@rockhard/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  GatewayIntentBits,
  MessageFlags,
  ModalBuilder,
  RESTJSONErrorCodes,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type Client,
  type Guild,
  type GuildMember,
  type MessageComponentInteraction,
  type ModalSubmitInteraction,
} from 'discord.js';
import { buildBotEmbed, isMemberAdmin } from '../bot/commands/helpers.js';
import { BroadcastOptOutModel, BroadcastModel, type BroadcastDoc } from '../db/models/Community.js';
import { defaultSections, type GuildConfigDoc } from '../db/models/GuildConfig.js';
import { tr, type BotText } from '../i18n/index.js';
import { allMembers } from './allMembers.js';
import { getGuildConfig } from './guildConfigCache.js';
import { recordUsageLog } from './usageLogService.js';

/** Discord takes a bot that sends many DMs at once for spam, so a few go out with each round. */
const DMS_PER_ROUND = 10;

/** Discord's ways of saying the bot sends too much. Going on would get it quarantined. */
const TOO_MUCH: unknown[] = [
  RESTJSONErrorCodes.OpeningDirectMessagesTooFast,
  20026, // "Your bot has been flagged by the anti-spam system"
];

const AUDIENCE_NAMES: Record<BroadcastAudience, BotText> = {
  all: 'All members',
  online: 'Online members',
  offline: 'Offline members',
};

const privately = { flags: MessageFlags.Ephemeral } as const;

const settingsOf = (cfg: GuildConfigDoc): BroadcastConfig => ({
  ...(defaultSections().broadcast as BroadcastConfig),
  ...cfg.broadcast,
});

const mayUse = (member: GuildMember) => (cfg: GuildConfigDoc) =>
  isMemberAdmin(member) || settingsOf(cfg).staffRoles.some((id) => member.roles.cache.has(id));

/** Why this member may not send, or null. */
function refusal(member: GuildMember, cfg: GuildConfigDoc): string | null {
  if (!cfg.enabledPlugins.broadcast) return tr(cfg, 'Broadcast is off in this server.');
  return mayUse(member)(cfg) ? null : tr(cfg, 'Only staff can do this.');
}

const knowsWhoIsOnline = (guild: Guild) => guild.client.options.intents.has(GatewayIntentBits.GuildPresences);

const button = (customId: string, label: string, style = ButtonStyle.Secondary) =>
  new ButtonBuilder().setCustomId(customId).setLabel(label).setStyle(style);
const row = (...buttons: ButtonBuilder[]) => new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);

// ------------------------------------------------------------ who gets it

/** Everyone in the server who fits the audience, without bots and whoever stopped these messages. */
export async function recipients(guild: Guild, audience: BroadcastAudience): Promise<string[]> {
  const stopped = new Set((await BroadcastOptOutModel.find({ guildId: guild.id }).lean()).map((o) => o.userId));
  await allMembers(guild);
  return [...guild.members.cache.values()]
    .filter((member) => !member.user.bot && !stopped.has(member.id))
    .map((member) => member.id)
    .filter((userId) => {
      if (audience === 'all') return true;
      // Invisible counts as offline: Discord shows them so to everyone.
      const status = guild.presences.cache.get(userId)?.status;
      return (status !== undefined && status !== 'offline' && status !== 'invisible') === (audience === 'online');
    });
}

// ------------------------------------------------------------ what staff see

export async function broadcastPanel(member: GuildMember, cfg: GuildConfigDoc) {
  const no = refusal(member, cfg);
  if (no) return { content: no };
  const { guild } = member;
  const running = await BroadcastModel.findOne({ guildId: guild.id, status: 'sending' }).lean<BroadcastDoc | null>();
  const count = (await recipients(guild, 'all')).length;
  const lines = [tr(cfg, 'Who should get it? It can reach **{count}** members.', { count })];
  if (!knowsWhoIsOnline(guild))
    lines.push(
      tr(
        cfg,
        'To pick online or offline members, turn on **Presence Intent** in the Discord Developer Portal and restart the bot.'
      )
    );
  if (running)
    lines.push(
      tr(cfg, 'A broadcast is being sent: **{sent}** of {total}.', { sent: running.sent, total: running.total })
    );
  const choices = BROADCAST_AUDIENCES.map((audience) =>
    button(`bc:ask:${audience}`, tr(cfg, AUDIENCE_NAMES[audience]), ButtonStyle.Primary).setDisabled(
      Boolean(running) || (audience !== 'all' && !knowsWhoIsOnline(guild))
    )
  );
  if (running) choices.push(button('bc:stop', tr(cfg, 'Stop sending'), ButtonStyle.Danger));
  return { content: lines.join('\n'), components: [row(...choices)] };
}

export async function postStopButton(member: GuildMember, cfg: GuildConfigDoc, channelId: string): Promise<string> {
  const no = refusal(member, cfg);
  if (no) return no;
  const channel = member.guild.channels.cache.get(channelId);
  if (!channel?.isSendable()) return tr(cfg, 'I cannot write in this channel.');
  const settings = settingsOf(cfg);
  const embed = buildBotEmbed(
    settings.title || tr(cfg, 'Announcements by DM'),
    settings.text ||
      tr(cfg, 'The staff send announcements by DM. Press the button to stop them, and again to get them back.'),
    settings.color
  ).setTimestamp(null);
  const toggle = button('bc:toggle', settings.buttonLabel || tr(cfg, 'Stop or get announcements'));
  const sent = await channel
    .send({ embeds: [embed], components: [row(toggle)], allowedMentions: { parse: [] } })
    .catch(() => null);
  return tr(cfg, sent ? 'Done.' : 'I cannot write in this channel.');
}

// ------------------------------------------------------------ the DMs

const dmOf = (cfg: GuildConfigDoc, guild: Guild, text: string) => {
  const footer =
    settingsOf(cfg).footer || tr(cfg, 'From {server}. Press the button to get no more.', { server: guild.name });
  return {
    content: `${text}\n\n-# ${footer}`.slice(0, 2000),
    components: [row(button(`bc:leave:${guild.id}`, tr(cfg, 'Stop these messages')))],
    allowedMentions: { parse: [] },
  };
};

const finish = (id: unknown, status: 'done' | 'stopped') =>
  BroadcastModel.findOneAndUpdate(
    { _id: id, status: 'sending' },
    { $set: { status, pending: [] } },
    { returnDocument: 'after' }
  ).lean<BroadcastDoc | null>();

async function tellAuthor(guild: Guild, authorId: string, words: string): Promise<void> {
  const author = await guild.members.fetch(authorId).catch(() => null);
  await author?.send(words).catch(() => null);
}

const stop = (who: { guildId: string; userId: string }) =>
  BroadcastOptOutModel.updateOne(who, { $set: who }, { upsert: true });

async function sendRound(guild: Guild, cfg: GuildConfigDoc): Promise<void> {
  const job = await BroadcastModel.findOne({ guildId: guild.id, status: 'sending' }).lean<
    (BroadcastDoc & { _id: unknown }) | null
  >();
  if (!job) return;
  for (const userId of job.pending.slice(0, DMS_PER_ROUND)) {
    // Taken off the list first: nobody gets it twice, and nothing goes out once it was stopped.
    const taken = await BroadcastModel.updateOne(
      { _id: job._id, status: 'sending', pending: userId },
      { $pull: { pending: userId } }
    );
    if (!taken.modifiedCount) continue;
    const who = { guildId: guild.id, userId };
    // They may have stopped these messages since it was sent off.
    if (await BroadcastOptOutModel.exists(who)) continue;
    const member = await guild.members.fetch(userId).catch(() => null);
    let failure: unknown = member ? null : RESTJSONErrorCodes.UnknownMember;
    await member?.send(dmOf(cfg, guild, job.text)).catch((err: { code?: unknown }) => (failure = err.code ?? err));
    await BroadcastModel.updateOne({ _id: job._id }, { $inc: failure ? { failed: 1 } : { sent: 1 } });
    if (TOO_MUCH.includes(failure)) {
      console.warn('[RockHard Bot] Broadcast stopped, Discord says the bot sends too much:', failure);
      await finish(job._id, 'stopped');
      await tellAuthor(
        guild,
        job.authorId,
        tr(
          cfg,
          'Discord says the bot sends too many messages, so the broadcast stopped. Do not send another one today.'
        )
      );
      return;
    }
    // Closed DMs are not tried again: failing over and over also looks like spam.
    if (failure === RESTJSONErrorCodes.CannotSendMessagesToThisUser) await stop(who);
  }
  const now = await BroadcastModel.findOne({ _id: job._id }).lean<BroadcastDoc | null>();
  if (!now || (now.status === 'sending' && now.pending.length > 0)) return;
  if (now.status === 'sending') await finish(job._id, 'done');
  await tellAuthor(
    guild,
    job.authorId,
    tr(cfg, 'Your broadcast ended. Sent: **{sent}**. Not delivered: **{failed}**.', {
      sent: now.sent,
      failed: now.failed,
    })
  );
}

let running = false;

/** Runs with every round of the scheduler. */
export async function sendBroadcasts(client: Client): Promise<void> {
  if (running) return;
  running = true;
  try {
    for (const guild of client.guilds.cache.values()) {
      const cfg = await getGuildConfig(guild.id);
      if (cfg.enabledPlugins.broadcast) await sendRound(guild, cfg);
    }
  } finally {
    running = false;
  }
}

// ------------------------------------------------------------ buttons

const audienceOf = (value: string | undefined) => BROADCAST_AUDIENCES.find((audience) => audience === value);

async function preview(
  interaction: ModalSubmitInteraction<'cached'>,
  cfg: GuildConfigDoc,
  audience: BroadcastAudience
) {
  const { guild, member } = interaction;
  await interaction.deferReply(privately);
  const text = interaction.fields.getTextInputValue('text').trim();
  if (!text) return void (await interaction.editReply(tr(cfg, 'Write a message first.')));
  const count = (await recipients(guild, audience)).length;
  if (count === 0) return void (await interaction.editReply(tr(cfg, 'Nobody would get it right now.')));
  const draft = await BroadcastModel.create({ guildId: guild.id, authorId: member.id, audience, text });
  await interaction.editReply({
    content:
      `${tr(cfg, '**{who}**: {count} will get this.', { who: tr(cfg, AUDIENCE_NAMES[audience]), count })}\n>>> ${text}`.slice(
        0,
        2000
      ),
    components: [
      row(
        button(`bc:go:${draft.id}`, tr(cfg, 'Send'), ButtonStyle.Success),
        button(`bc:cancel:${draft.id}`, tr(cfg, 'Cancel'))
      ),
    ],
    allowedMentions: { parse: [] },
  });
}

async function send(guild: Guild, member: GuildMember, cfg: GuildConfigDoc, id: string): Promise<string> {
  const draft = await BroadcastModel.findOne({
    _id: id,
    guildId: guild.id,
    status: 'draft',
  }).lean<BroadcastDoc | null>();
  if (!draft) return tr(cfg, 'This message was already sent or cancelled.');
  const pending = await recipients(guild, draft.audience);
  if (pending.length === 0) return tr(cfg, 'Nobody would get it right now.');
  try {
    const started = await BroadcastModel.updateOne(
      { _id: id, status: 'draft' },
      { $set: { status: 'sending', pending, total: pending.length } }
    );
    if (!started.modifiedCount) return tr(cfg, 'This message was already sent or cancelled.');
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    return tr(cfg, 'Another broadcast is being sent. Wait for it or stop it.');
  }
  await recordUsageLog({
    guildId: guild.id,
    kind: 'command',
    actorId: member.id,
    actorTag: member.user.username,
    summary: `Broadcast to ${pending.length} members: ${draft.text}`.slice(0, 200),
    dangerous: true,
  });
  return tr(cfg, 'Sending to {count}. You get a DM when it is done.', { count: pending.length });
}

export async function handleBroadcastInteraction(
  interaction: MessageComponentInteraction<'cached'> | ModalSubmitInteraction<'cached'>
): Promise<void> {
  const { guild, member, customId } = interaction;
  const cfg = await getGuildConfig(guild.id);
  const [, action, value] = customId.split(':');

  // For every member.
  if (action === 'toggle') {
    if (!cfg.enabledPlugins.broadcast)
      return void (await interaction.reply({ content: tr(cfg, 'Broadcast is off in this server.'), ...privately }));
    await interaction.deferReply(privately);
    const who = { guildId: guild.id, userId: member.id };
    if (!(await BroadcastOptOutModel.exists(who))) {
      await stop(who);
      return void (await interaction.editReply(tr(cfg, 'You will get no more messages.')));
    }
    // Tried now, so that closed DMs are said at once and not found out later.
    const sent = await member
      .send(tr(cfg, 'Announcements from {server} will reach you here.', { server: guild.name }))
      .catch(() => null);
    if (sent) await BroadcastOptOutModel.deleteOne(who);
    return void (await interaction.editReply(
      tr(
        cfg,
        sent
          ? 'Saved. A test message is in your DMs.'
          : 'Your DMs are closed. Allow them for this server and try again.'
      )
    ));
  }

  // Everything else is for staff.
  const no = refusal(member, cfg);
  if (no) return void (await interaction.reply({ content: no, ...privately }));

  const audience = audienceOf(value);
  if (action === 'ask' && audience && interaction.isButton()) {
    const input = new TextInputBuilder()
      .setCustomId('text')
      .setLabel(tr(cfg, 'Message'))
      .setStyle(TextInputStyle.Paragraph)
      .setMaxLength(1700)
      .setRequired(true);
    return void (await interaction.showModal(
      new ModalBuilder()
        .setCustomId(`bc:write:${audience}`)
        .setTitle(tr(cfg, AUDIENCE_NAMES[audience]).slice(0, 45))
        .addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input))
    ));
  }
  if (action === 'write' && audience && interaction.isModalSubmit()) return preview(interaction, cfg, audience);
  if (!interaction.isButton()) return;

  await interaction.deferUpdate();
  let content: string;
  if (action === 'go') content = await send(guild, member, cfg, value ?? '');
  else if (action === 'cancel') {
    await BroadcastModel.deleteOne({ _id: value, guildId: guild.id, status: 'draft' });
    content = tr(cfg, 'Cancelled.');
  } else if (action === 'stop') {
    const stopped = await BroadcastModel.updateOne(
      { guildId: guild.id, status: 'sending' },
      { $set: { status: 'stopped', pending: [] } }
    );
    content = tr(cfg, stopped.modifiedCount ? 'Stopped.' : 'Nothing is being sent.');
  } else return;
  await interaction.editReply({ content, components: [] });
}

/** "Stop these messages" under a DM. */
export async function leaveBroadcasts(interaction: ButtonInteraction): Promise<void> {
  const guildId = interaction.customId.split(':')[2] ?? '';
  const cfg = await getGuildConfig(guildId);
  await stop({ guildId, userId: interaction.user.id });
  await interaction.reply(tr(cfg, 'You will get no more messages.'));
}

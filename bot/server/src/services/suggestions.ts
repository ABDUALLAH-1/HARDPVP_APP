import { SUGGESTION_STATUSES, type SuggestionStatus } from '@rockhard/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  type Client,
  type Guild,
  type GuildMember,
  type GuildTextBasedChannel,
  type MessageComponentInteraction,
  type ModalSubmitInteraction,
} from 'discord.js';
import { buildBotEmbed, isMemberAdmin } from '../bot/commands/helpers.js';
import { PanelModel, SuggestionModel, type PanelDoc, type SuggestionDoc } from '../db/models/Community.js';
import { defaultSections, type GuildConfigDoc } from '../db/models/GuildConfig.js';
import { tr, type BotText } from '../i18n/index.js';
import { getGuildConfig } from './guildConfigCache.js';

const STATUS: Record<SuggestionStatus, { name: BotText; color: string }> = {
  approved: { name: 'Approved', color: '#17c964' },
  planned: { name: 'Planned', color: '#006fee' },
  denied: { name: 'Denied', color: '#f31260' },
  done: { name: 'Done', color: '#7828c8' },
};

const settingsOf = (cfg: GuildConfigDoc) => ({
  ...(defaultSections().suggestions as GuildConfigDoc['suggestions']),
  ...cfg.suggestions,
});
const statusName = (cfg: GuildConfigDoc, status: SuggestionStatus) =>
  settingsOf(cfg).statusNames[status] || tr(cfg, STATUS[status].name);

const button = (id: string, label: string, style = ButtonStyle.Secondary) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const row = (...buttons: ButtonBuilder[]) => new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);

/** The card of one suggestion, with its votes and what staff said. */
export function suggestionCard(cfg: GuildConfigDoc, suggestion: SuggestionDoc) {
  const settings = settingsOf(cfg);
  const { status, up, down } = suggestion;
  const lines = [suggestion.text, '', tr(cfg, 'From <@{user}>', { user: suggestion.authorId })];
  if (status) {
    lines.push(
      tr(cfg, '**{status}** by <@{user}>', { status: statusName(cfg, status), user: suggestion.decidedBy ?? '' })
    );
    if (suggestion.reason) lines.push(tr(cfg, 'Reason: {reason}', { reason: suggestion.reason }));
  }
  const embed = buildBotEmbed(suggestion.title, lines.join('\n'), status ? STATUS[status].color : settings.color);
  embed.setTimestamp(suggestion.createdAt);
  // Once it is denied or done there is nothing left to vote on.
  const closed = status === 'denied' || status === 'done';
  return {
    embeds: [embed],
    components: [
      row(
        button('sg:up', String(up.length)).setEmoji(settings.upEmoji).setDisabled(closed),
        button('sg:down', String(down.length)).setEmoji(settings.downEmoji).setDisabled(closed),
        button('sg:decide', tr(cfg, 'Decide'))
      ),
    ],
    allowedMentions: { parse: [] },
  };
}

// ------------------------------------------------------------ the panel

function panelMessage(cfg: GuildConfigDoc) {
  const settings = settingsOf(cfg);
  const embed = buildBotEmbed(
    settings.title || tr(cfg, 'Suggestions'),
    settings.text || tr(cfg, 'Have an idea? Press the button, and everybody can vote on it.'),
    settings.color
  ).setTimestamp(null);
  return {
    embeds: [embed],
    components: [row(button('sg:new', settings.buttonLabel || tr(cfg, 'Suggest'), ButtonStyle.Primary))],
  };
}

/** Puts the message with the button in its channel, or brings it up to date. `again` moves it to the bottom. */
async function keepPanel(guild: Guild, cfg: GuildConfigDoc, again = false): Promise<void> {
  const { channelId } = settingsOf(cfg);
  const channel = channelId ? guild.channels.cache.get(channelId) : undefined;
  if (!cfg.enabledPlugins.suggestions || !channel?.isSendable()) return;
  const message = panelMessage(cfg);
  const shown = JSON.stringify(message);
  const panel = await PanelModel.findOne({ guildId: guild.id }).lean<PanelDoc | null>();
  const old =
    panel && panel.channelId === channel.id ? await channel.messages.fetch(panel.messageId).catch(() => null) : null;
  if (old && !again) {
    if (panel!.shown === shown) return;
    await old.edit(message);
    return void (await PanelModel.updateOne({ guildId: guild.id }, { $set: { shown } }));
  }
  const sent = await channel.send(message);
  await PanelModel.updateOne(
    { guildId: guild.id },
    { $set: { channelId: channel.id, messageId: sent.id, shown } },
    { upsert: true }
  );
  await old?.delete().catch(() => null);
}

export async function keepPanels(client: Client): Promise<void> {
  for (const guild of client.guilds.cache.values()) await keepPanel(guild, await getGuildConfig(guild.id));
}

// ------------------------------------------------------------ buttons and forms

const privately = { flags: MessageFlags.Ephemeral } as const;

/** Why this member may not suggest right now, or null. */
export async function cannotSuggest(member: GuildMember, cfg: GuildConfigDoc): Promise<string | null> {
  const { allowedRoles, cooldownMinutes } = settingsOf(cfg);
  if (allowedRoles.length > 0 && !allowedRoles.some((id) => member.roles.cache.has(id)) && !isMemberAdmin(member))
    return tr(cfg, 'You cannot make suggestions here.');
  const since = new Date(Date.now() - cooldownMinutes * 60_000);
  const recent = await SuggestionModel.findOne({
    guildId: member.guild.id,
    authorId: member.id,
    createdAt: { $gt: since },
  }).lean<SuggestionDoc | null>();
  if (!recent) return null;
  const next = Math.floor((recent.createdAt.getTime() + cooldownMinutes * 60_000) / 1000);
  return tr(cfg, 'You can suggest again {when}.', { when: `<t:${next}:R>` });
}

const input = (id: string, label: string, style: TextInputStyle, max: number, required = true) =>
  new ActionRowBuilder<TextInputBuilder>().addComponents(
    new TextInputBuilder()
      .setCustomId(id)
      .setLabel(label.slice(0, 45))
      .setStyle(style)
      .setMaxLength(max)
      .setRequired(required)
  );

async function post(guild: Guild, cfg: GuildConfigDoc, member: GuildMember, title: string, text: string) {
  const { channelId, threads } = settingsOf(cfg);
  const channel = (channelId ? guild.channels.cache.get(channelId) : undefined) as GuildTextBasedChannel | undefined;
  if (!channel?.isSendable()) return tr(cfg, 'Suggestions have no channel right now.');
  const suggestion: SuggestionDoc = {
    guildId: guild.id,
    messageId: '',
    authorId: member.id,
    title,
    text,
    up: [],
    down: [],
    status: null,
    reason: '',
    decidedBy: null,
    createdAt: new Date(),
  };
  const sent = await channel.send(suggestionCard(cfg, suggestion));
  await SuggestionModel.create({ ...suggestion, messageId: sent.id });
  if (threads) await sent.startThread({ name: title.slice(0, 100) }).catch(() => null);
  await keepPanel(guild, cfg, true);
  return tr(cfg, 'Your suggestion is posted: {link}', { link: sent.url });
}

const canDecide = (member: GuildMember, cfg: GuildConfigDoc) =>
  isMemberAdmin(member) || settingsOf(cfg).staffRoles.some((id) => member.roles.cache.has(id));

/** Takes a vote, or takes it back when it was already there. A vote for one side leaves the other. */
async function vote(messageId: string, userId: string, side: 'up' | 'down'): Promise<SuggestionDoc | null> {
  const found = await SuggestionModel.findOne({ messageId }).lean<SuggestionDoc | null>();
  if (!found || found.status === 'denied' || found.status === 'done') return found;
  const other = side === 'up' ? 'down' : 'up';
  await SuggestionModel.updateOne(
    { messageId },
    found[side].includes(userId)
      ? { $pull: { [side]: userId } }
      : { $addToSet: { [side]: userId }, $pull: { [other]: userId } }
  );
  return SuggestionModel.findOne({ messageId }).lean<SuggestionDoc | null>();
}

export async function handleSuggestionInteraction(
  interaction: MessageComponentInteraction<'cached'> | ModalSubmitInteraction<'cached'>
): Promise<void> {
  const { guild, member, customId } = interaction;
  const cfg = await getGuildConfig(guild.id);
  const say = async (content: string) => void (await interaction.reply({ content, ...privately }));
  if (!cfg.enabledPlugins.suggestions) return say(tr(cfg, 'Suggestions are off in this server.'));
  const [, action, messageId = '', chosen] = customId.split(':');
  const status = SUGGESTION_STATUSES.find((s) => s === chosen);

  if (action === 'new' && interaction.isMessageComponent()) {
    const refused = await cannotSuggest(member, cfg);
    if (refused) return say(refused);
    const form = new ModalBuilder()
      .setCustomId('sg:form')
      .setTitle(tr(cfg, 'Suggest').slice(0, 45))
      .addComponents(
        input('title', tr(cfg, 'Your idea in one line'), TextInputStyle.Short, 100),
        input('text', tr(cfg, 'More about it'), TextInputStyle.Paragraph, 1500, false)
      );
    return void (await interaction.showModal(form));
  }
  if (action === 'form' && interaction.isModalSubmit()) {
    await interaction.deferReply(privately);
    // Asked again: the form could have been open twice.
    const refused = await cannotSuggest(member, cfg);
    const { fields } = interaction;
    const answer =
      refused ?? (await post(guild, cfg, member, fields.getTextInputValue('title'), fields.getTextInputValue('text')));
    return void (await interaction.editReply(answer));
  }
  if ((action === 'up' || action === 'down') && interaction.isButton()) {
    await interaction.deferUpdate();
    const suggestion = await vote(interaction.message.id, member.id, action);
    if (suggestion) await interaction.editReply(suggestionCard(cfg, suggestion));
    return;
  }

  if (!canDecide(member, cfg)) return say(tr(cfg, 'Only staff can do this.'));
  if (action === 'decide' && interaction.isButton()) {
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`sg:status:${interaction.message.id}`)
      .addOptions(SUGGESTION_STATUSES.map((value) => ({ label: statusName(cfg, value), value })));
    return void (await interaction.reply({
      components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)],
      ...privately,
    }));
  }
  if (action === 'status' && interaction.isStringSelectMenu()) {
    const form = new ModalBuilder()
      .setCustomId(`sg:reason:${messageId}:${interaction.values[0]}`)
      .setTitle(tr(cfg, 'Decide').slice(0, 45))
      .addComponents(input('reason', tr(cfg, 'Why'), TextInputStyle.Paragraph, 500, false));
    return void (await interaction.showModal(form));
  }
  if (action === 'reason' && status && interaction.isModalSubmit()) {
    await interaction.deferReply(privately);
    const reason = interaction.fields.getTextInputValue('reason');
    await SuggestionModel.updateOne(
      { messageId, guildId: guild.id },
      { $set: { status, reason, decidedBy: member.id } }
    );
    const suggestion = await SuggestionModel.findOne({ messageId, guildId: guild.id }).lean<SuggestionDoc | null>();
    const { channelId, tellAuthor } = settingsOf(cfg);
    const channel = channelId ? guild.channels.cache.get(channelId) : undefined;
    const card = channel?.isSendable() ? await channel.messages.fetch(messageId).catch(() => null) : null;
    if (!suggestion || !card) return void (await interaction.editReply(tr(cfg, 'That suggestion is gone.')));
    await card.edit(suggestionCard(cfg, suggestion));
    if (tellAuthor) {
      const author = await guild.members.fetch(suggestion.authorId).catch(() => null);
      const words = tr(cfg, 'Your suggestion **{title}** is now: **{status}**. {link}', {
        title: suggestion.title,
        status: statusName(cfg, status),
        link: card.url,
      });
      await author?.send({ content: words, allowedMentions: { parse: [] } }).catch(() => null);
    }
    await interaction.editReply(tr(cfg, 'Done.'));
  }
}

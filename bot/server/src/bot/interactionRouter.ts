import {
  MessageFlags,
  type ButtonInteraction,
  type Interaction,
  type MessageContextMenuCommandInteraction,
  type ModalSubmitInteraction,
  type UserContextMenuCommandInteraction,
} from 'discord.js';
import { getGuildConfig } from '../services/guildConfigCache.js';
import { executeBuiltInCommand, handleChatInputCommand, handleSlashAutocomplete } from './commands/dispatcher.js';
import { toReplyBody, type UnifiedCommandContext } from './commands/helpers.js';
import { buildModerationForm, readModerationForm } from './moderationForm.js';
import { handleJoinCheckButton, JOIN_CHECK_ID } from './plugins/joinVerification.js';
import { handleModlogsButton } from './plugins/modlogPages.js';
import {
  buildReportForm,
  handleReportInteraction,
  isReportForm,
  needsReportForm,
  readReportForm,
} from './plugins/reports.js';
import { handleTicketInteraction, isTicketId } from './plugins/tickets.js';

const USER_MENU_COMMANDS: Record<string, string> = {
  'Ban User': 'ban',
  'Mute User': 'mute',
  'View Modlogs': 'modlogs',
  'View Points': 'points',
};

type PrivateRun = UserContextMenuCommandInteraction | MessageContextMenuCommandInteraction | ModalSubmitInteraction;

/** Runs a built-in command from a menu or form, with the same checks as `/command`. Only the member sees the reply. */
async function runPrivately(
  interaction: PrivateRun,
  commandName: string,
  args: string[],
  extra: Partial<UnifiedCommandContext> = {}
): Promise<void> {
  if (!interaction.guild) return;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => null);
  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  if (!member) return;
  const cfg = await getGuildConfig(interaction.guild.id);
  await executeBuiltInCommand({
    guild: interaction.guild,
    member,
    channelId: interaction.channelId ?? '',
    authorId: interaction.user.id,
    authorTag: interaction.user.username,
    commandName,
    rawArgs: args.join(' '),
    args,
    config: cfg,
    repliedMessageAuthorId: null,
    alwaysRespond: true,
    reply: async (payload) => {
      await interaction.editReply(toReplyBody(payload, cfg)).catch(() => null);
    },
    ...extra,
  });
}

async function routeButton(interaction: ButtonInteraction): Promise<void> {
  const id = interaction.customId;
  if (id.startsWith('rh_ml:')) return handleModlogsButton(interaction);
  if (id.startsWith('rh_rep_')) return handleReportInteraction(interaction);
  if (id === JOIN_CHECK_ID) return handleJoinCheckButton(interaction);
  if (isTicketId(id)) return handleTicketInteraction(interaction);
}

async function routeForm(interaction: ModalSubmitInteraction): Promise<void> {
  if (!interaction.guild) return;
  if (isTicketId(interaction.customId)) return handleTicketInteraction(interaction);
  const cfg = await getGuildConfig(interaction.guild.id);
  const moderation = readModerationForm(interaction, cfg);
  if (moderation) {
    const { command, args, explicitDuration } = moderation;
    return runPrivately(interaction, command, args, { explicitDuration });
  }
  if (isReportForm(interaction.customId)) {
    const { args, ...answers } = readReportForm(interaction, cfg);
    return runPrivately(interaction, 'report', args, answers);
  }
}

async function routeMessageMenu(interaction: MessageContextMenuCommandInteraction): Promise<void> {
  if (!interaction.guild) return;
  const cfg = await getGuildConfig(interaction.guild.id);
  // A form can only be opened as the very first answer, so this is decided before anything else.
  if (cfg.enabledPlugins?.report && needsReportForm(cfg.report)) {
    await interaction.showModal(buildReportForm('message', interaction.targetId, interaction.channelId, cfg));
    return;
  }
  await runPrivately(interaction, 'report', ['message', interaction.targetId]);
}

export async function routeInteraction(interaction: Interaction): Promise<void> {
  if (interaction.isChatInputCommand()) return handleChatInputCommand(interaction);
  if (interaction.isAutocomplete()) return handleSlashAutocomplete(interaction);
  if (interaction.isButton()) return routeButton(interaction);
  if (interaction.isModalSubmit()) return routeForm(interaction);
  if (interaction.isMessageContextMenuCommand()) return routeMessageMenu(interaction);
  if (interaction.isUserContextMenuCommand()) {
    const command = USER_MENU_COMMANDS[interaction.commandName];
    if (!command || !interaction.guild) return;
    const form = buildModerationForm(command, interaction.targetId, await getGuildConfig(interaction.guild.id));
    if (form) await interaction.showModal(form);
    else await runPrivately(interaction, command, [interaction.targetId]);
  }
}

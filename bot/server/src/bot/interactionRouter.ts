import type { Interaction } from 'discord.js';
import { handleBroadcastInteraction, leaveBroadcasts } from '../services/broadcast.js';
import { handleStatusInteraction } from '../services/serverStatus.js';
import { handleSuggestionInteraction } from '../services/suggestions.js';
import { handleChatInputCommand, handleSlashAutocomplete } from './commands/dispatcher.js';

export async function routeInteraction(interaction: Interaction): Promise<void> {
  if (interaction.isChatInputCommand()) return handleChatInputCommand(interaction);
  if (interaction.isAutocomplete()) return handleSlashAutocomplete(interaction);
  // The only button pressed in a DM, where there is no server.
  if (interaction.isButton() && interaction.customId.startsWith('bc:leave:')) return leaveBroadcasts(interaction);
  if (!interaction.inCachedGuild()) return;
  if (!interaction.isMessageComponent() && !interaction.isModalSubmit()) return;
  if (interaction.customId.startsWith('bc:')) return handleBroadcastInteraction(interaction);
  if (interaction.customId.startsWith('st:')) return handleStatusInteraction(interaction);
  if (interaction.customId.startsWith('sg:')) return handleSuggestionInteraction(interaction);
}

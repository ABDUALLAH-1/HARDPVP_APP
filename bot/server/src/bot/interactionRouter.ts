import type { Interaction } from 'discord.js';
import { handleStatusInteraction } from '../services/serverStatus.js';
import { handleSuggestionInteraction } from '../services/suggestions.js';
import { handleChatInputCommand, handleSlashAutocomplete } from './commands/dispatcher.js';

export async function routeInteraction(interaction: Interaction): Promise<void> {
  if (interaction.isChatInputCommand()) return handleChatInputCommand(interaction);
  if (interaction.isAutocomplete()) return handleSlashAutocomplete(interaction);
  if (!interaction.inCachedGuild()) return;
  if (!interaction.isMessageComponent() && !interaction.isModalSubmit()) return;
  if (interaction.customId.startsWith('st:')) return handleStatusInteraction(interaction);
  if (interaction.customId.startsWith('sg:')) return handleSuggestionInteraction(interaction);
}

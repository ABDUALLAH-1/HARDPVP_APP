import type { Interaction } from 'discord.js';
import { handleChatInputCommand, handleSlashAutocomplete } from './commands/dispatcher.js';

export async function routeInteraction(interaction: Interaction): Promise<void> {
  if (interaction.isChatInputCommand()) return handleChatInputCommand(interaction);
  if (interaction.isAutocomplete()) return handleSlashAutocomplete(interaction);
}

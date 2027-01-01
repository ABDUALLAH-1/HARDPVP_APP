import { Events, type Client } from 'discord.js';
import { getGuildConfig, invalidateGuildConfig } from '../services/guildConfigCache.js';
import { cancelGuildDataDeletion, markGuildsServed, scheduleGuildDataDeletion } from '../services/guildDataService.js';
import { giveMemberRole, welcomePlayer } from '../services/playerSync.js';
import { handlePrefixMessage } from './commands/dispatcher.js';
import { leaveIfStranger } from './homeServer.js';
import { routeInteraction } from './interactionRouter.js';
import { handleHoneypotMessage } from './plugins/honeypot.js';
import { safeListener } from './safeListener.js';

export function wireBotEvents(client: Client): void {
  client.on(
    Events.MessageCreate,
    safeListener('MessageCreate', async (message) => {
      if (!message.guild || message.author.bot) return;
      if (await handleHoneypotMessage(message, await getGuildConfig(message.guild.id))) return;
      await handlePrefixMessage(message);
    })
  );

  client.on(Events.InteractionCreate, safeListener('InteractionCreate', routeInteraction));

  client.on(
    Events.GuildMemberAdd,
    safeListener('GuildMemberAdd', async (member) => {
      const cfg = await getGuildConfig(member.guild.id);
      await giveMemberRole(member, cfg);
      await welcomePlayer(member, cfg);
    })
  );

  // Accepting the server rules ends "pending".
  client.on(
    Events.GuildMemberUpdate,
    safeListener('GuildMemberUpdate', async (before, member) => {
      if (before.pending && !member.pending) await giveMemberRole(member, await getGuildConfig(member.guild.id));
    })
  );

  client.on(
    Events.GuildCreate,
    safeListener('GuildCreate', async (guild) => {
      if (await leaveIfStranger(guild)) return;
      // Make sure a config document exists as soon as the bot joins.
      await getGuildConfig(guild.id);
      await markGuildsServed([guild.id], client.user!.id);
      await cancelGuildDataDeletion([guild.id]);
      console.log(`[RockHard Bot] Joined guild ${guild.name} (${guild.id})`);
    })
  );

  client.on(
    Events.GuildDelete,
    safeListener('GuildDelete', async (guild) => {
      invalidateGuildConfig(guild.id);
      await scheduleGuildDataDeletion(guild.id, client.user!.id);
      console.log(`[RockHard Bot] Removed from guild ${guild.id}; its data is deleted in 30 days`);
    })
  );
}

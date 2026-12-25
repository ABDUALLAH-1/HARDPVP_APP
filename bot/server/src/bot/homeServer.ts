import { type Client, type Guild } from 'discord.js';
import { loadEnv } from '../config/env.js';

/** RockHard Bot serves one Discord server. Anyone with the invite link could add it to another. */
export async function leaveIfStranger(guild: Guild, homeId = loadEnv().discordGuildId): Promise<boolean> {
  if (!homeId || guild.id === homeId) return false;
  console.warn(`[RockHard Bot] Leaving "${guild.name}" (${guild.id}): it only serves ${homeId}`);
  await guild.leave();
  return true;
}

/** Servers added while the bot was offline. A wrong DISCORD_GUILD_ID must not make it leave the real one. */
export async function leaveStrangers(client: Client, homeId = loadEnv().discordGuildId): Promise<void> {
  if (!client.guilds.cache.has(homeId)) {
    console.warn(`[RockHard Bot] Not in the server set in DISCORD_GUILD_ID (${homeId || 'empty'})`);
    return;
  }
  for (const guild of [...client.guilds.cache.values()]) {
    await leaveIfStranger(guild, homeId).catch((err) => console.error(`[RockHard Bot] Leave ${guild.id}:`, err));
  }
}

import type { Guild } from 'discord.js';

const running = new Map<string, Promise<unknown>>();

/** Makes sure every member is known. Discord refuses a second request for all of them within 30 seconds, so everybody shares one. */
export async function allMembers(guild: Guild): Promise<void> {
  if (guild.members.cache.size >= guild.memberCount) return;
  let loading = running.get(guild.id);
  if (!loading) {
    loading = guild.members.fetch().finally(() => running.delete(guild.id));
    running.set(guild.id, loading);
  }
  await loading;
}

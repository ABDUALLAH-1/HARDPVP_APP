import { Status, type Client } from 'discord.js';
import { allMembers } from './allMembers.js';
import { sendRoles } from './game.js';

/** Members can go missing from what discord.js remembers, so everyone is read again this often. */
const REREAD_MS = 10 * 60_000;

/** The roles that give access to the staff pages. The backend names them in every answer. */
let watched: string[] = [];
let readAt = -Infinity;
let running = false;

function rolesOf(client: Client<true>) {
  const guilds = [...client.guilds.cache.values()];
  const roles = guilds
    .flatMap((guild) => [...guild.roles.cache.values()].filter((role) => role.id !== guild.id && !role.managed))
    .sort((a, b) => b.position - a.position)
    .map(({ id, name, hexColor }) => ({ id, name, color: hexColor === '#000000' ? '' : hexColor }));
  const members: Record<string, string[]> = {};
  const names: Record<string, string> = {};
  for (const guild of guilds) {
    for (const id of watched) {
      for (const member of guild.roles.cache.get(id)?.members.values() ?? []) {
        if (member.user.bot) continue;
        (members[member.id] ??= []).push(id);
        names[member.id] = member.displayName;
      }
    }
  }
  return { roles, members, names };
}

/**
 * Tells the backend who has which Discord role, every 15 seconds. It says nothing while Discord is out of reach or its
 * members are not known yet: the backend then lets only owners in, which is better than believing an old list.
 */
export async function tellRoles(client: Client): Promise<void> {
  if (running || !client.isReady() || client.ws.status !== Status.Ready) return;
  running = true;
  try {
    if (Date.now() - readAt > REREAD_MS) {
      for (const guild of client.guilds.cache.values()) await allMembers(guild);
      readAt = Date.now();
    }
    const before = watched.join();
    watched = (await sendRoles(rolesOf(client))) ?? watched;
    // A role that was just given access already has members who are waiting.
    if (watched.join() !== before) await sendRoles(rolesOf(client));
  } finally {
    running = false;
  }
}

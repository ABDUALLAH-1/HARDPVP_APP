import { PermissionsBitField, type Guild, type Role } from 'discord.js';
import type { Text } from '../i18n/index.js';

/**
 * The bot never hands out Administrator/Manage Server roles, managed (integration) roles,
 * or roles at/above RockHard Bot's highest role. Returns a user-facing reason when blocked.
 */
export function roleBlockReason(guild: Guild, role: Role): Text | null {
  if (role.managed || role.id === guild.id)
    return { text: 'Role **{name}** cannot be self-assigned.', vars: { name: role.name } };
  if (
    role.permissions.has(PermissionsBitField.Flags.Administrator) ||
    role.permissions.has(PermissionsBitField.Flags.ManageGuild)
  ) {
    return {
      text: 'Role Safety: **{name}** has Administrator/Manage Server permissions and cannot be self-assigned.',
      vars: {
        name: role.name,
      },
    };
  }
  const botTop = guild.members.me?.roles.highest.position ?? 0;
  if (role.position >= botTop) {
    return {
      text: "RockHard Bot's highest role must sit above **{name}** in Server Settings -> Roles.",
      vars: {
        name: role.name,
      },
    };
  }
  return null;
}

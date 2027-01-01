import {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  ApplicationCommandType,
  ApplicationFlags,
  InteractionContextType,
  PermissionFlagsBits,
} from 'discord.js';
import { BUILT_IN_COMMANDS } from '@rockhard/shared';
import { SLASH_COMMANDS, type SlashOption } from './commands/slashOptions.js';

/**
 * Whether "Presence Intent" is on in the Developer Portal. Discord refuses the sign-in of a bot that asks for
 * it while it is off, so it is asked for only then.
 */
export async function hasPresenceIntent(token: string): Promise<boolean> {
  try {
    const app = (await new REST({ version: '10' }).setToken(token).get(Routes.currentApplication())) as {
      flags?: number;
    };
    return Boolean((app.flags ?? 0) & (ApplicationFlags.GatewayPresence | ApplicationFlags.GatewayPresenceLimited));
  } catch (err) {
    console.warn('[RockHard Bot] Could not ask about the Presence Intent:', err);
    return false;
  }
}

export function createDiscordClient({ presence = false } = {}): Client {
  return new Client({
    intents: [
      ...(presence ? [GatewayIntentBits.GuildPresences] : []),
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildExpressions,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
  });
}

function addSlashOption(builder: SlashCommandBuilder, option: SlashOption): void {
  const base = <T extends { setName(n: string): T; setDescription(d: string): T; setRequired(r: boolean): T }>(
    o: T
  ): T =>
    o
      .setName(option.name)
      .setDescription(option.description)
      .setRequired(option.required ?? false);

  switch (option.type) {
    case 'user':
      builder.addUserOption(base);
      break;
    case 'boolean':
      builder.addBooleanOption(base);
      break;
    case 'string':
      builder.addStringOption((o) => {
        base(o);
        if (option.choices) o.addChoices(...option.choices);
        if (option.max !== undefined) o.setMaxLength(option.max);
        if (option.duration || option.suggestions) o.setAutocomplete(true);
        return o;
      });
      break;
  }
}

export function buildSlashCommandPayloads() {
  return BUILT_IN_COMMANDS.map((cmd) => {
    const builder = new SlashCommandBuilder()
      .setName(cmd.name)
      .setDescription(cmd.description.slice(0, 100))
      .setContexts(InteractionContextType.Guild);

    // Hide moderator/admin commands from regular members in Discord's command picker.
    // (The bot still checks permissions itself; server admins can re-grant via Integrations settings.)
    const level = cmd.defaultPermission;
    if (level === 'admin') {
      builder.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
    } else if (level === 'moderator') {
      builder.setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);
    }

    for (const option of SLASH_COMMANDS[cmd.name]?.options ?? []) addSlashOption(builder, option);
    return builder.toJSON();
  });
}

export async function syncApplicationCommands(token: string, clientId: string, guildId?: string): Promise<number> {
  const rest = new REST({ version: '10' }).setToken(token);
  const body = buildSlashCommandPayloads();
  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body });
  } else {
    // A bulk overwrite replaces every command type, including the PRIMARY_ENTRY_POINT
    // command Discord creates automatically when Activities are enabled. Preserve that
    // command, otherwise Discord rejects the whole sync with error 50240.
    const existing = (await rest.get(Routes.applicationCommands(clientId))) as Array<{
      type: number;
      name: string;
      description?: string;
      handler?: number;
      integration_types?: number[];
      contexts?: number[] | null;
    }>;
    const entryPoints = existing
      .filter((cmd) => cmd.type === ApplicationCommandType.PrimaryEntryPoint)
      .map((cmd) => ({
        type: ApplicationCommandType.PrimaryEntryPoint,
        name: cmd.name,
        description: cmd.description ?? '',
        ...(cmd.handler !== undefined ? { handler: cmd.handler } : {}),
        ...(cmd.integration_types ? { integration_types: cmd.integration_types } : {}),
        ...(cmd.contexts ? { contexts: cmd.contexts } : {}),
      }));
    await rest.put(Routes.applicationCommands(clientId), { body: [...entryPoints, ...body] });
  }
  return body.length;
}

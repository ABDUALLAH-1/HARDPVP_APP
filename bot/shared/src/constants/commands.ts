import type { PluginId } from './plugins.js';

export type CommandCategory = 'information' | 'admin' | 'utility';

export interface CommandMeta {
  name: string;
  category: CommandCategory;
  description: string;
  defaultAliases: string[];
  defaultPermission: 'everyone' | 'moderator' | 'admin';
  canDisable: boolean;
  pluginId?: PluginId;
  usages: string[];
  examples: string[];
  subcommands?: string[];
}

export const BUILT_IN_COMMANDS: readonly CommandMeta[] = [
  // Information
  {
    name: 'docs',
    category: 'information',
    description: 'Search and link directly to RockHard Bot documentation articles.',
    defaultAliases: [],
    defaultPermission: 'everyone',
    canDisable: true,
    usages: ['docs [query]'],
    examples: ['docs ranks', 'docs variable-reference'],
  },
  {
    name: 'session',
    category: 'utility',
    description: 'Open a session vote, or start or end a session.',
    defaultAliases: [],
    defaultPermission: 'everyone',
    canDisable: true,
    pluginId: 'status',
    usages: ['session <vote|start|end>'],
    examples: ['session vote', 'session end'],
  },
  {
    name: 'broadcast',
    category: 'utility',
    description: 'Send a DM to the members who signed up, or post the sign-up message.',
    defaultAliases: ['bc'],
    defaultPermission: 'everyone',
    canDisable: true,
    pluginId: 'broadcast',
    usages: ['broadcast [signup]'],
    examples: ['broadcast', 'broadcast signup'],
  },
  {
    name: 'help',
    category: 'information',
    description: 'View RockHard Bot command categories, command help, or custom commands.',
    defaultAliases: ['commands', 'cmds'],
    defaultPermission: 'everyone',
    canDisable: false,
    usages: ['help [command|category|custom]'],
    examples: ['help', 'help poll', 'help utility', 'help custom'],
  },
  {
    name: 'info',
    category: 'information',
    description: 'Display RockHard Bot version, guild statistics, and quick links.',
    defaultAliases: ['botinfo', 'about'],
    defaultPermission: 'everyone',
    canDisable: true,
    usages: ['info'],
    examples: ['info'],
  },
  {
    name: 'ping',
    category: 'information',
    description: 'Check RockHard Bot gateway latency in seconds or milliseconds.',
    defaultAliases: ['latency'],
    defaultPermission: 'everyone',
    canDisable: false,
    usages: ['ping [ms]'],
    examples: ['ping', 'ping ms'],
  },
  {
    name: 'plugins',
    category: 'information',
    description: 'List RockHard Bot plugins for this server and filter enabled or disabled plugins.',
    defaultAliases: [],
    defaultPermission: 'everyone',
    canDisable: true,
    usages: ['plugins [enabled|disabled]'],
    examples: ['plugins', 'plugins enabled'],
  },
  {
    name: 'shard',
    category: 'information',
    description: 'Show shard ID and WebSocket latency for the current server.',
    defaultAliases: ['shardinfo'],
    defaultPermission: 'everyone',
    canDisable: true,
    usages: ['shard'],
    examples: ['shard'],
  },
  {
    name: 'status',
    category: 'information',
    description: 'Show current operational status of RockHard Bot, Database, and Gateway.',
    defaultAliases: [],
    defaultPermission: 'everyone',
    canDisable: true,
    usages: ['status'],
    examples: ['status'],
  },
  {
    name: 'uptime',
    category: 'information',
    description: 'Check how long RockHard Bot has been online continuously.',
    defaultAliases: ['up'],
    defaultPermission: 'everyone',
    canDisable: true,
    usages: ['uptime'],
    examples: ['uptime'],
  },

  // Admin
  {
    name: 'dashboard',
    category: 'admin',
    description: 'Generate a direct link to the RockHard Bot web dashboard or a specific plugin.',
    defaultAliases: ['plugin', 'dash'],
    defaultPermission: 'admin',
    canDisable: true,
    usages: ['dashboard [pluginQuery]'],
    examples: ['dashboard', 'dashboard ranks'],
  },

  // Utility
  {
    name: 'poll',
    category: 'utility',
    description: 'Start a Discord poll with up to 10 answers.',
    defaultAliases: [],
    defaultPermission: 'moderator',
    canDisable: true,
    usages: ['poll [duration] <question> | <answer> | <answer>'],
    examples: ['poll Pizza or burger? | 🍕 Pizza | 🍔 Burger', 'poll 3d Which day? | Friday | Saturday'],
  },
  {
    name: 'profile',
    category: 'utility',
    description: 'Show the Roblox account and both Ranks of a Player.',
    defaultAliases: ['rank'],
    defaultPermission: 'everyone',
    canDisable: true,
    pluginId: 'players',
    usages: ['profile [user]'],
    examples: ['profile', 'profile @user'],
  },
] as const;

import { GAME_LEVELS, levelIndex } from '@rockhard/shared';
import { loadEnv } from '../../config/env.js';
import { tr } from '../../i18n/index.js';
import { gamePlayers, type Player } from '../../services/game.js';
import { buildBotEmbed, resolveGuildMember, type UnifiedCommandContext } from './helpers.js';

const refuse = (ctx: UnifiedCommandContext, content: string) => ctx.reply({ content, ephemeral: true });

async function profileCommand(ctx: UnifiedCommandContext): Promise<void> {
  const { guild, config, args } = ctx;
  if (!config.enabledPlugins?.players) return refuse(ctx, tr(config, 'Players is off in this server.'));
  const query = args.join(' ');
  const target = query ? await resolveGuildMember(guild, query) : ctx.member;
  if (!target) return refuse(ctx, tr(config, 'That member is not in this server.'));
  const players = gamePlayers();
  if (!players) return refuse(ctx, tr(config, 'The HARDPVP app cannot be reached right now. Try again in a minute.'));

  const player = players.get(target.id);
  if (!player) {
    const url = loadEnv().publicUrl;
    return refuse(
      ctx,
      target.id === ctx.member.id
        ? tr(config, 'You have not linked your accounts yet. Get the HARDPVP app from {url} and sign in.', { url })
        : tr(config, 'This member has not linked their accounts in the HARDPVP app yet.')
    );
  }
  const rankText = ({ label, placementsLeft }: Player['ranks']['solo']) =>
    placementsLeft > 0 ? tr(config, 'Placement Matches left: {count}', { count: placementsLeft }) : label;
  const embed = buildBotEmbed(
    `${player.robloxName} · #${player.number}`,
    [`**1v1:** ${rankText(player.ranks.solo)}`, `**2v2 · 3v3:** ${rankText(player.ranks.team)}`].join('\n'),
    GAME_LEVELS[levelIndex(player.level)]?.color
  );
  await ctx.reply({ embed: embed.setThumbnail(target.displayAvatarURL({ size: 256 })) });
}

export async function executePlayerCommand(ctx: UnifiedCommandContext): Promise<boolean> {
  if (ctx.commandName !== 'profile') return false;
  await profileCommand(ctx);
  return true;
}

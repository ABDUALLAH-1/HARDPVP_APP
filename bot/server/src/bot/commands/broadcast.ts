import { tr } from '../../i18n/index.js';
import { broadcastPanel, postStopButton } from '../../services/broadcast.js';
import type { UnifiedCommandContext } from './helpers.js';

export async function executeBroadcastCommand(ctx: UnifiedCommandContext): Promise<boolean> {
  if (ctx.commandName !== 'broadcast') return false;
  const action = ctx.args[0]?.toLowerCase();
  if (action === 'button')
    await ctx.reply({ content: await postStopButton(ctx.member, ctx.config, ctx.channelId), ephemeral: true });
  else if (!action) await ctx.reply({ ...(await broadcastPanel(ctx.member, ctx.config)), ephemeral: true });
  else
    await ctx.reply({ content: tr(ctx.config, 'Usage: {usage}', { usage: '`broadcast [button]`' }), ephemeral: true });
  return true;
}

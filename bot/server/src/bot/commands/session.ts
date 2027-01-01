import { tr } from '../../i18n/index.js';
import { runSession, type SessionAction } from '../../services/serverStatus.js';
import type { UnifiedCommandContext } from './helpers.js';

const ACTIONS: Record<string, SessionAction> = { vote: 'vote', start: 'start', end: 'end' };

export async function executeSessionCommand(ctx: UnifiedCommandContext): Promise<boolean> {
  if (ctx.commandName !== 'session') return false;
  const action = ACTIONS[ctx.args[0]?.toLowerCase() ?? ''];
  const content = action
    ? await runSession(ctx.member, ctx.config, action)
    : tr(ctx.config, 'Usage: {usage}', { usage: '`session <vote|start|end>`' });
  await ctx.reply({ content, ephemeral: true });
  return true;
}

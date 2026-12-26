import { COMMAND_DURATION_BOUNDS, parseDuration } from '@rockhard/shared';
import type { PollData } from 'discord.js';
import { tr } from '../../i18n/index.js';
import type { UnifiedCommandContext } from './helpers.js';

const HOUR_MS = 3_600_000;

const refuse = (ctx: UnifiedCommandContext, content: string) => ctx.reply({ content, ephemeral: true });

const LEADING_EMOJI =
  /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*|<a?:\w+:\d+>)\s*/u;

/**
 * Reads "3d Pizza or burger? | 🍕 Pizza | 🍔 Burger". Discord allows 1 hour to 32 days, in whole hours.
 * A slash command has its own box for the time (`givenDuration`), so there it is never read from the question.
 */
export function parsePoll(text: string, allowMultiselect = false, givenDuration?: string | null): PollData | null {
  const fromText = givenDuration === undefined;
  const duration = parseDuration(fromText ? text : (givenDuration ?? ''), COMMAND_DURATION_BOUNDS.poll);
  if (duration?.error) return null;
  const [question = '', ...rest] = (fromText && duration ? duration.remainder : text)
    .split('|')
    .map((part) => part.trim());
  const answers = rest.filter(Boolean).map((raw) => {
    const emoji = LEADING_EMOJI.exec(raw)?.[1];
    const label = raw.replace(LEADING_EMOJI, '');
    return emoji && label ? { text: label, emoji } : { text: raw };
  });
  if (!question || question.length > 300 || answers.length < 2 || answers.length > 10) return null;
  if (answers.some((a) => a.text.length > 55)) return null;
  return {
    question: { text: question },
    answers,
    duration: duration ? Math.ceil(duration.durationMs / HOUR_MS) : 24,
    allowMultiselect,
  };
}

async function pollCommand(ctx: UnifiedCommandContext): Promise<void> {
  const { config } = ctx;
  const several = ctx.interaction?.options.getBoolean('several') ?? false;
  const poll = parsePoll(ctx.args.join(' '), several, ctx.explicitDuration);
  if (!poll) {
    return refuse(
      ctx,
      tr(
        config,
        'Usage: {usage}\nA poll needs 2 to 10 answers with up to 55 characters each, and runs for 1 hour to 32 days.',
        { usage: '`poll [duration] <question> | <answer> | <answer>`' }
      )
    );
  }
  await ctx.reply({ poll });
}

export async function executeEventCommand(ctx: UnifiedCommandContext): Promise<boolean> {
  if (ctx.commandName !== 'poll') return false;
  await pollCommand(ctx);
  return true;
}

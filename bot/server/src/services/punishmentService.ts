import type { AutoPunishRule } from '@rockhard/shared';
import type { Guild } from 'discord.js';
import { safeApplyTimeout } from '../bot/plugins/automodEngine.js';
import { ScheduledTaskModel } from '../db/models/System.js';
import type { GuildConfigDoc } from '../db/models/GuildConfig.js';
import { ModCaseModel } from '../db/models/Moderation.js';
import { tr } from '../i18n/index.js';
import { evaluateAutoPunish } from './autoPunishService.js';
import { createModCase } from './caseService.js';

export type AutomaticAction = AutoPunishRule['action'];

/** Discord refuses timeouts longer than this; a "permanent" mute uses the maximum. */
const MAX_TIMEOUT_MS = 28 * 86_400_000;
const DEFAULT_MUTE_MS = 3_600_000;
const DEFAULT_BAN_MS = 86_400_000;
const SOFTBAN_DELETE_SECONDS = 86_400;

/**
 * Carries out a punishment RockHard Bot decided on itself (Automod repeat offenders, Auto Punish) and
 * records its Case. Returns false, with no Case, when RockHard Bot is not able to do it.
 */
export async function applyAutomaticPunishment(input: {
  guild: Guild;
  targetId: string;
  action: AutomaticAction;
  durationMs?: number | null;
  reason: string;
}): Promise<boolean> {
  const { guild, targetId, action, reason } = input;
  const member = await guild.members.fetch(targetId).catch(() => null);
  const record = (caseAction: 'warn' | 'mute' | 'kick' | 'softban' | 'ban', durationMs: number | null = null) =>
    createModCase({
      guildId: guild.id,
      action: caseAction,
      targetId,
      moderatorId: guild.client.user!.id,
      reason,
      durationMs,
      automatic: true,
    });

  try {
    switch (action) {
      case 'warn':
        await record('warn');
        return true;

      case 'temp_mute':
      case 'perm_mute': {
        if (!member?.moderatable) return false;
        const wanted = action === 'perm_mute' ? MAX_TIMEOUT_MS : (input.durationMs ?? DEFAULT_MUTE_MS);
        const ms = Math.min(wanted, MAX_TIMEOUT_MS);
        await safeApplyTimeout(member, ms, reason);
        await record('mute', ms);
        return true;
      }

      case 'kick':
        if (!member?.kickable) return false;
        await member.kick(reason);
        await record('kick');
        return true;

      case 'softban':
        if (member && !member.bannable) return false;
        await guild.members.ban(targetId, { deleteMessageSeconds: SOFTBAN_DELETE_SECONDS, reason });
        await guild.members.unban(targetId, reason);
        await record('softban');
        return true;

      case 'temp_ban':
      case 'perm_ban': {
        if (member && !member.bannable) return false;
        await guild.members.ban(targetId, { reason });
        const durationMs = action === 'temp_ban' ? (input.durationMs ?? DEFAULT_BAN_MS) : null;
        const created = await record('ban', durationMs);
        if (durationMs) {
          // Without this the "temporary" ban would never be lifted.
          await ScheduledTaskModel.create({
            kind: 'temp_ban_expire',
            guildId: guild.id,
            targetId,
            caseNumber: created.caseNumber,
            executeAt: new Date(Date.now() + durationMs),
          });
        }
        return true;
      }
    }
  } catch (err) {
    console.error(`[RockHard Bot] Automatic ${action} failed in guild ${guild.id}:`, err);
    return false;
  }
}

/** Auto Punish: looks at what a member collected after a new warning or mute, and punishes when a rule says so. */
export async function punishForPoints(guild: Guild, cfg: GuildConfigDoc, targetId: string): Promise<boolean> {
  if (!cfg.enabledPlugins?.['auto-punish']) return false;
  const cases = await ModCaseModel.find({ guildId: guild.id, targetId })
    .select('action voided automatic createdAt')
    .lean();
  const found = evaluateAutoPunish(cfg.autoPunish, cases as never[]);
  if (!found) return false;

  const { action, durationMs, reason } = found.rule;
  return applyAutomaticPunishment({
    guild,
    targetId,
    action,
    durationMs,
    reason: reason || tr(cfg, 'Auto Punish triggered ({score})', { score: found.currentScore }),
  });
}

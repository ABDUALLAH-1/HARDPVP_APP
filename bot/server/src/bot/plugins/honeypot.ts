import type { Guild, GuildMember, GuildTextBasedChannel, Message } from 'discord.js';
import type { GuildConfigDoc } from '../../db/models/GuildConfig.js';
import { tr } from '../../i18n/index.js';
import { updateGuildConfig } from '../../services/guildConfigCache.js';
import {
  ALERT_COLORS,
  alertEmbed,
  alertOwner,
  postSecurityAlert,
  type SecurityAlert,
} from '../../services/securityAlerts.js';
import { isMemberMod } from '../commands/helpers.js';

/** Hacked accounts write in many channels at once; one removal is enough. */
const removing = new Set<string>();

/**
 * A trap that catches many people quickly is probably a normal channel that someone picked by mistake,
 * or on purpose. Then real members are being removed, so it stops and asks the owner to look.
 */
const SAFETY_STOP = { removals: 10, withinMs: 10 * 60_000 };
/** When each server's last removals were. Kept in memory: it only matters while it happens. */
const removals = new Map<string, number[]>();

async function stopIfSuspicious(guild: Guild, cfg: GuildConfigDoc): Promise<void> {
  const now = Date.now();
  const recent = [...(removals.get(guild.id) ?? []).filter((at) => now - at < SAFETY_STOP.withinMs), now];
  removals.set(guild.id, recent);
  if (recent.length < SAFETY_STOP.removals) return;
  removals.delete(guild.id);
  await updateGuildConfig(guild.id, { $set: { 'security.honeypot.enabled': false } });
  const alert: SecurityAlert = {
    title: tr(cfg, 'The Honeypot Channel in {server} switched itself off', { server: guild.name }),
    description: tr(
      cfg,
      'It removed {count} accounts within {minutes} minutes. Is <#{channel}> really a trap that no real member uses? If it is, turn it on again on the dashboard under Security.',
      {
        count: recent.length,
        minutes: SAFETY_STOP.withinMs / 60_000,
        channel: cfg.security.honeypot.channelId,
      }
    ),
    urgent: true,
  };
  await Promise.all([alertOwner(guild, alert), postSecurityAlert(guild, cfg, alert)]);
}

/** Bans and unbans: that also deletes what the account wrote in the last day, and lets the person come back. */
async function removeAccount(member: GuildMember, reason: string): Promise<boolean> {
  if (!member.bannable) return false;
  const { members } = member.guild;
  try {
    await members.ban(member.id, { deleteMessageSeconds: 86_400, reason });
    await members.unban(member.id, reason);
    return true;
  } catch (err) {
    console.error(`[RockHard Bot] The Honeypot Channel could not remove ${member.id}:`, err);
    return false;
  }
}

/** Returns true when the message was caught in the Honeypot Channel. */
export async function handleHoneypotMessage(message: Message, cfg: GuildConfigDoc): Promise<boolean> {
  const { honeypot } = cfg.security;
  if (!cfg.enabledPlugins?.security || !honeypot.enabled || message.channel.id !== honeypot.channelId) return false;
  const { guild, member, author } = message;
  if (!guild || !member || author.bot || isMemberMod(member)) return false;

  const key = `${guild.id}:${author.id}`;
  if (removing.has(key)) return true;
  removing.add(key);
  try {
    // Must go first: RockHard Bot cannot write to someone it shares no server with.
    await author
      .send(
        tr(
          cfg,
          'You were removed from **{server}** because your account wrote in a trap channel that real members never use.\n\nYour account may be hacked. Change your password, and remove apps you do not know in your Discord settings. After that you can join the server again.',
          { server: guild.name }
        )
      )
      .catch(() => null);
    const removed = await removeAccount(member, tr(cfg, 'Wrote in the Honeypot Channel'));
    if (!removed) await message.delete().catch(() => null);

    await postSecurityAlert(guild, cfg, {
      title: tr(cfg, 'Honeypot Channel caught an account'),
      description: [
        tr(cfg, '**User:** <@{user}> ({username})', { user: author.id, username: author.username }),
        message.content && tr(cfg, '**Content:** {excerpt}', { excerpt: message.content.slice(0, 500) }),
        removed
          ? tr(cfg, 'RockHard Bot deleted their messages from the last day and removed them. They can join again.')
          : tr(
              cfg,
              '**RockHard Bot could not remove them.** Check that its role is above theirs and that it may ban members.'
            ),
      ]
        .filter(Boolean)
        .join('\n'),
      color: ALERT_COLORS.warning,
      urgent: !removed,
    });
    if (removed) await stopIfSuspicious(guild, cfg);
  } finally {
    removing.delete(key);
  }
  return true;
}

/** Real members need to know, otherwise a curious one removes themselves. */
export async function postHoneypotNotice(
  channel: GuildTextBasedChannel,
  cfg: Pick<GuildConfigDoc, 'core'>
): Promise<void> {
  await channel.send({
    embeds: [
      alertEmbed({
        title: tr(cfg, '⚠️ Do not write here'),
        description: tr(
          cfg,
          'This channel catches hacked accounts. Anyone who writes here is removed from the server automatically.'
        ),
        color: ALERT_COLORS.warning,
      }),
    ],
  });
}

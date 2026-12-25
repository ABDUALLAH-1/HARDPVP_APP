import type { GuildMember, PartialGuildMember } from 'discord.js';
import type { GuildConfigDoc } from '../db/models/GuildConfig.js';
import { tr } from '../i18n/index.js';
import { creditInvite, forgetInviteCounts, noteInvite } from '../services/inviteTracker.js';
import { welcomePlayer } from '../services/playerSync.js';
import { holdIfQuarantined } from '../services/quarantineService.js';
import { needsJoinVerification, startVerificationClock } from './plugins/joinVerification.js';
import { emitGuildLog } from './plugins/logging.js';
import { handleRaidJoin } from './plugins/raid.js';
import { handleMemberWelcomeJoin } from './plugins/welcome.js';

const reportInviteProblem = (err: unknown): null => {
  console.error('[RockHard Bot] Invite Tracker error:', err);
  return null;
};

const reportPlayerProblem = (err: unknown) => console.error('[RockHard Bot] Players error:', err);

/** Everything a real new member gets: credit for who invited them, the welcome message, automatic roles, and what Players get. */
export async function admitMember(member: GuildMember, cfg: GuildConfigDoc): Promise<void> {
  // Who invited someone is nice to know, but must never keep them from being welcomed.
  const invite = await creditInvite(member, cfg).catch(reportInviteProblem);
  await handleMemberWelcomeJoin(member, cfg, invite);
  await welcomePlayer(member, cfg).catch(reportPlayerProblem);
}

export async function handleMemberJoin(member: GuildMember, cfg: GuildConfigDoc): Promise<void> {
  // A Raid is reported as one event, so its accounts get no log of their own.
  if (await handleRaidJoin(member, cfg)) return forgetInviteCounts(member.guild.id);
  await noteInvite(member, cfg).catch(reportInviteProblem);

  if (!(await holdIfQuarantined(member, cfg))) {
    if (needsJoinVerification(member, cfg)) await startVerificationClock(member, cfg);
    else await admitMember(member, cfg);
  }
  await emitGuildLog({
    guild: member.guild,
    cfg,
    eventKey: 'memberJoin',
    title: tr(cfg, 'Member Joined'),
    description: tr(cfg, '<@{member}> (**{username}**) joined. Account created <t:{time}:R>.', {
      member: member.id,
      username: member.user.username,
      time: Math.floor(member.user.createdTimestamp / 1000),
    }),
  });
}

/** Discord's own rules screen was accepted. Only servers that wait for it still owe a welcome. */
export async function handleScreeningPassed(
  before: GuildMember | PartialGuildMember,
  after: GuildMember,
  cfg: GuildConfigDoc
): Promise<void> {
  if (!before.pending || after.pending) return;
  if (!cfg.welcome.waitForMembershipScreening || needsJoinVerification(after, cfg)) return;
  await handleMemberWelcomeJoin(after, cfg);
  await welcomePlayer(after, cfg).catch(reportPlayerProblem);
}

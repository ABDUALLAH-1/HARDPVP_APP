import type { GuildMember } from 'discord.js';
import type { GuildConfigDoc } from '../db/models/GuildConfig.js';
import { tr } from '../i18n/index.js';
import { welcomePlayer } from '../services/playerSync.js';
import { holdIfQuarantined } from '../services/quarantineService.js';
import { needsJoinVerification, startVerificationClock } from './plugins/joinVerification.js';
import { emitGuildLog } from './plugins/logging.js';
import { handleRaidJoin } from './plugins/raid.js';

const reportPlayerProblem = (err: unknown) => console.error('[RockHard Bot] Players error:', err);

/** What a member gets once they are let in: the roles and name that Players and Ranks give. */
export async function admitMember(member: GuildMember, cfg: GuildConfigDoc): Promise<void> {
  await welcomePlayer(member, cfg).catch(reportPlayerProblem);
}

export async function handleMemberJoin(member: GuildMember, cfg: GuildConfigDoc): Promise<void> {
  // A Raid is reported as one event, so its accounts get no log of their own.
  if (await handleRaidJoin(member, cfg)) return;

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

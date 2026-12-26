import type { Client, TextChannel } from 'discord.js';
import { ScheduledTaskModel } from '../db/models/System.js';
import { ModCaseModel } from '../db/models/Moderation.js';
import { getGuildConfig } from '../services/guildConfigCache.js';
import { deleteGuildData, isGuildDeletionDue } from '../services/guildDataService.js';
import { runAutoPurge } from '../services/tools/autoPurge.js';
import { syncAllSlashCommands } from '../services/tools/slashCustom.js';
import { runDailyBackups } from '../services/serverBackup.js';
import { syncPlayers } from '../services/playerSync.js';
import { renewQuarantine } from '../services/quarantineService.js';
import { pruneAntiNuke } from '../bot/plugins/antiNuke.js';
import { kickIfUnverified } from '../bot/plugins/joinVerification.js';
import { closeFinishedRaids } from '../bot/plugins/raid.js';
import { tr } from '../i18n/index.js';

export class TaskScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private client: Client | null = null;

  start(client: Client, pollMs = 15_000): void {
    this.client = client;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      void this.tick();
    }, pollMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.client = null;
  }

  async tick(): Promise<void> {
    if (this.running || !this.client) return;
    this.running = true;
    const { client } = this;
    const jobs: Array<[name: string, run: () => unknown]> = [
      ['tasks', () => this.processScheduledTasks()],
      ['raids', () => closeFinishedRaids(client)],
      ['anti-nuke', () => pruneAntiNuke()],
      [
        'auto-purge',
        () => void runAutoPurge(client).catch((err) => console.error('[RockHard Bot] Auto-purge failed:', err)),
      ],
      // Not waited for: Discord takes about a second for every changed member.
      ['players', () => void syncPlayers(client).catch((err) => console.error('[RockHard Bot] Players failed:', err))],
      ['slash custom commands', () => void syncAllSlashCommands(client)],
      ['backups', () => runDailyBackups(client)],
    ];
    try {
      for (const [name, run] of jobs) {
        try {
          await run();
        } catch (err) {
          // One job that fails must not keep the others from running.
          console.error(`[RockHard Bot Scheduler] The job "${name}" failed:`, err);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async processScheduledTasks(): Promise<void> {
    if (!this.client) return;
    const now = new Date();
    const dueTasks = await ScheduledTaskModel.find({
      status: 'pending',
      executeAt: { $lte: now },
    })
      .limit(50)
      .exec();

    for (const task of dueTasks) {
      try {
        if (task.kind === 'temp_ban_expire' && task.guildId) {
          const guild = await this.client.guilds.fetch(task.guildId).catch(() => null);
          if (!guild) {
            task.status = 'failed_perms';
            task.lastError = 'Guild unavailable';
            await task.save();
            continue;
          }
          const cfg = await getGuildConfig(task.guildId);
          await guild.members.unban(task.targetId, tr(cfg, 'The temporary ban ended'));
          if (task.caseNumber) {
            await ModCaseModel.updateOne(
              { guildId: task.guildId, caseNumber: task.caseNumber },
              { $set: { active: false } }
            );
          }
          task.status = 'done';
        } else if (task.kind === 'temp_mute_expire' && task.guildId) {
          const guild = await this.client.guilds.fetch(task.guildId).catch(() => null);
          const cfg = await getGuildConfig(task.guildId);
          const member = guild ? await guild.members.fetch(task.targetId).catch(() => null) : null;
          if (member) {
            if (cfg.moderation.mutedRoleId && member.roles.cache.has(cfg.moderation.mutedRoleId)) {
              await member.roles.remove(cfg.moderation.mutedRoleId, tr(cfg, 'The temporary mute ended'));
            }
            const caseDoc = task.caseNumber
              ? await ModCaseModel.findOne({ guildId: task.guildId, caseNumber: task.caseNumber })
              : null;
            if (caseDoc && caseDoc.savedRoles.length > 0) {
              const restorable = caseDoc.savedRoles.filter((rid: string) => guild?.roles.cache.has(rid));
              if (restorable.length > 0) {
                await member.roles.add(restorable, tr(cfg, 'The temporary mute ended')).catch(() => null);
              }
            }
          }
          task.status = 'done';
        } else if (task.kind === 'temp_lock_expire' && task.guildId && task.channelId) {
          const guild = await this.client.guilds.fetch(task.guildId).catch(() => null);
          const ch = guild ? await guild.channels.fetch(task.channelId).catch(() => null) : null;
          if (
            ch &&
            'permissionOverwrites' in ch &&
            ch.isTextBased() &&
            !ch.isDMBased() &&
            ch.guildId === task.guildId
          ) {
            const targetOverwriteId = (task.payload as { roleId?: string })?.roleId || guild?.id;
            if (targetOverwriteId) {
              await (ch as TextChannel).permissionOverwrites.edit(targetOverwriteId, {
                SendMessages: null,
              });
            }
          }
          task.status = 'done';
        } else if (task.kind === 'guild_data_delete' && task.guildId) {
          const client = this.client;
          const due = isGuildDeletionDue(task, client.user?.id, (id) => client.guilds.cache.has(id));
          if (due === 'not_ours') continue;
          if (due === 'delete') await deleteGuildData(task.guildId);
          task.status = due === 'delete' ? 'done' : 'cancelled';
        } else if (task.kind === 'quarantine_renew' && task.guildId) {
          const guild = this.client.guilds.cache.get(task.guildId);
          if (guild) await renewQuarantine(guild, task.targetId, await getGuildConfig(task.guildId));
          task.status = 'done';
        } else if (task.kind === 'verification_kick' && task.guildId) {
          const guild = this.client.guilds.cache.get(task.guildId);
          if (guild) await kickIfUnverified(guild, task.targetId, (task.payload as { joinedAt?: number })?.joinedAt);
          task.status = 'done';
        }
        task.attempts = (task.attempts ?? 0) + 1;
        await task.save();
      } catch (err) {
        task.attempts = (task.attempts ?? 0) + 1;
        task.lastError = err instanceof Error ? err.message : String(err);
        if (task.attempts >= 3) task.status = 'failed_perms';
        await task.save();
      }
    }
  }
}

export const taskScheduler = new TaskScheduler();

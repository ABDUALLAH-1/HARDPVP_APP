import type { Client } from 'discord.js';
import { ScheduledTaskModel } from '../db/models/System.js';
import { deleteGuildData, isGuildDeletionDue } from '../services/guildDataService.js';
import { syncAllSlashCommands } from '../services/tools/slashCustom.js';
import { sendBroadcasts } from '../services/broadcast.js';
import { carryOut } from '../services/desk.js';
import { updateStatus } from '../services/serverStatus.js';
import { keepPanels } from '../services/suggestions.js';
import { tellRoles } from '../services/staffRoles.js';
import { syncPlayers } from '../services/playerSync.js';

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
      // Not waited for: Discord takes about a second for every changed member.
      ['players', () => void syncPlayers(client).catch((err) => console.error('[RockHard Bot] Players failed:', err))],
      ['staff', () => void tellRoles(client).catch((err) => console.error('[RockHard Bot] Roles failed:', err))],
      ['desk', () => void carryOut(client).catch((err) => console.error('[RockHard Bot] The desk failed:', err))],
      ['status', () => void updateStatus(client).catch((err) => console.error('[RockHard Bot] Status failed:', err))],
      [
        'broadcasts',
        () => void sendBroadcasts(client).catch((err) => console.error('[RockHard Bot] Broadcasts failed:', err)),
      ],
      [
        'suggestions',
        () => void keepPanels(client).catch((err) => console.error('[RockHard Bot] Suggestions failed:', err)),
      ],
      ['slash custom commands', () => void syncAllSlashCommands(client)],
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
    const { client } = this;
    if (!client) return;
    // Tasks of features that are gone may still wait in the database, so only this kind is read.
    const dueTasks = await ScheduledTaskModel.find({
      kind: 'guild_data_delete',
      status: 'pending',
      executeAt: { $lte: new Date() },
    })
      .limit(50)
      .exec();

    for (const task of dueTasks) {
      try {
        const due = isGuildDeletionDue(task, client.user?.id, (id) => client.guilds.cache.has(id));
        if (due === 'not_ours') continue;
        if (due === 'delete') await deleteGuildData(task.guildId);
        task.status = due === 'delete' ? 'done' : 'cancelled';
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

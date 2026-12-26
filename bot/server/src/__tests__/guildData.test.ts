import mongoose from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GuildConfigModel } from '../db/models/GuildConfig.js';
import { ScheduledTaskModel } from '../db/models/System.js';
import {
  deleteGuildData,
  GUILD_DATA_RETENTION_MS,
  isGuildDeletionDue,
  reconcileDepartedGuilds,
  scheduleGuildDataDeletion,
} from '../services/guildDataService.js';

const GUILD = '111111111111111111';
const STAYED = '111111111111111112';
const BOT = '888888888888888888';

afterEach(() => vi.restoreAllMocks());

describe('deleting a server that removed the bot', () => {
  it('is scheduled 30 days ahead and remembers which bot was removed', async () => {
    const upsert = vi.spyOn(ScheduledTaskModel, 'updateOne').mockResolvedValue({} as never);
    const now = new Date('2026-12-24T00:00:00Z');
    await scheduleGuildDataDeletion(GUILD, BOT, now);
    const [filter, update] = upsert.mock.calls[0] as unknown as [object, { $setOnInsert: Record<string, unknown> }];
    expect(filter).toEqual({ kind: 'guild_data_delete', guildId: GUILD, status: 'pending' });
    expect(update.$setOnInsert.payload).toEqual({ botId: BOT });
    expect((update.$setOnInsert.executeAt as Date).getTime()).toBe(now.getTime() + 30 * 86_400_000);
    expect(GUILD_DATA_RETENTION_MS).toBe(30 * 86_400_000);
  });

  it('removes the server from every collection that stores a server ID', async () => {
    const calls = new Map<string, unknown>();
    const guildModels = Object.values(mongoose.models).filter((m) => m.schema.path('guildId'));
    expect(guildModels.length).toBeGreaterThanOrEqual(4);
    for (const model of guildModels) {
      vi.spyOn(model, 'deleteMany').mockImplementation(((filter: unknown) => {
        calls.set(model.modelName, filter);
        return Promise.resolve({ deletedCount: 1 });
      }) as never);
    }
    const config = vi.spyOn(GuildConfigModel, 'deleteOne').mockResolvedValue({} as never);

    await deleteGuildData(GUILD);

    expect([...calls.keys()].sort()).toEqual(guildModels.map((m) => m.modelName).sort());
    for (const filter of calls.values()) expect(filter).toMatchObject({ guildId: GUILD });
    expect(config).toHaveBeenCalledWith({ _id: GUILD });
  });

  it('keeps the running deletion task', async () => {
    for (const m of Object.values(mongoose.models)) {
      if (m.schema.path('guildId')) vi.spyOn(m, 'deleteMany').mockResolvedValue({} as never);
    }
    vi.spyOn(GuildConfigModel, 'deleteOne').mockResolvedValue({} as never);
    await deleteGuildData(GUILD);
    expect(ScheduledTaskModel.deleteMany).toHaveBeenCalledWith({
      guildId: GUILD,
      kind: { $ne: 'guild_data_delete' },
    });
  });

  it('refuses anything that is not one exact server ID', async () => {
    await expect(deleteGuildData('')).rejects.toThrow();
    await expect(deleteGuildData(undefined as never)).rejects.toThrow();
  });

  it('is only due for the bot that was removed, and only while it is still gone', () => {
    const task = { guildId: GUILD, payload: { botId: BOT } };
    expect(isGuildDeletionDue(task, BOT, () => false)).toBe('delete');
    expect(isGuildDeletionDue(task, BOT, () => true)).toBe('cancel');
    expect(isGuildDeletionDue(task, '777777777777777777', () => false)).toBe('not_ours');
  });
});

describe('servers that left while the bot was offline', () => {
  it('are scheduled, and servers still here are cancelled', async () => {
    vi.spyOn(GuildConfigModel, 'updateMany').mockResolvedValue({} as never);
    vi.spyOn(GuildConfigModel, 'find').mockReturnValue({
      select: () => ({ lean: async () => [{ _id: GUILD }] }),
    } as never);
    const scheduled = vi.spyOn(ScheduledTaskModel, 'updateOne').mockResolvedValue({} as never);
    const cancelled = vi.spyOn(ScheduledTaskModel, 'updateMany').mockResolvedValue({} as never);

    await reconcileDepartedGuilds([STAYED], BOT);

    expect(GuildConfigModel.find).toHaveBeenCalledWith({ botId: BOT, _id: { $nin: [STAYED] } });
    expect(scheduled).toHaveBeenCalledTimes(1);
    expect(cancelled.mock.calls[0]![0]).toMatchObject({ guildId: { $in: [STAYED] }, status: 'pending' });
  });

  it('does nothing when Discord reports no servers at all', async () => {
    const find = vi.spyOn(GuildConfigModel, 'find');
    await reconcileDepartedGuilds([], BOT);
    expect(find).not.toHaveBeenCalled();
  });
});

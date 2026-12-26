import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Client } from 'discord.js';
import mongoose from 'mongoose';
import { createApiServer } from '../api/server.js';
import { AutoReplyModel, CustomCommandModel, SavedMessageModel } from '../db/models/Automation.js';
import { GuildConfigModel, allocateCaseNumber } from '../db/models/GuildConfig.js';
import { ModCaseModel } from '../db/models/Moderation.js';
import { UsageLogModel, UserPreferenceModel, UserSessionModel } from '../db/models/System.js';
import { editModCaseReason, voidModCase } from '../services/caseService.js';
import { clearGuildConfigCache, getGuildConfig, updateGuildConfig } from '../services/guildConfigCache.js';

function makeGuildStub(guildId: string, userId: string) {
  const rolesCache = new Map();
  return {
    id: guildId,
    name: 'Test Guild',
    ownerId: userId,
    memberCount: 10,
    premiumTier: 0,
    premiumSubscriptionCount: 0,
    iconURL: () => null,
    channels: { cache: new Map() },
    roles: { cache: rolesCache },
    emojis: { cache: new Map() },
    stickers: { cache: new Map() },
    members: {
      me: { roles: { highest: { position: 10 } } },
      fetch: vi.fn().mockResolvedValue({
        id: userId,
        permissions: { has: () => true },
        roles: { cache: rolesCache, highest: { position: 5 } },
      }),
    },
  };
}

function makeDiscordClientStub(guildId: string, userId: string): Client {
  const guildsMap = new Map([[guildId, makeGuildStub(guildId, userId)]]);
  return {
    isReady: () => true,
    ws: { ping: 12 },
    guilds: { cache: guildsMap },
  } as unknown as Client;
}

describe('Mongoose findOneAndUpdate returnDocument migration', () => {
  const guildId = '111111111111111111';
  const userId = '222222222222222222';
  const docId = '507f1f77bcf86cd799439011';
  let emitWarningSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    mongoose.set('bufferTimeoutMS', 500);
    clearGuildConfigCache();
    emitWarningSpy = vi.spyOn(process, 'emitWarning').mockImplementation(() => {});

    vi.spyOn(UserSessionModel.collection, 'findOne').mockResolvedValue({
      _id: 'test-sess',
      userId,
      username: 'tester',
      globalName: 'Tester',
      avatar: null,
      accessToken: 'tok',
      scopes: ['identify', 'guilds'],
      expiresAt: new Date(Date.now() + 3600_000),
    } as never);

    vi.spyOn(UsageLogModel, 'create').mockResolvedValue({} as never);
    vi.spyOn(GuildConfigModel.collection, 'findOne').mockResolvedValue(null);
    vi.spyOn(GuildConfigModel.collection, 'findOneAndUpdate').mockResolvedValue({
      _id: guildId,
      caseCounter: 7,
      core: {
        prefix: '!',
        enablePrefixCommands: true,
        ignoredChannels: [],
        ignoredRoles: [],
        restrictToMods: false,
        restrictSayToMods: true,
        useDiscordReply: false,
        respondWithEmbeds: false,
        botProfile: { nickname: '', avatarUrl: '', bannerUrl: '', bio: '' },
      },
      dashboardPermissions: { lockToOwnerOnly: false, managerRoles: [], entries: [] },
      commands: {},
      enabledPlugins: {},
    } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function assertNoMongooseNewOptionWarnings() {
    const mongooseWarnings = emitWarningSpy.mock.calls
      .map(([msg]) => String(msg))
      .filter((msg) => msg.includes('returnDocument') || msg.includes('`new` option'));
    expect(mongooseWarnings).toEqual([]);
  }

  it('allocates case numbers using returnDocument: after without Mongoose deprecation warning', async () => {
    const caseNum = await allocateCaseNumber(guildId);

    expect(caseNum).toBe(7);
    assertNoMongooseNewOptionWarnings();
  });

  it('loads and updates guild config via GuildConfigCache without Mongoose deprecation warning', async () => {
    const initial = await getGuildConfig(guildId);
    expect(initial._id).toBe(guildId);

    const updated = await updateGuildConfig(guildId, { $set: { 'core.prefix': '?' } });
    expect(updated._id).toBe(guildId);
    assertNoMongooseNewOptionWarnings();
  });

  it('edits and voids moderation cases in CaseService without Mongoose deprecation warning', async () => {
    const spy = vi
      .spyOn(ModCaseModel.collection, 'findOneAndUpdate')
      .mockResolvedValue({ guildId, caseNumber: 1, reason: 'updated', voided: true } as never);

    await editModCaseReason(guildId, 1, 'updated');
    await voidModCase(guildId, 1, userId);

    expect(spy).toHaveBeenCalledTimes(2);
    for (const call of spy.mock.calls) {
      expect(call[2]).toMatchObject({ returnDocument: 'after' });
    }
    assertNoMongooseNewOptionWarnings();
  });

  it('handles auth and plugin API update routes without Mongoose deprecation warning', async () => {
    const prefSpy = vi.spyOn(UserPreferenceModel.collection, 'findOneAndUpdate').mockResolvedValue({
      _id: userId,
      pinnedGuildIds: [],
      lastGuildId: null,
      showQuickReturn: true,
      language: 'en',
      theme: 'dark',
    } as never);
    const ccSpy = vi
      .spyOn(CustomCommandModel.collection, 'findOneAndUpdate')
      .mockResolvedValue({ _id: docId, guildId, name: 'hi' } as never);
    const arSpy = vi
      .spyOn(AutoReplyModel.collection, 'findOneAndUpdate')
      .mockResolvedValue({ _id: docId, guildId, name: 'ar' } as never);
    const msgSpy = vi
      .spyOn(SavedMessageModel.collection, 'findOneAndUpdate')
      .mockResolvedValue({ _id: docId, guildId, name: 'msg' } as never);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('discord.com/api/v10/users/@me/guilds')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const app = await createApiServer(makeDiscordClientStub(guildId, userId));
    const authHeaders = { authorization: 'Bearer test-sess' };

    const responses = [
      await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: authHeaders }),
      await app.inject({
        method: 'PATCH',
        url: '/api/v1/auth/preferences',
        headers: authHeaders,
        payload: { theme: 'dark' },
      }),
      await app.inject({
        method: 'PUT',
        url: `/api/v1/guilds/${guildId}/custom-commands/${docId}`,
        headers: authHeaders,
        payload: { name: 'hi', response: { mode: 'text', content: 'hello' } },
      }),
      await app.inject({
        method: 'PUT',
        url: `/api/v1/guilds/${guildId}/auto-replies/${docId}`,
        headers: authHeaders,
        payload: {
          name: 'ar',
          responseType: 'message',
          triggers: [{ type: 'text', value: 'hi', wildcard: false }],
          message: { mode: 'text', content: 'yo' },
        },
      }),
      await app.inject({
        method: 'PUT',
        url: `/api/v1/guilds/${guildId}/messages/${docId}`,
        headers: authHeaders,
        payload: { name: 'msg' },
      }),
    ];

    await app.close();

    for (const r of responses) {
      expect(r.statusCode, `${r.raw.req.url}: ${r.body}`).toBe(200);
    }
    expect(prefSpy).toHaveBeenCalledTimes(2);
    expect(ccSpy).toHaveBeenCalledTimes(1);
    expect(arSpy).toHaveBeenCalledTimes(1);
    expect(msgSpy).toHaveBeenCalledTimes(1);
    assertNoMongooseNewOptionWarnings();
  }, 30_000); // boots the whole API server, which is slow on cold module loads
});

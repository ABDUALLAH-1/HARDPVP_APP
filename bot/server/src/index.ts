import { Events } from 'discord.js';
import { createApiServer } from './api/server.js';
import { createDiscordClient, syncApplicationCommands } from './bot/client.js';
import { leaveStrangers } from './bot/homeServer.js';
import { wireBotEvents } from './bot/wireEvents.js';
import { describeEnvProblems, loadEnv } from './config/env.js';
import { connectDb, disconnectDb } from './db/connection.js';
import { taskScheduler } from './scheduler/taskScheduler.js';
import { getGuildConfig } from './services/guildConfigCache.js';
import { reconcileDepartedGuilds } from './services/guildDataService.js';
import { reconcileTickets } from './services/ticketService.js';
import { encryptStoredSessionTokens } from './services/tokenCrypto.js';

// A single failed promise (Discord 50013, a DB blip) must never take the whole bot down.
process.on('unhandledRejection', (reason) => {
  console.error('[RockHard Bot] Unhandled promise rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[RockHard Bot] Uncaught exception:', err);
});

async function bootstrap() {
  const env = loadEnv();
  console.log(`[RockHard Bot] Booting in ${env.nodeEnv} mode (port=${env.port}, db=${env.mongodbDbName})`);
  for (const problem of describeEnvProblems(env)) {
    console.warn(`[RockHard Bot] Config: ${problem}`);
  }

  if (env.mongodbUri) {
    await connectDb(env.mongodbUri, env.mongodbDbName, env.mongodbDnsServers);
    console.log(`[RockHard Bot] Connected cleanly to MongoDB database "${env.mongodbDbName}"`);
    try {
      const upgraded = await encryptStoredSessionTokens();
      if (upgraded > 0) console.log(`[RockHard Bot] Encrypted stored Discord tokens for ${upgraded} session(s)`);
    } catch (err) {
      console.error('[RockHard Bot] Could not encrypt stored Discord tokens:', err);
    }
  } else {
    console.warn('[RockHard Bot] MONGODB_URI not configured; running without persistent database');
  }

  const client = createDiscordClient();
  client.on(Events.Error, (err) => console.error('[RockHard Bot] Discord client error:', err));
  client.on(Events.ShardError, (err, shardId) => console.error(`[RockHard Bot] Shard ${shardId} error:`, err));
  client.on(Events.Warn, (msg) => console.warn('[RockHard Bot] Discord warning:', msg));
  wireBotEvents(client);

  const api = await createApiServer(client);
  await api.listen({ port: env.port, host: env.host });
  console.log(`[RockHard Bot] Web & API server listening on http://${env.host}:${env.port}`);

  if (env.discordToken) {
    client.once(Events.ClientReady, async () => {
      console.log(`[RockHard Bot] Discord bot online as ${client.user?.tag}`);
      await leaveStrangers(client);
      if (env.discordClientId) {
        try {
          const count = await syncApplicationCommands(env.discordToken, env.discordClientId);
          console.log(`[RockHard Bot] Registered ${count} slash & context commands`);
        } catch (err) {
          console.error('[RockHard Bot] Command registration failed:', err);
        }
      }
      if (env.mongodbUri) {
        await reconcileDepartedGuilds([...client.guilds.cache.keys()], client.user!.id).catch((err) =>
          console.error('[RockHard Bot] Could not check for servers that removed the bot:', err)
        );
        await reconcileTickets(client, getGuildConfig).catch((err) =>
          console.error('[RockHard Bot] Could not check open tickets:', err)
        );
      }
      taskScheduler.start(client);
    });
    await client.login(env.discordToken);
  } else {
    console.warn('[RockHard Bot] DISCORD_TOKEN not set; web dashboard started in standby mode');
  }

  const shutdown = async () => {
    taskScheduler.stop();
    await api.close().catch(() => null);
    await client.destroy();
    await disconnectDb().catch(() => null);
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('[RockHard Bot] Fatal startup error:', err);
  process.exit(1);
});

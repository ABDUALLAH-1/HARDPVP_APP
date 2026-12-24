import { Backend } from './backend.ts';
import { loadConfig } from './config.ts';
import { createServer } from './http/server.ts';

const log = (message: string, detail?: unknown): void => {
  const time = new Date().toISOString();
  if (detail === undefined) console.log(time, message);
  else console.error(time, message, detail);
};

const config = loadConfig();
const backend = new Backend(config, { log });
await backend.open();
const app = await createServer(backend);
await app.listen({ port: config.PORT, host: config.HOST });
log(`HARDPVP backend is listening on port ${config.PORT}`);
if (!config.ERLC_SERVER_KEY) log('ERLC_SERVER_KEY is not set: the game server is not connected');
if (!config.DISCORD_CLIENT_ID) log('Discord sign-in is not set up');
if (!config.LIVEKIT_URL) log('Voice is not set up');

let closing = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    if (closing) return;
    closing = true;
    log('Shutting down');
    await app.close();
    await backend.close();
    process.exit(0);
  });
}
process.on('unhandledRejection', (error) => log('Unhandled rejection', error));

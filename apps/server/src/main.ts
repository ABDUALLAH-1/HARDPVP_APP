import { WebSocket } from 'ws';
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
try {
  await backend.open();
} catch (error) {
  // Atlas only lets in addresses it knows, and the host's address is not shown anywhere else.
  const address = await fetch('https://api.ipify.org', { signal: AbortSignal.timeout(5_000) })
    .then((response) => response.text())
    .catch(() => null);
  throw new Error(
    `The database cannot be reached: ${(error as Error).message}\n` +
      'Check the user name and password in MONGODB_URI.' +
      (address ? ` In MongoDB Atlas, Network Access has to include ${address}` : ''),
  );
}
const app = await createServer(backend);
await app.listen({ port: config.PORT, host: config.HOST });
log(`HARDPVP backend is listening on port ${config.PORT}`);
if (!config.ERLC_SERVER_KEY) log('ERLC_SERVER_KEY is not set: the game server is not connected');
if (!config.DISCORD_CLIENT_ID) log('Discord sign-in is not set up');
if (!config.LIVEKIT_URL) log('Voice is not set up');

/** Goes out and back in through the public address, because a proxy can block what works locally. */
async function checkAddress(): Promise<void> {
  const base = config.PUBLIC_URL.replace(/\/$/, '');
  try {
    const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await new Promise<void>((resolve, reject) => {
      const socket = new WebSocket(`${base.replace(/^http/, 'ws')}/ws`);
      const timer = setTimeout(() => reject(new Error('live connections get no answer')), 10_000);
      socket.on('open', () => socket.send(JSON.stringify({ t: 'ping', id: 1 })));
      socket.on('message', () => {
        clearTimeout(timer);
        socket.close();
        resolve();
      });
      socket.on('error', reject);
    });
    log(`${base} works, live connections included`);
  } catch (error) {
    log(`${base} does not work from outside: ${(error as Error).message}`);
  }
}
if (config.PUBLIC_URL.startsWith('https://')) setTimeout(() => void checkAddress(), 3_000);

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

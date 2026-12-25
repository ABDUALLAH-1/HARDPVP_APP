// Entry point on the server (`node .`): installs a newer release if there is one, then starts RockHard Bot.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { markHealthy, rollBackIfFailing, updateToLatest } from './updater.mjs';

const HEALTHY_AFTER_MS = 60_000;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

try {
  if (!rollBackIfFailing(root)) await updateToLatest(root, { repo: 'ABDUALLAH-1/HARDPVP_APP' });
} catch (err) {
  // Never let a deploy problem keep the bot offline: start the version that is here.
  console.error(`[Deploy] Update skipped: ${err instanceof Error ? err.message : err}`);
}

setTimeout(() => {
  try {
    markHealthy(root);
  } catch (err) {
    console.error('[Deploy] Could not save the deploy state:', err);
  }
}, HEALTHY_AFTER_MS).unref();

await import(pathToFileURL(path.join(root, 'server/dist/index.js')).href);

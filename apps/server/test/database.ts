import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Tests that need a database use TEST_MONGODB_URI, or start the mongod named in MONGOD.
 * With neither they are skipped.
 */
export default async function setup(): Promise<(() => Promise<void>) | undefined> {
  if (process.env.TEST_MONGODB_URI || !process.env.MONGOD) return undefined;
  const dir = await mkdtemp(join(tmpdir(), 'hardpvp-db-'));
  const port = 27_100 + Math.floor(Math.random() * 800);
  const mongod = spawn(process.env.MONGOD, ['--dbpath', dir, '--port', String(port), '--bind_ip', '127.0.0.1'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((resolve, reject) => {
    mongod.stdout.on('data', (data) => String(data).includes('Waiting for connections') && resolve());
    mongod.on('exit', () => reject(new Error('mongod stopped before it was ready')));
  });
  process.env.TEST_MONGODB_URI = `mongodb://127.0.0.1:${port}`;
  return async () => {
    mongod.removeAllListeners('exit');
    mongod.kill();
    await new Promise((resolve) => mongod.on('exit', resolve));
    await rm(dir, { recursive: true, force: true });
  };
}

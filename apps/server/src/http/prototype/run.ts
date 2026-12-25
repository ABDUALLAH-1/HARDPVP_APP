// PROTOTYPE, throwaway. Shows the page with example server states, without a database: `npm run prototype:website`.
// With a folder as argument it writes a copy there that can be opened or hosted anywhere.
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { GameServerStatus } from '@hardpvp/shared';
import type { View } from './facts.ts';
import { prototypeFile, prototypeNames, prototypePage } from './index.ts';

const folder = process.argv[2];
const empty: GameServerStatus = { state: 'empty', name: 'HARDPVP', players: 0, maxPlayers: 40, waiting: 0, joinUrl: null, appPlayers: 0, liveMatches: 0, queued: 0, queueOpen: true, updatedAt: 0 };
const view: View = {
  base: folder ? 'https://hardpvp.awtadlabs.com' : '',
  links: { website: '', discord: process.env.DISCORD_INVITE_URL || null, dashboard: '/dashboard' },
  statuses: [
    { name: 'busy server', status: { ...empty, state: 'online', players: 23, liveMatches: 5, queued: 4 } },
    { name: 'quiet server', status: { ...empty, state: 'online', players: 3, queued: 1 } },
    { name: 'full server', status: { ...empty, state: 'online', players: 40, waiting: 6, liveMatches: 9, queued: 7 } },
    { name: 'empty server', status: empty },
    { name: 'server not reached', status: { ...empty, state: 'unreachable' } },
  ],
};
if (folder) {
  await mkdir(`${folder}/prototype`, { recursive: true });
  await writeFile(`${folder}/index.html`, prototypePage(view));
  for (const name of prototypeNames) await writeFile(`${folder}/prototype/${name}`, (await prototypeFile(name))!.body);
} else {
  createServer(async (request, response) => {
    const path = new URL(request.url!, 'http://localhost').pathname;
    const file = await prototypeFile(path.replace('/prototype/', ''));
    if (path === '/') response.setHeader('content-type', 'text/html; charset=utf-8').end(prototypePage(view));
    else if (file) response.setHeader('content-type', file.type).end(file.body);
    else response.writeHead(404).end();
  }).listen(20060, () => console.log('http://localhost:20060/?variant=A'));
}

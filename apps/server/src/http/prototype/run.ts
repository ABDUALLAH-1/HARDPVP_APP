// PROTOTYPE, throwaway. Shows the variants without a database: `npm run prototype:website`.
// With a folder as argument it writes a copy there that can be opened or hosted anywhere.
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { View } from './facts.ts';
import { prototypeFile, prototypeNames, prototypePage } from './index.ts';

const folder = process.argv[2];
const view: View = {
  base: folder ? 'https://hardpvp.awtadlabs.com' : '',
  links: { website: '', discord: process.env.DISCORD_INVITE_URL || null, dashboard: '/dashboard' },
  status: { state: 'empty', name: 'HARDPVP', players: 0, maxPlayers: 40, waiting: 0, joinUrl: null, appPlayers: 0, liveMatches: 0, queued: 0, queueOpen: true, updatedAt: 0 },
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

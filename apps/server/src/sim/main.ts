import { createServer } from 'node:http';
import { SimWorld } from './world.ts';

/**
 * Runs the stand-in ER:LC server on its own, for trying the backend and the app without Roblox.
 * Besides the real API it answers POST /sim with {"do":"join|leave|move|kill|fall|hurt|type|call", ...}.
 */
const port = Number(process.env.SIM_PORT ?? 20100);
const world = new SimWorld({
  commandEveryMs: Number(process.env.SIM_COMMAND_MS ?? 5_000),
  multiTarget: process.env.SIM_MULTI !== 'false',
  readsPerWindow: Number(process.env.SIM_READS ?? 35),
});
setInterval(() => world.advance(), 200);

createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const path = request.url ?? '/';
  let result: { status: number; headers: Record<string, string>; body: unknown };
  if (path === '/sim') {
    const order = body ? JSON.parse(body) : {};
    let answer: unknown = true;
    if (order.do === 'join') answer = world.join(String(order.id), String(order.name));
    if (order.do === 'leave') world.leave(String(order.id));
    if (order.do === 'move') world.move(String(order.id), Number(order.x), Number(order.z));
    if (order.do === 'kill') answer = world.kill(String(order.killer), String(order.victim));
    if (order.do === 'fall') world.fall(String(order.id));
    if (order.do === 'hurt') world.hurt(String(order.id), Number(order.amount));
    if (order.do === 'type') world.type(String(order.id), String(order.command));
    if (order.do === 'call') world.callMod(String(order.id));
    if (order.do === 'staff') Object.assign(world, order.staff);
    result = { status: 200, headers: {}, body: { answer, players: [...world.players.values()], commands: world.commands.slice(-50), messages: Object.fromEntries(world.messages) } };
  } else result = world.handle(request.method ?? 'GET', path, body);
  response.writeHead(result.status, { 'content-type': 'application/json', ...result.headers });
  response.end(JSON.stringify(result.body));
}).listen(port, () => console.log(`Simulated ER:LC server on http://localhost:${port}`));

import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dashboardForward, isDashboard } from '../src/http/dashboard.ts';

let bot: http.Server;
let front: http.Server;
let base: string;
let seen: http.IncomingMessage[];

const listen = (server: http.Server) =>
  new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));

beforeEach(async () => {
  seen = [];
  bot = http.createServer(async (request, response) => {
    seen.push(request);
    if (request.url === '/api/cut') {
      response.writeHead(200, { 'content-length': '100' });
      response.write('half');
      return setTimeout(() => response.destroy(), 20);
    }
    let body = '';
    for await (const part of request) body += part;
    response.writeHead(302, { location: '/dashboard/1', 'set-cookie': ['a=1', 'b=2'] });
    response.end(`${request.method} ${request.url} ${body}`);
  });
  front = http.createServer(dashboardForward(await listen(bot)));
  base = `http://127.0.0.1:${await listen(front)}`;
});
afterEach(() => {
  for (const server of [front, bot]) {
    server.closeAllConnections();
    server.close();
  }
});

describe('the dashboard behind the backend', () => {
  it('takes only the addresses of the bot', () => {
    for (const url of ['/dashboard', '/dashboard/1/setup', '/api/v1/auth/me', '/assets/x.js', '/docs', '/docs?x', '/favicon.svg', '/verify/a.b'])
      expect(isDashboard(url), url).toBe(true);
    for (const url of ['/', '/v1/me', '/ws', '/health', '/auth/discord/callback', '/privacy', '/documents', '/apis', '/dashboards'])
      expect(isDashboard(url), url).toBe(false);
  });

  it('passes on the request and the answer as they are', async () => {
    const answer = await fetch(`${base}/api/v1/save?x=1`, {
      method: 'PATCH',
      body: 'سلام',
      headers: { cookie: 'rh_session=s' },
      redirect: 'manual',
    });
    expect(answer.status).toBe(302);
    expect(answer.headers.get('location')).toBe('/dashboard/1');
    expect(answer.headers.getSetCookie()).toEqual(['a=1', 'b=2']);
    expect(await answer.text()).toBe('PATCH /api/v1/save?x=1 سلام');
    expect(seen[0]!.headers).toMatchObject({ cookie: 'rh_session=s', 'x-forwarded-for': '127.0.0.1' });
  });

  it('says so when the bot is not running, and comes back with it', async () => {
    const { port } = bot.address() as AddressInfo;
    bot.closeAllConnections();
    await new Promise((resolve) => bot.close(resolve));
    const page = await fetch(`${base}/dashboard`);
    expect(page.status).toBe(503);
    expect(page.headers.get('content-type')).toContain('text/html');
    expect(await (await fetch(`${base}/api/v1/auth/me`)).json()).toMatchObject({ error: 'BOT_OFFLINE' });
    await new Promise<void>((resolve) => bot.listen(port, '127.0.0.1', resolve));
    expect((await fetch(`${base}/dashboard`, { redirect: 'manual' })).status).toBe(302);
  });

  it('survives a bot that stops in the middle of an answer', async () => {
    await expect(fetch(`${base}/api/cut`).then((r) => r.text())).rejects.toThrow();
    expect((await fetch(`${base}/dashboard`, { redirect: 'manual' })).status).toBe(302);
  });
});

import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { noticePage } from './website/pages.ts';

/** The addresses of RockHard Bot. The host has one public port, so the backend passes these on (docs/adr/0005). */
const OWNED = /^\/(?:(?:dashboard|api|assets|docs|forms|appeal|verify)(?:[/?]|$)|favicon\.svg(?:\?|$))/;
const MAX_AT_ONCE = 100;
const ANSWER_MS = 60_000;
/** These belong to one connection and are not passed on. */
const HOP = ['connection', 'keep-alive', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade'];

const withoutHop = (headers: http.IncomingHttpHeaders): http.OutgoingHttpHeaders =>
  Object.fromEntries(Object.entries(headers).filter(([name]) => !HOP.includes(name)));

export const isDashboard = (url: string): boolean => OWNED.test(url);

/** Hands requests to the bot on this machine. It never throws: without the bot, visitors get a page that says so. */
export function dashboardForward(port: number): (request: IncomingMessage, response: ServerResponse) => void {
  const agent = new http.Agent({ keepAlive: true, maxSockets: MAX_AT_ONCE });
  let running = 0;

  const unavailable = (request: IncomingMessage, response: ServerResponse): void => {
    if (response.headersSent) return void response.destroy();
    const message = 'The dashboard is not running right now. It starts by itself, so try again in a minute.';
    const api = request.url!.startsWith('/api/');
    response.writeHead(503, {
      'content-type': api ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'retry-after': '30',
    });
    response.end(api ? JSON.stringify({ error: 'BOT_OFFLINE', message }) : noticePage('The dashboard is starting', message));
  };

  return (request, response) => {
    if (running >= MAX_AT_ONCE) return unavailable(request, response);
    running++;
    response.once('close', () => running--);

    const headers = withoutHop(request.headers);
    headers['x-forwarded-for'] ??= request.socket.remoteAddress;
    // A body of unknown length is sent on in pieces, as it came.
    if (request.headers['transfer-encoding']) headers['transfer-encoding'] = 'chunked';
    const onward = http.request({ host: '127.0.0.1', port, agent, method: request.method, path: request.url, headers, timeout: ANSWER_MS });
    onward.on('response', (answer) => {
      response.writeHead(answer.statusCode ?? 502, withoutHop(answer.headers));
      answer.on('error', () => response.destroy());
      answer.pipe(response);
    });
    onward.on('timeout', () => onward.destroy(new Error('No answer')));
    onward.on('error', () => unavailable(request, response));
    response.on('close', () => onward.destroy());
    request.pipe(onward);
  };
}

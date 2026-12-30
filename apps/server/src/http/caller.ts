import { isIP } from 'node:net';
import type { IncomingHttpHeaders } from 'node:http';

/**
 * Who a request comes from, for counting. Cloudflare stands in front and writes the caller's address in its own header.
 * X-Forwarded-For, which `request.ip` reads, starts with whatever the caller sent, so it only counts without that header.
 */
export function addressOf(headers: IncomingHttpHeaders, ip: string): string {
  const named = headers['cf-connecting-ip'];
  const address = typeof named === 'string' && isIP(named) ? named : ip;
  if (isIP(address) !== 6 || address.includes('.')) return address;
  // One home has a whole /64 to pick addresses from.
  const [head = '', tail] = address.split('::');
  const before = head ? head.split(':') : [];
  const after = tail ? tail.split(':') : [];
  const gap = tail === undefined ? [] : Array<string>(Math.max(0, 8 - before.length - after.length)).fill('0');
  return [...before, ...gap, ...after].slice(0, 4).join(':');
}

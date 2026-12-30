import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Backend } from '../src/backend.ts';
import { loadConfig } from '../src/config.ts';
import { createServer } from '../src/http/server.ts';
import { Auth } from '../src/services/auth.ts';

/** What one person with a script can do to everybody else. */
let app: FastifyInstance;

beforeEach(async () => {
  const config = loadConfig({ MONGODB_URI: 'unused', DISCORD_CLIENT_ID: 'x', DISCORD_CLIENT_SECRET: 'y' });
  app = await createServer({
    config,
    auth: new Auth(config, {} as never, {} as never, Date.now),
    status: () => ({ state: 'empty' }),
    log: () => {},
  } as unknown as Backend);
});
afterEach(() => app.close());

/** A request as Cloudflare hands it on. `forged` is what the caller wrote in front of their own address. */
const from = (address: string, more: Record<string, string> = {}, forged?: string) => ({
  'cf-connecting-ip': address,
  'x-forwarded-for': forged ? `${forged}, ${address}` : address,
  ...more,
});
const get = async (headers: Record<string, string>) => (await app.inject({ url: '/health', headers })).statusCode;
const signIn = (headers: Record<string, string>) =>
  app.inject({ method: 'POST', url: '/v1/auth/discord', headers, payload: { challenge: 'a'.repeat(43), port: 5000 } });
const passed = async (times: number, request: (i: number) => Promise<number>) => {
  let count = 0;
  for (let i = 0; i < times; i++) if ((await request(i)) === 200) count++;
  return count;
};
const madeUp = (i: number) => ({ authorization: `Bearer ${String(i).padStart(43, 'x')}` });

describe('one person against everybody', () => {
  it('cannot use up what all players share by asking too much', async () => {
    expect(await passed(3_000, () => get(from('203.0.113.9')))).toBeLessThan(500);
    expect(await get(from('198.51.100.7'))).toBe(200);
  });

  it('gets no new allowance from a made-up sign-in token', async () => {
    expect(await passed(3_000, (i) => get(from('203.0.113.9', madeUp(i))))).toBeLessThan(500);
    expect(await passed(3_000, (i) => get(from('203.0.113.9', { authorization: `Bearer ${i}${'x'.repeat(15_000)}` })))).toBeLessThan(100);
    expect(await get(from('198.51.100.7'))).toBe(200);
  });

  it('gets no new allowance from another address of the same IPv6 home', async () => {
    expect(await passed(100, async (i) => (await signIn(from(`2001:db8:1:2::${i.toString(16)}`))).statusCode)).toBe(30);
    expect((await signIn(from('2001:db8:1:3::1'))).statusCode).toBe(200);
  });

  it('cannot try to sign in more often by forging its address', async () => {
    expect(await passed(100, async (i) => (await signIn(from('203.0.113.9', {}, `10.0.${i}.1`))).statusCode)).toBe(30);
  });
});

describe('a visit without encryption', () => {
  it('is sent to https, and browsers are told to stay there', async () => {
    const config = loadConfig({ MONGODB_URI: 'unused', PUBLIC_URL: 'https://hardpvp.example' });
    const secure = await createServer({ config, status: () => ({ state: 'empty' }), log: () => {} } as unknown as Backend);
    const visit = (scheme: string) => secure.inject({ url: '/health?a=1', headers: { 'cf-visitor': JSON.stringify({ scheme }) } });
    const plain = await visit('http');
    expect([plain.statusCode, plain.headers.location]).toEqual([308, 'https://hardpvp.example/health?a=1']);
    const encrypted = await visit('https');
    expect(encrypted.statusCode).toBe(200);
    expect(encrypted.headers['strict-transport-security']).toBe('max-age=15552000');
    await secure.close();
  });
});

describe('the list of open sign-ins', () => {
  it('is never filled by one address', () => {
    const config = loadConfig({ MONGODB_URI: 'unused', DISCORD_CLIENT_ID: 'x', DISCORD_CLIENT_SECRET: 'y' });
    const auth = new Auth(config, {} as never, {} as never, () => 0);
    const begin = (address: string) => auth.begin('discord', { challenge: 'c', port: 5000 }, null, address);
    for (let i = 0; i < 2_100; i++) begin('203.0.113.9');
    expect(() => begin('198.51.100.7')).not.toThrow();
  });
});

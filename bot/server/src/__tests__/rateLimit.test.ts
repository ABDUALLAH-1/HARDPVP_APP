import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../api/rateLimit.js';

describe('the limit of the dashboard', () => {
  it('counts the address Cloudflare names, not the one the caller claims', async () => {
    const app = Fastify({ trustProxy: true });
    app.get('/', { preHandler: createRateLimiter('test', 5, 60_000) }, async () => 'ok');
    const get = (address: string, forged: string) =>
      app.inject({ url: '/', headers: { 'cf-connecting-ip': address, 'x-forwarded-for': `${forged}, ${address}` } });
    let passed = 0;
    for (let i = 0; i < 20; i++) if ((await get('203.0.113.9', `10.0.0.${i}`)).statusCode === 200) passed++;
    expect(passed).toBe(5);
    expect((await get('198.51.100.7', '10.0.0.1')).statusCode).toBe(200);
    await app.close();
  });
});

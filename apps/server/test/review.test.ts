import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.ts';
import { Stage } from './stage.ts';

const code = 'a-long-code-only-microsoft-gets';

describe('the code that signs in the Store reviewers', () => {
  it('counts as not set when it is short enough to guess', () => {
    expect(loadConfig({ MONGODB_URI: 'mongodb://x', REVIEW_CODE: 'short' }).REVIEW_CODE).toBeUndefined();
    expect(loadConfig({ MONGODB_URI: 'mongodb://x', REVIEW_CODE: code }).REVIEW_CODE).toBe(code);
  });
});

describe.skipIf(!process.env.TEST_MONGODB_URI)('the demo account', () => {
  let stage: Stage | null = null;
  afterEach(async () => {
    await stage?.close();
    stage = null;
  });
  const open = async (config: Record<string, string> = {}) => {
    stage = new Stage({ config });
    await stage.open();
    return stage.base;
  };
  const ask = async (base: string, body: unknown) => {
    const answer = await fetch(`${base}/v1/auth/review`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: answer.status, body: (await answer.json()) as { token?: string; me?: { id: string; roblox: { username: string } | null } } };
  };
  const offered = async (base: string) => ((await (await fetch(`${base}/v1/info`)).json()) as { providers: { review: boolean } }).providers.review;

  it('does not exist without a code', async () => {
    const base = await open();
    expect(await offered(base)).toBe(false);
    expect((await ask(base, { code: '' })).status).toBe(403);
  });

  it('is one account, ready to look around, and only for the right code', async () => {
    const base = await open({ REVIEW_CODE: code });
    expect(await offered(base)).toBe(true);
    expect((await ask(base, { code: `${code}!` })).status).toBe(403);
    const first = await ask(base, { code });
    expect(first.body.me!.roblox!.username).toBe('StoreReviewer');
    expect((await ask(base, { code })).body.me!.id).toBe(first.body.me!.id);
    const me = await fetch(`${base}/v1/me`, { headers: { authorization: `Bearer ${first.body.token}` } });
    expect(me.status).toBe(200);
  });
});

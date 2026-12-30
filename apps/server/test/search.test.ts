import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TestPlayer } from './player.ts';
import { Stage } from './stage.ts';

describe.skipIf(!process.env.TEST_MONGODB_URI)('a search that staff stop', () => {
  const stage = new Stage();
  let owner: TestPlayer;
  let a: TestPlayer;
  let b: TestPlayer;

  beforeAll(async () => {
    await stage.open();
    owner = await stage.prepare();
    a = await stage.player('Alpha', '101');
    b = await stage.player('Bravo', '102');
    await Promise.all([a, b].map(stage.inServer));
  });
  afterAll(() => stage.close());

  it('tells the whole Party when one of them is unlinked from Roblox', async () => {
    await a.ask({ t: 'party.invite', playerId: b.id });
    await b.until(() => !!b.last('party')?.invites.length);
    await b.ask({ t: 'party.accept', partyId: b.last('party')!.invites[0]!.partyId });
    expect(await a.ask({ t: 'queue.join', modes: ['2v2'], ranked: false })).toEqual({ ok: true });
    await b.until(() => !!b.last('queue')?.queue);
    await owner.do('unlinkRoblox', { playerId: a.id });
    await b.until(() => b.last('queue')?.queue === null, 3_000);
    expect(a.last('queue')?.queue).toBeNull();
  });
});

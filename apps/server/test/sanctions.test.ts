import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Store, newPlayer } from '../src/db/store.ts';
import { StaffAccess } from '../src/services/access.ts';
import { Desk } from '../src/services/desk.ts';
import { Files } from '../src/services/files.ts';
import { People } from '../src/services/people.ts';
import { Punishments } from '../src/services/punishments.ts';
import { Sanctions } from '../src/services/sanctions.ts';
import { nowhere } from './nowhere.ts';

const uri = process.env.TEST_MONGODB_URI;
const HOUR = 3_600_000;

describe.skipIf(!uri)('Game Bans and Bolos', () => {
  const store = new Store(uri ?? 'mongodb://127.0.0.1', `sanctions-${Date.now()}`);
  let at = 1_000_000;
  const now = () => at;
  const build = () => {
    const access = new StaffAccess({ now, store, ownerDiscordIds: [], onChange: () => {}, alsoWatched: () => [] });
    const people = new People(store, now, access, nowhere);
    const settings = () => ({ posts: {} }) as never;
    const files = new Files({ now, store, people, settings, presence: () => 'app', onWaiting: () => {} });
    const punishments = new Punishments({ now, store, playerId: () => null });
    const sanctions = new Sanctions({ now, store, people, files, punishments, desk: new Desk(settings, now), alert: () => {} });
    return { people, punishments, sanctions };
  };
  let parts: ReturnType<typeof build>;
  const doc = () => parts.people.must('p');
  const why = { reason: 'Cheating', by: 'Staff' };
  const ban = async (hours: number | null) => parts.sanctions.ban(await doc(), { hours, ...why, byId: null, evidence: [] });

  beforeAll(async () => {
    await store.open();
    parts = build();
    const roblox = { id: '1', username: 'Bob', displayName: 'Bob', bodyUrl: '', linkedAt: 0, avatarAt: 0 };
    await parts.people.add({ ...newPlayer('p', 1234, { id: 'd', username: 'd', name: 'd', avatarUrl: '', checkedAt: 0 }, 0), roblox });
  });
  afterAll(() => store.close());

  it('keeps out until a timed Game Ban runs out, also after a restart', async () => {
    await ban(1);
    expect(parts.sanctions.keepsOut('1')).toBe(true);
    parts = build();
    await parts.sanctions.open();
    expect(parts.sanctions.keepsOut('1')).toBe(true);
    at += HOUR + 1;
    expect(parts.sanctions.keepsOut('1')).toBe(false);
  });

  it('lets somebody in again as soon as the ban is lifted', async () => {
    await ban(null);
    await parts.sanctions.unban('p', 'Staff');
    expect(parts.sanctions.keepsOut('1')).toBe(false);
  });

  it('keeps out by a Bolo only while it runs', async () => {
    await parts.sanctions.bolo({ id: '2', name: 'Eve' }, 1, why);
    expect(parts.sanctions.keepsOut('2')).toBe(true);
    at += HOUR + 1;
    expect(parts.sanctions.keepsOut('2')).toBe(false);
  });
});

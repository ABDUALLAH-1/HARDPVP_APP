import { createHmac } from 'node:crypto';
import { defaultSettings } from '@hardpvp/shared';
import { describe, expect, it } from 'vitest';
import { VoicePlanner, voiceToken, type Listener } from '../src/services/voice.ts';

const settings = defaultSettings();
const at = (id: string, x: number, match: Listener['match'] = null): Listener => ({
  id,
  name: id,
  avatarUrl: '',
  at: { x, z: 0 },
  match,
});
const hears = (planner: VoicePlanner, apart: number) =>
  planner.plan([at('a', 0), at('b', apart)], settings).get('a')!.peers[0]?.volume ?? null;

describe('proximity voice', () => {
  it('starts at one distance, fades, and stops at a larger one', () => {
    const planner = new VoicePlanner();
    expect(hears(planner, 150)).toBeNull();
    expect(hears(planner, 100)).toBeGreaterThan(0.4);
    expect(hears(planner, 30)).toBe(1);
    expect(hears(planner, 150)).toBeGreaterThan(0);
    expect(hears(planner, 170)).toBeNull();
    expect(hears(planner, 150)).toBeNull();
  });

  it('stays disconnected while nobody is around', () => {
    const planner = new VoicePlanner();
    const room = (apart: number) => planner.plan([at('a', 0), at('b', apart)], settings).get('a')!.room;
    expect(room(2_000)).toBeNull();
    expect(room(450)).toBe('world');
    expect(room(600)).toBe('world');
    expect(room(700)).toBeNull();
  });

  it('gives each team its own room and keeps bystanders out', () => {
    const plans = new VoicePlanner().plan(
      [
        at('a', 0, { id: 'm', team: 0 }),
        at('b', 1, { id: 'm', team: 0 }),
        at('c', 2, { id: 'm', team: 1 }),
        at('d', 3),
      ],
      settings,
    );
    expect(plans.get('a')).toMatchObject({ room: 'match-m-0', kind: 'team', peers: [{ id: 'b', volume: 1 }] });
    expect(plans.get('c')).toMatchObject({ room: null, kind: 'off' });
    expect(plans.get('d')!.peers).toEqual([]);
  });

  it('signs tokens LiveKit accepts', () => {
    const token = voiceToken({ url: '', apiKey: 'key', apiSecret: 'secret' }, 'world', { id: 'p', name: 'P' }, 1_000_000);
    const [head, body, signature] = token.split('.');
    expect(createHmac('sha256', 'secret').update(`${head}.${body}`).digest('base64url')).toBe(signature);
    expect(JSON.parse(Buffer.from(body!, 'base64url').toString())).toMatchObject({ iss: 'key', sub: 'p', exp: 1_600 });
  });
});

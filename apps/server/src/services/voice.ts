import { createHmac } from 'node:crypto';
import { distance, type Point, type Settings, type TeamIndex, type VoicePeer, type VoicePlan } from '@hardpvp/shared';

export interface VoiceConfig {
  url: string;
  apiKey: string;
  apiSecret: string;
}

export interface Listener {
  id: string;
  name: string;
  avatarUrl: string;
  at: Point | null;
  /** Set while the player is in a Match. */
  match: { id: string; team: TeamIndex } | null;
}

const encode = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');

/** A LiveKit access token: a signed note that says who may enter which room. */
export function voiceToken(config: VoiceConfig, room: string, player: { id: string; name: string }, now: number): string {
  const seconds = Math.floor(now / 1000);
  const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    iss: config.apiKey,
    sub: player.id,
    name: player.name,
    nbf: seconds - 10,
    exp: seconds + 10 * 60,
    video: {
      room,
      roomJoin: true,
      canSubscribe: true,
      canPublish: true,
      canPublishSources: ['microphone'],
      canPublishData: false,
    },
  })}`;
  return `${body}.${createHmac('sha256', config.apiSecret).update(body).digest('base64url')}`;
}

export const OFF: VoicePlan = { room: null, kind: 'off', peers: [] };
const WORLD = 'world';

/**
 * Decides who can hear whom. Outside a Match that depends on distance, inside it on the Team.
 * Positions are seconds old, so a pair starts hearing each other at one distance and stops at a larger one.
 */
export class VoicePlanner {
  readonly #pairs = new Set<string>();
  readonly #inWorld = new Set<string>();

  plan(listeners: readonly Listener[], settings: Settings): Map<string, VoicePlan> {
    const plans = new Map<string, VoicePlan>();
    const roaming = listeners.filter((l) => !l.match && l.at);
    const peers = new Map<string, VoicePeer[]>(roaming.map((l) => [l.id, []]));
    const nearest = new Map<string, number>();
    const pairs = new Set<string>();

    for (let i = 0; i < roaming.length; i++) {
      for (let j = i + 1; j < roaming.length; j++) {
        const [a, b] = [roaming[i]!, roaming[j]!];
        const apart = distance(a.at!, b.at!);
        nearest.set(a.id, Math.min(apart, nearest.get(a.id) ?? Infinity));
        nearest.set(b.id, Math.min(apart, nearest.get(b.id) ?? Infinity));
        const key = [a.id, b.id].sort().join('|');
        const limit = this.#pairs.has(key) ? settings.voiceLeaveDistance : settings.voiceEnterDistance;
        if (apart > limit) continue;
        pairs.add(key);
        const volume = loudness(apart, settings);
        peers.get(a.id)!.push({ id: b.id, name: b.name, avatarUrl: b.avatarUrl, volume });
        peers.get(b.id)!.push({ id: a.id, name: a.name, avatarUrl: a.avatarUrl, volume });
      }
    }
    this.#pairs.clear();
    for (const key of pairs) this.#pairs.add(key);

    for (const listener of roaming) {
      // Joining takes a moment, so connect before anyone is in earshot. Alone, stay disconnected.
      const near = nearest.get(listener.id) ?? Infinity;
      const reach = settings.voiceLeaveDistance * (this.#inWorld.has(listener.id) ? 4 : 3);
      const connect = near <= reach;
      if (connect) this.#inWorld.add(listener.id);
      else this.#inWorld.delete(listener.id);
      plans.set(
        listener.id,
        connect
          ? { room: WORLD, kind: 'proximity', peers: peers.get(listener.id)!.sort((a, b) => a.id.localeCompare(b.id)) }
          : OFF,
      );
    }
    for (const listener of listeners) {
      if (plans.has(listener.id)) continue;
      this.#inWorld.delete(listener.id);
      if (!listener.match) {
        plans.set(listener.id, OFF);
        continue;
      }
      const { id, team } = listener.match;
      const mates = listeners.filter((l) => l.id !== listener.id && l.match?.id === id && l.match.team === team);
      plans.set(
        listener.id,
        mates.length === 0
          ? OFF
          : {
              room: `match-${id}-${team}`,
              kind: 'team',
              peers: mates.map((m) => ({ id: m.id, name: m.name, avatarUrl: m.avatarUrl, volume: 1 })),
            },
      );
    }
    return plans;
  }
}

function loudness(apart: number, settings: Settings): number {
  const { voiceFullDistance: full, voiceLeaveDistance: leave } = settings;
  if (apart <= full) return 1;
  const share = 1 - (apart - full) / Math.max(1, leave - full);
  return Math.round(Math.max(0.05, share) * 20) / 20;
}

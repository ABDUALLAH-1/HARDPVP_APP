import { expect, it, vi } from 'vitest';

const { FakeRoom } = vi.hoisted(() => {
  // What the app touches while it loads, and only a browser has.
  Object.assign(globalThis, {
    localStorage: { getItem: () => null, setItem: () => {} },
    addEventListener: () => {},
  });
  class FakeRoom {
    static last: FakeRoom | null = null;
    readonly handlers = new Map<string, (...args: unknown[]) => void>();
    readonly remoteParticipants = new Map();
    readonly localParticipant = {
      identity: 'me',
      isMicrophoneEnabled: false,
      setTrackSubscriptionPermissions: () => {},
      setMicrophoneEnabled: async () => {},
    };
    constructor() {
      FakeRoom.last = this;
    }
    on(event: string, handler: (...args: unknown[]) => void): this {
      this.handlers.set(event, handler);
      return this;
    }
    async connect(): Promise<void> {}
    async disconnect(): Promise<void> {}
  }
  return { FakeRoom };
});
vi.mock('livekit-client', () => ({ Room: FakeRoom, RoomEvent: new Proxy({}, { get: (_, name) => name }) }));
vi.mock('../src/net/api.ts', () => ({ api: { post: async () => ({ url: '', token: '', room: 'match-m-0' }) } }));
vi.mock('../src/platform.ts', () => ({ platform: { onTalkKey: () => {} } }));
vi.mock('../src/state.ts', async () => {
  const { create } = await import('zustand');
  return { useApp: create(() => ({ session: 'in', connected: true, voice: { room: null, kind: 'off', peers: [] } })) };
});

it('plays a voice it subscribed to, and stops when it is gone', async () => {
  const { voice, useVoice } = await import('../src/voice/voice.ts');
  const { useApp } = await import('../src/state.ts');
  voice.start();
  useApp.setState({ voice: { room: 'match-m-0', kind: 'team', peers: [] } });
  await vi.waitFor(() => expect(useVoice.getState().status).toBe('on'));

  const track = { attach: vi.fn(), detach: vi.fn() };
  FakeRoom.last!.handlers.get('TrackSubscribed')?.(track);
  expect(track.attach).toHaveBeenCalledOnce();
  FakeRoom.last!.handlers.get('TrackUnsubscribed')?.(track);
  expect(track.detach).toHaveBeenCalledOnce();
});

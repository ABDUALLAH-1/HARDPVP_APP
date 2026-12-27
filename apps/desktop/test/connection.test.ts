import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Connection } from '../src/net/connection.ts';

type Mood = 'answers' | 'never opens' | 'never greets' | 'refuses';

/** A socket whose other side behaves the way the test wants. */
class FakeSocket {
  static readonly all: FakeSocket[] = [];
  static mood: Mood = 'answers';
  /** Messages stop arriving, but nothing says that the connection is gone. */
  static dead = false;
  readonly bornAt = Date.now();
  readyState = 0;
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  constructor() {
    FakeSocket.all.push(this);
    const { mood } = FakeSocket;
    if (mood === 'never opens') return;
    setTimeout(() => {
      if (this.closed) return;
      if (mood === 'refuses') return this.end(1006);
      this.readyState = 1;
      this.onopen?.();
    }, 100);
  }
  send(text: string): void {
    const message = JSON.parse(text) as { t: string; id: number };
    if (FakeSocket.dead) return;
    if (message.t === 'auth' && FakeSocket.mood === 'answers') this.say({ t: 'hello', now: Date.now() });
    if (message.t === 'ping') this.say({ t: 'pong', id: message.id, now: Date.now() });
  }
  say(message: object): void {
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(message) }), 50);
  }
  end(code: number): void {
    this.readyState = 3;
    this.closed = true;
    this.onclose?.({ code });
  }
  close(): void {
    // A browser says goodbye first, and a connection that is stuck never answers that.
    this.closed = true;
    this.readyState = 2;
  }
}

function start() {
  const seen = { connected: false, rejected: false };
  const connection = new Connection(
    () => new FakeSocket() as unknown as WebSocket,
    () => ({ token: 'token', surface: 'launcher', language: 'en' }),
  );
  connection.start({ message: () => {}, state: (on) => (seen.connected = on), rejected: () => (seen.rejected = true) });
  return { connection, seen };
}
const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);

describe('the live connection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    Object.assign(FakeSocket, { mood: 'answers', dead: false });
    FakeSocket.all.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  for (const mood of ['never opens', 'never greets'] as const) {
    it(`gives up on an attempt that ${mood} and gets through on the next one`, async () => {
      FakeSocket.mood = mood;
      const { seen } = start();
      await seconds(1);
      FakeSocket.mood = 'answers';
      await seconds(7);
      expect(seen.connected).toBe(true);
    });
  }

  it('waits longer for a slow answer after each attempt that got none', async () => {
    FakeSocket.mood = 'never opens';
    start();
    await seconds(60);
    const [first, second, third] = FakeSocket.all.map((s) => s.bornAt);
    expect(third! - second!).toBeGreaterThan(second! - first!);
  });

  it('is back within seconds after a long outage', async () => {
    FakeSocket.mood = 'refuses';
    const { seen } = start();
    await seconds(300);
    FakeSocket.mood = 'answers';
    await seconds(6);
    expect(seen.connected).toBe(true);
  });

  it('tries at once when the player or the internet comes back', async () => {
    FakeSocket.mood = 'refuses';
    const { connection, seen } = start();
    await seconds(60);
    FakeSocket.mood = 'answers';
    connection.wake();
    await seconds(0.3);
    expect(seen.connected).toBe(true);
    connection.wake();
    await seconds(1);
    expect(FakeSocket.all.filter((s) => !s.closed)).toHaveLength(1);
  });

  it('notices a connection that died without saying so', async () => {
    const { seen } = start();
    await seconds(20);
    expect(FakeSocket.all).toHaveLength(1);
    FakeSocket.dead = true;
    await seconds(15);
    expect(seen.connected).toBe(false);
    FakeSocket.dead = false;
    await seconds(12);
    expect(seen.connected).toBe(true);
  });

  it('stays closed when it was closed on purpose or signed out', async () => {
    const { connection, seen } = start();
    await seconds(1);
    connection.stop();
    connection.wake();
    await seconds(60);
    expect(seen.connected).toBe(false);
    expect(FakeSocket.all).toHaveLength(1);
    const other = start();
    await seconds(1);
    FakeSocket.all.at(-1)!.end(4001);
    await seconds(60);
    expect(other.seen.rejected).toBe(true);
    expect(FakeSocket.all).toHaveLength(2);
  });
});

import type { ClientMessage, ServerMessage } from '@hardpvp/shared';
import { t, type Language } from '@hardpvp/ui';

type Asked = ClientMessage extends infer M ? (M extends { id: number; t: string } ? Omit<M, 'id'> : never) : never;
type Handler = (message: ServerMessage) => void;

interface Hello {
  token: string;
  surface: 'launcher' | 'overlay';
  language: Language;
}
interface Handlers {
  message: Handler;
  state: (connected: boolean) => void;
  /** The backend does not know this sign-in any more. */
  rejected: () => void;
}

const FIRST_PAUSE = 500;
const LONGEST_PAUSE = 4_000;
/** How long one attempt may take until the backend says hello. Each attempt that got no answer gives the next one more time. */
const FIRST_PATIENCE = 5_000;
const LONGEST_PATIENCE = 15_000;
const PING_EVERY = 8_000;
/** Without any answer to a ping for this long, the connection is dead. */
const SILENCE = 5_000;

/**
 * The live connection. Reconnects by itself until it is closed on purpose.
 * A connection can get stuck without the browser saying so, both while it opens and later, so every wait here has an end.
 */
export class Connection {
  readonly #dial: () => WebSocket;
  readonly #hello: () => Hello | null;
  #socket: WebSocket | null = null;
  #handlers: Handlers = { message: () => {}, state: () => {}, rejected: () => {} };
  #pause = FIRST_PAUSE;
  #patience = FIRST_PATIENCE;
  /** Runs out when an attempt takes too long, or when it is time for the next one. */
  #timer: ReturnType<typeof setTimeout> | undefined;
  #pingTimer: ReturnType<typeof setInterval> | undefined;
  #silence: ReturnType<typeof setTimeout> | undefined;
  #greeted = false;
  #next = 1;
  #wanted = false;
  readonly #open = new Map<number, { resolve: () => void; reject: (error: Error) => void }>();
  readonly #pings = new Map<number, number>();
  /** Server time minus our time, taken from the quickest answers. */
  offset = 0;
  #bestTrip = Number.POSITIVE_INFINITY;
  ping = 0;

  constructor(dial: () => WebSocket, hello: () => Hello | null) {
    this.#dial = dial;
    this.#hello = hello;
  }

  start(handlers: Handlers): void {
    this.#drop();
    this.#handlers = handlers;
    this.#wanted = true;
    this.#pause = FIRST_PAUSE;
    this.#patience = FIRST_PATIENCE;
    this.#connect();
  }

  stop(): void {
    this.#wanted = false;
    this.#drop();
  }

  /** Says hello again, for when something it says there has changed. */
  renew(): void {
    if (!this.#wanted) return;
    this.#drop();
    this.#connect();
  }

  /** The player or the internet is back: no reason to sit out a pause, and a good moment to see whether we are still connected. */
  wake(): void {
    if (!this.#wanted) return;
    if (this.#greeted) return this.#ping();
    if (this.#socket) return;
    this.#pause = FIRST_PAUSE;
    this.#connect();
  }

  now(): number {
    return Date.now() + this.offset;
  }

  #connect(): void {
    clearTimeout(this.#timer);
    const hello = this.#hello();
    if (!this.#wanted || !hello) return;
    const socket = this.#dial();
    this.#socket = socket;
    this.#timer = setTimeout(() => {
      this.#patience = Math.min(LONGEST_PATIENCE, this.#patience * 1.6);
      this.#lost();
    }, this.#patience);
    socket.onopen = () => socket.send(JSON.stringify({ t: 'auth', ...hello }));
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data as string) as ServerMessage;
      clearTimeout(this.#silence);
      this.#silence = undefined;
      if (message.t === 'hello') {
        clearTimeout(this.#timer);
        this.#greeted = true;
        this.#pause = FIRST_PAUSE;
        this.#patience = FIRST_PATIENCE;
        this.offset = message.now - Date.now();
        this.#bestTrip = Number.POSITIVE_INFINITY;
        this.#handlers.state(true);
        this.#startPings();
      }
      if (message.t === 'pong') return this.#pong(message.id, message.now);
      if (message.t === 'ok' || message.t === 'fail') {
        const waiting = this.#open.get(message.id);
        this.#open.delete(message.id);
        if (message.t === 'ok') waiting?.resolve();
        else waiting?.reject(new Error(message.message));
        return;
      }
      this.#handlers.message(message);
    };
    socket.onclose = ({ code }) => {
      if (code !== 4001) return this.#lost();
      this.stop();
      this.#handlers.rejected();
    };
  }

  /** Lets go of the connection at once. Waiting for a proper goodbye could take a stuck one a minute. */
  #drop(): void {
    clearTimeout(this.#timer);
    clearInterval(this.#pingTimer);
    clearTimeout(this.#silence);
    this.#silence = undefined;
    this.#pings.clear();
    const socket = this.#socket;
    if (!socket) return;
    this.#socket = null;
    this.#greeted = false;
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close();
    for (const { reject } of this.#open.values()) reject(new Error(t('The connection was lost. Try again.')));
    this.#open.clear();
    this.#handlers.state(false);
  }

  #lost(): void {
    this.#drop();
    if (!this.#wanted) return;
    this.#timer = setTimeout(() => this.#connect(), this.#pause * (0.7 + Math.random() * 0.6));
    this.#pause = Math.min(LONGEST_PAUSE, this.#pause * 1.8);
  }

  #ping(): void {
    const id = this.#next++;
    this.#pings.set(id, performance.now());
    this.#send({ t: 'ping', id });
    this.#silence ??= setTimeout(() => this.#lost(), SILENCE);
  }

  #startPings(): void {
    clearInterval(this.#pingTimer);
    // A few quick ones first, for a good clock from the start.
    for (let i = 0; i < 4; i++) setTimeout(() => this.#greeted && this.#ping(), i * 250);
    this.#pingTimer = setInterval(() => this.#ping(), PING_EVERY);
  }

  #pong(id: number, serverNow: number): void {
    const sent = this.#pings.get(id);
    this.#pings.delete(id);
    if (sent === undefined) return;
    const trip = performance.now() - sent;
    this.ping = Math.round(trip);
    // The shortest round trip gives the most accurate clock. Slowly forget it, since clocks drift.
    this.#bestTrip *= 1.05;
    if (trip <= this.#bestTrip) {
      this.#bestTrip = trip;
      this.offset = serverNow + trip / 2 - Date.now();
    }
  }

  #send(message: unknown): void {
    if (this.#socket?.readyState === WebSocket.OPEN) this.#socket.send(JSON.stringify(message));
  }

  /** Asks the server for something. Fails with a sentence that can be shown to the player. */
  ask(message: Asked): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.#socket?.readyState !== WebSocket.OPEN) {
        reject(new Error(t('You are not connected right now. Try again in a moment.')));
        return;
      }
      const id = this.#next++;
      this.#open.set(id, { resolve, reject });
      this.#send({ ...message, id });
      setTimeout(() => {
        if (this.#open.delete(id)) reject(new Error(t('The server did not answer. Try again.')));
      }, 10_000);
    });
  }
}

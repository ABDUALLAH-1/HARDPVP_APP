import type { ClientMessage, ServerMessage } from '@hardpvp/shared';
import { platform } from '../platform.ts';
import { API_URL, getToken } from './api.ts';

type Asked = ClientMessage extends infer M ? (M extends { id: number; t: string } ? Omit<M, 'id'> : never) : never;
type Handler = (message: ServerMessage) => void;

const FIRST_RETRY = 700;
const LONGEST_RETRY = 15_000;

/** The live connection. Reconnects by itself until it is closed on purpose. */
class Live {
  #socket: WebSocket | null = null;
  #handler: Handler = () => {};
  #onState: (connected: boolean) => void = () => {};
  #onRejected: () => void = () => {};
  #retry = FIRST_RETRY;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #pingTimer: ReturnType<typeof setInterval> | undefined;
  #next = 1;
  #wanted = false;
  readonly #open = new Map<number, { resolve: () => void; reject: (error: Error) => void }>();
  readonly #pings = new Map<number, number>();
  /** Server time minus our time, taken from the quickest answers. */
  offset = 0;
  #bestTrip = Number.POSITIVE_INFINITY;
  ping = 0;

  start(handlers: { message: Handler; state: (connected: boolean) => void; rejected: () => void }): void {
    this.#handler = handlers.message;
    this.#onState = handlers.state;
    this.#onRejected = handlers.rejected;
    this.#wanted = true;
    this.#connect();
  }

  stop(): void {
    this.#wanted = false;
    clearTimeout(this.#timer);
    this.#socket?.close();
  }

  now(): number {
    return Date.now() + this.offset;
  }

  #connect(): void {
    clearTimeout(this.#timer);
    const token = getToken();
    if (!this.#wanted || !token) return;
    const socket = new WebSocket(`${API_URL.replace(/^http/, 'ws')}/ws`);
    this.#socket = socket;
    socket.onopen = () => socket.send(JSON.stringify({ t: 'auth', token, surface: platform.surface }));
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data as string) as ServerMessage;
      if (message.t === 'hello') {
        this.#retry = FIRST_RETRY;
        this.offset = message.now - Date.now();
        this.#bestTrip = Number.POSITIVE_INFINITY;
        this.#onState(true);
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
      this.#handler(message);
    };
    socket.onclose = ({ code }) => {
      if (this.#socket !== socket) return;
      this.#socket = null;
      clearInterval(this.#pingTimer);
      for (const { reject } of this.#open.values()) reject(new Error('The connection was lost. Try again.'));
      this.#open.clear();
      this.#onState(false);
      if (code === 4001) {
        this.#wanted = false;
        this.#onRejected();
        return;
      }
      if (!this.#wanted) return;
      this.#timer = setTimeout(() => this.#connect(), this.#retry * (0.7 + Math.random() * 0.6));
      this.#retry = Math.min(LONGEST_RETRY, this.#retry * 1.8);
    };
  }

  #startPings(): void {
    clearInterval(this.#pingTimer);
    const ping = () => {
      const id = this.#next++;
      this.#pings.set(id, performance.now());
      this.#send({ t: 'ping', id });
    };
    for (let i = 0; i < 4; i++) setTimeout(ping, i * 250);
    this.#pingTimer = setInterval(ping, 8_000);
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
        reject(new Error('You are not connected right now. Try again in a moment.'));
        return;
      }
      const id = this.#next++;
      this.#open.set(id, { resolve, reject });
      this.#send({ ...message, id });
      setTimeout(() => {
        if (this.#open.delete(id)) reject(new Error('The server did not answer. Try again.'));
      }, 10_000);
    });
  }
}

export const live = new Live();

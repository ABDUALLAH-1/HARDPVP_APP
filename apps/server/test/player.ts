import type { ClientMessage, MatchView, ServerMessage } from '@hardpvp/shared';
import { WebSocket } from 'ws';

type Of<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;
type Request = ClientMessage extends infer M ? (M extends { id: number } ? Omit<M, 'id'> : never) : never;

/** A player with the app open, seen from the outside. */
export class TestPlayer {
  readonly log: ServerMessage[] = [];
  #ws: WebSocket | null = null;
  #next = 1;
  readonly name: string;
  readonly robloxId: string;
  base: string;
  token = '';
  language: 'en' | 'ar' = 'en';
  id = '';
  constructor(base: string, name: string, robloxId: string) {
    Object.assign(this, { base, name, robloxId });
    this.base = base;
    this.name = name;
    this.robloxId = robloxId;
  }

  async signIn(acceptRules = true): Promise<this> {
    const { token, me } = await this.post('/v1/dev/sign-in', { name: this.name, robloxId: this.robloxId });
    this.token = token;
    this.id = me.id;
    if (acceptRules) await this.acceptRules();
    return this;
  }
  async acceptRules(): Promise<void> {
    const { rules } = await this.get('/v1/fight-rules');
    await this.post('/v1/fight-rules/accept', { version: rules.version });
  }
  async open(surface: 'launcher' | 'overlay' = 'overlay'): Promise<this> {
    const ws = new WebSocket(`${this.base.replace('http', 'ws')}/ws`);
    this.#ws = ws;
    ws.on('message', (data) => this.log.push(JSON.parse(String(data))));
    await new Promise((resolve, reject) => ws.once('open', resolve).once('error', reject));
    ws.send(JSON.stringify({ t: 'auth', token: this.token, surface, language: this.language }));
    await this.until(() => this.last('friends') !== undefined);
    return this;
  }
  close(): void {
    this.#ws?.close();
  }
  last<T extends ServerMessage['t']>(t: T): Of<T> | undefined {
    return this.log.findLast((m): m is Of<T> => m.t === t);
  }
  get match(): MatchView | null {
    return this.last('match')?.match ?? null;
  }
  async ask(message: Request): Promise<{ ok: true } | { ok: false; code: string; message: string }> {
    const id = this.#next++;
    this.#ws!.send(JSON.stringify({ ...message, id }));
    const answer = () => this.log.find((m) => (m.t === 'ok' || m.t === 'fail') && m.id === id);
    await this.until(() => answer() !== undefined);
    const found = answer()!;
    return found.t === 'fail' ? { ok: false, code: found.code, message: found.message } : { ok: true };
  }
  async until(done: () => boolean, ms = 30_000): Promise<void> {
    const giveUp = Date.now() + ms;
    while (!done()) {
      if (Date.now() > giveUp) throw new Error(`${this.name} waited ${ms / 1000}s for ${done}`);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
  async #fetch(method: string, path: string, body?: unknown): Promise<any> {
    const response = await fetch(this.base + path, {
      method,
      headers: {
        'accept-language': this.language,
        ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = (await response.json()) as any;
    if (!response.ok) throw Object.assign(new Error(data.message), { status: response.status, code: data.code });
    return data;
  }
  get(path: string): Promise<any> {
    return this.#fetch('GET', path);
  }
  post(path: string, body: unknown): Promise<any> {
    return this.#fetch('POST', path, body);
  }
  async upload(type: string, bytes: Uint8Array): Promise<any> {
    const response = await fetch(`${this.base}/v1/banner`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'content-type': type },
      body: new Uint8Array(bytes),
    });
    const data = (await response.json()) as any;
    if (!response.ok) throw Object.assign(new Error(data.message), { status: response.status, code: data.code });
    return data;
  }
  do(action: string, body: unknown): Promise<any> {
    return this.post(`/v1/admin/do/${action}`, body);
  }
}

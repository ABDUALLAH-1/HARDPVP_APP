import { createPublicKey, verify } from 'node:crypto';
import { REPORT_KINDS, MODES, rules, type Mode, type ReportKind } from '@hardpvp/shared';
import type { PlayerRef } from '../erlc/client.ts';
import { UserError } from './errors.ts';

/** The key ER:LC signs its webhook with, from https://apidocs.erlc.gg/event-webhooks. It is public. */
export const ERLC_WEBHOOK_KEY = 'MCowBQYDK2VwAyEAjSICb9pp0kHizGQtdG8ySWsDChfGqi+gyFCttigBNOA=';
const OLDEST_S = 300;

/** Whether ER:LC itself sent this body, and lately. */
export function isFromErlc(key: string, signature: unknown, timestamp: unknown, body: Buffer, now: number): boolean {
  if (typeof signature !== 'string' || typeof timestamp !== 'string') return false;
  if (!/^[0-9a-f]{128}$/i.test(signature) || !/^\d{1,16}$/.test(timestamp)) return false;
  const sent = Number(timestamp);
  // The docs do not say whether it is in seconds or milliseconds.
  const age = Math.abs(now / 1000 - (sent > 1e11 ? sent / 1000 : sent));
  if (age > OLDEST_S) return false;
  const publicKey = createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' });
  return verify(null, Buffer.concat([Buffer.from(timestamp), body]), publicKey, Buffer.from(signature, 'hex'));
}

const REF = /^([A-Za-z0-9_]{3,20}):(\d{1,20})$/;

/**
 * Finds who typed what after a semicolon. ER:LC does not document the shape of what it sends, so this looks for
 * the only two things that matter: a text that starts with `;` and a player, close to each other.
 */
export function chatIn(payload: unknown, depth = 0): { player: PlayerRef; text: string }[] {
  if (typeof payload !== 'object' || payload === null || depth > 6) return [];
  const values = Object.values(payload);
  const text = values.find((v): v is string => typeof v === 'string' && v.trimStart().startsWith(';'));
  if (text !== undefined) {
    const player = playerIn(payload, 0);
    if (player) return [{ player, text: text.trim() }];
  }
  const inside = values.flatMap((v) => chatIn(v, depth + 1));
  if (inside.length > 0) return inside;
  // The text may be nested deeper than the player: { player, data: { command } }.
  const player = playerIn(payload, 0);
  const nested = player ? values.map(textIn).find((t) => t !== null) : null;
  return player && nested ? [{ player, text: nested }] : [];
}
function textIn(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const found = Object.values(value).find((v): v is string => typeof v === 'string' && v.trimStart().startsWith(';'));
  return found?.trim() ?? null;
}
function playerIn(value: unknown, depth: number): PlayerRef | null {
  if (typeof value === 'string') {
    const match = REF.exec(value.trim());
    return match ? { name: match[1]!, id: match[2]! } : null;
  }
  if (typeof value !== 'object' || value === null || depth > 3) return null;
  const fields = new Map(Object.entries(value).map(([key, v]) => [key.toLowerCase().replace(/[^a-z]/g, ''), v]));
  const pick = (...keys: string[]) => keys.map((k) => fields.get(k)).find((v) => typeof v === 'string' || typeof v === 'number');
  const id = pick('robloxid', 'userid', 'playerid', 'id');
  const name = pick('robloxname', 'robloxusername', 'username', 'playername', 'name', 'player');
  if (id !== undefined && /^\d{1,20}$/.test(String(id)) && /^[A-Za-z0-9_]{3,20}$/.test(String(name))) {
    return { id: String(id), name: String(name) };
  }
  for (const v of Object.values(value)) {
    const found = playerIn(v, depth + 1);
    if (found) return found;
  }
  return null;
}

export interface ChatDeps {
  now: () => number;
  rank: (player: PlayerRef, name: string | null) => Promise<string>;
  /** Joins the Queue. With no modes it means whatever the Player can play. */
  queue: (player: PlayerRef, modes: Mode[], ranked: boolean) => Promise<string>;
  leave: (player: PlayerRef) => Promise<string>;
  report: (player: PlayerRef, name: string, kind: ReportKind, text: string) => Promise<string>;
  link: (player: PlayerRef, code: string) => Promise<string>;
  shift: (player: PlayerRef, what: 'toggle' | 'break') => Promise<string>;
  answer: (player: PlayerRef, text: string, ok: boolean) => void;
  /** The first message proves that ER:LC passes them on. */
  onHeard: () => void;
  onError: (error: unknown) => void;
}

/** The same message can come by the webhook and in the command log. */
const SAME_MS = 20_000;
/** Answers go through the one command line, so nobody may fill it. */

/** What players type in the game after a semicolon. */
export class Chat {
  readonly #d: ChatDeps;
  readonly #heard = new Map<string, number>();
  readonly #recent = new Map<string, number[]>();

  constructor(deps: ChatDeps) {
    this.#d = deps;
  }

  async hear(player: PlayerRef, text: string): Promise<void> {
    const now = this.#d.now();
    this.#d.onHeard();
    for (const [key, at] of this.#heard) if (now - at > SAME_MS) this.#heard.delete(key);
    const key = `${player.id}:${text.toLowerCase()}`;
    if (this.#heard.has(key)) return;
    this.#heard.set(key, now);
    const work = this.#understand(player, text);
    if (!work) return;
    for (const [id, times] of this.#recent) if (times.every((at) => now - at > 60_000)) this.#recent.delete(id);
    const recent = (this.#recent.get(player.id) ?? []).filter((at) => now - at < 60_000);
    if (recent.length >= rules.chatPerMinute) return;
    this.#recent.set(player.id, [...recent, now]);
    try {
      this.#d.answer(player, await work(), true);
    } catch (error) {
      if (error instanceof UserError) this.#d.answer(player, error.message, false);
      else this.#d.onError(error);
    }
  }

  /** Other bots listen to semicolons too, so a command that is not ours gets no answer. */
  #understand(player: PlayerRef, text: string): (() => Promise<string>) | null {
    const [command = '', ...rest] = text.replace(/^;\s*/, '').split(/\s+/);
    switch (command.toLowerCase()) {
      case 'rank':
        return () => this.#d.rank(player, rest[0] ?? null);
      case 'queue': {
        const words = rest.map((w) => w.toLowerCase());
        if (words[0] === 'leave' || words[0] === 'stop') return () => this.#d.leave(player);
        return () => this.#d.queue(player, MODES.filter((m) => words.includes(m)), !words.includes('unranked'));
      }
      case 'link':
        return () => this.#d.link(player, rest.join(''));
      case 'shift':
        return () => this.#d.shift(player, 'toggle');
      case 'break':
        return () => this.#d.shift(player, 'break');
      case 'report': {
        const [name, ...reason] = rest;
        if (!name) return () => Promise.reject(new UserError('report_who', 'Type ;report, their name and what they did.'));
        const kind = REPORT_KINDS.find((k) => k === reason[0]?.toLowerCase());
        return () => this.#d.report(player, name, kind ?? 'other', (kind ? reason.slice(1) : reason).join(' ').slice(0, 500));
      }
      default:
        return null;
    }
  }
}

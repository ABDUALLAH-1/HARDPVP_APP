import { randomInt } from 'node:crypto';
import type { SnapshotPlayer } from '../erlc/client.ts';
import { PRIORITY, type CommandQueue } from '../erlc/command-queue.ts';
import { privateMessage } from '../erlc/commands.ts';
import { UserError } from './errors.ts';

export interface LinkCodesDeps {
  now: () => number;
  commands: CommandQueue;
  /** Who is in the Game Server, or null while ER:LC does not answer. */
  players: () => readonly SnapshotPlayer[] | null;
  /** Asks ER:LC again and resolves once it has answered, or after a few seconds. */
  refresh: () => Promise<void>;
  isTaken: (robloxId: string) => Promise<boolean>;
  /** Whether ER:LC passes on what players type after a semicolon. */
  chat: () => boolean;
  wait?: (ms: number) => Promise<void>;
}

interface Pending {
  roblox: { id: string; username: string };
  code: string;
  /** Another code, which the player types in the game. It must not be the one that was sent there. */
  chatCode: string;
  sentAt: number;
  tries: number;
}

export interface LinkStart {
  username: string;
  /** What to type in the game instead of reading the message. null while ER:LC does not pass that on. */
  chat: string | null;
  delivered: boolean;
}

const VALID_MS = 10 * 60_000;
const AGAIN_MS = 20_000;
/** Few, because a code has only four digits. */
const MAX_TRIES = 3;
/** Messages one Roblox player can be sent in half an hour, so nobody can be pestered through us. */
const PER_TARGET = 4;
const TARGET_WINDOW_MS = 30 * 60_000;
/** How long the player waits to hear whether ER:LC took the message. */
const ANSWER_MS = 4_000;

/**
 * The whole message. Roblox's chat filter replaced a longer one, with words and an explanation, by `####`,
 * so it says nothing but this.
 */
const messageWith = (code: string): string => `YOUR CODE : ${code}`;

/**
 * Proves that a player owns a Roblox account: a code is sent to that account inside the Game Server,
 * and only the person playing on it can read it.
 */
export class LinkCodes {
  readonly #deps: LinkCodesDeps;
  readonly #pending = new Map<string, Pending>();
  readonly #sentTo = new Map<string, number[]>();

  constructor(deps: LinkCodesDeps) {
    this.#deps = deps;
  }

  /** True while someone in the server is in the middle of linking, so they are not removed for having no app. */
  isLinking(robloxId: string): boolean {
    const now = this.#deps.now();
    return [...this.#pending.values()].some((p) => p.roblox.id === robloxId && now - p.sentAt < VALID_MS);
  }

  async begin(playerId: string, username: string): Promise<LinkStart> {
    const { commands, players, refresh, isTaken } = this.#deps;
    const wanted = username.trim().toLowerCase();
    const find = () => players()?.find((p) => p.name.toLowerCase() === wanted);
    // They may have joined a second ago, so look again before saying they are not there.
    if (!find()) await refresh();
    const now = this.#deps.now();
    const target = find();
    if (!players()) throw new UserError('server_silent', 'The game server does not answer right now. Try again in a minute.', 503);
    if (!target) {
      throw new UserError('not_in_server', `${username.trim()} is not in the server. Join it first, wait a few seconds and try again.`, 404);
    }
    if (await isTaken(target.id)) {
      throw new UserError('roblox_taken', 'That Roblox account is already linked to another HARDPVP player.', 409);
    }
    const before = this.#pending.get(playerId);
    if (before && now - before.sentAt < AGAIN_MS) {
      throw new UserError('slow_down', `Wait ${Math.ceil((AGAIN_MS - (now - before.sentAt)) / 1000)} seconds before asking for another code.`, 429);
    }
    const recent = (this.#sentTo.get(target.id) ?? []).filter((at) => now - at < TARGET_WINDOW_MS);
    if (recent.length >= PER_TARGET) {
      throw new UserError('slow_down', `${target.name} was sent too many codes. Try again in half an hour.`, 429);
    }

    const code = String(randomInt(1_000, 10_000));
    let chatCode = code;
    while (chatCode === code) chatCode = String(randomInt(1_000, 10_000));
    const [job] = commands.add({
      command: privateMessage(target.name, messageWith(code)),
      label: `Link code for ${target.name}`,
      priority: PRIORITY.staff,
      retryable: false,
    });
    this.#sentTo.set(target.id, [...recent, now]);
    this.#pending.set(playerId, { roblox: { id: target.id, username: target.name }, code, chatCode, sentAt: now, tries: 0 });

    const wait = this.#deps.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    const until = now + ANSWER_MS;
    while ((job!.state === 'waiting' || job!.state === 'sending') && this.#deps.now() < until) await wait(100);
    const chat = this.#deps.chat() ? `;link ${chatCode}` : null;
    if (job!.state === 'failed') {
      if (chat) return { username: target.name, chat, delivered: false };
      this.#pending.delete(playerId);
      throw new UserError('not_delivered', `ER:LC did not deliver the message: ${job!.detail}. Ask the staff to link you.`, 502);
    }
    return { username: target.name, chat, delivered: true };
  }

  /** The other way round: the code was typed in the game. Only the account it was made for can use it. */
  typed(roblox: { id: string }, typed: string): { playerId: string; roblox: { id: string; username: string } } {
    const mine = [...this.#pending].filter(([, p]) => p.roblox.id === roblox.id && this.#deps.now() - p.sentAt <= VALID_MS);
    if (mine.length === 0) throw new UserError('code_gone', 'Start linking in the HARDPVP app first.');
    const found = mine.find(([, p]) => p.chatCode === typed.replace(/\D/g, ''));
    if (!found) {
      for (const [playerId, pending] of mine) if (++pending.tries >= MAX_TRIES) this.#pending.delete(playerId);
      throw new UserError('code_wrong', 'That is not the code. It is on the screen of the HARDPVP app.');
    }
    this.#pending.delete(found[0]);
    return { playerId: found[0], roblox: found[1].roblox };
  }

  /** Returns the account that was proven, or explains what is wrong with the code. */
  finish(playerId: string, typed: string): { id: string; username: string } {
    const pending = this.#pending.get(playerId);
    if (!pending || this.#deps.now() - pending.sentAt > VALID_MS) {
      this.#pending.delete(playerId);
      throw new UserError('code_gone', 'That code has expired. Ask for a new one.');
    }
    // People may type the whole message or only the numbers.
    if (typed.replace(/\D/g, '') !== pending.code) {
      pending.tries += 1;
      if (pending.tries >= MAX_TRIES) {
        this.#pending.delete(playerId);
        throw new UserError('code_gone', 'That was not the code either. Ask for a new one.');
      }
      throw new UserError('code_wrong', 'That is not the code. It is the 4 numbers after YOUR CODE in the message.');
    }
    this.#pending.delete(playerId);
    return pending.roblox;
  }
}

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
  wait?: (ms: number) => Promise<void>;
}

interface Pending {
  roblox: { id: string; username: string };
  code: string;
  sentAt: number;
  tries: number;
}

const VALID_MS = 10 * 60_000;
const AGAIN_MS = 40_000;
const MAX_TRIES = 5;
/** Messages one Roblox player can be sent in half an hour, so nobody can be pestered through us. */
const PER_TARGET = 4;
const TARGET_WINDOW_MS = 30 * 60_000;
/** How long the player waits to hear whether ER:LC took the message. */
const ANSWER_MS = 11_000;

/** Words, because numbers can be hidden by the game's chat filter. Short, and hard to mix up. */
const WORDS =
  'ACID ALPHA ANCHOR ARROW ATLAS BASALT BEACON BISON BLADE BOLT BRAVO BRONZE CANYON CARBON CASTLE CIRCUIT COBALT COMET CORAL COYOTE DELTA DESERT DRAGON EAGLE ECHO EMBER FALCON FLINT FOREST GALAXY GLACIER GRANITE HARBOR HAWK HORIZON INDIGO IRON JAGUAR LASER LEGEND LION MAGNET MARBLE METEOR NEBULA NOVA OCEAN ONYX ORBIT PANTHER PHANTOM PILOT PYTHON RAPTOR RIVER ROCKET SABER SHADOW SILVER SUMMIT THUNDER TIGER TITAN VIPER'.split(
    ' ',
  );
export const PREFIX = 'TRY HARD #';

const letters = (text: string): string => text.toUpperCase().replace(/[^A-Z]/g, '');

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

  async begin(playerId: string, username: string): Promise<{ username: string }> {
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

    const code = `${WORDS[randomInt(WORDS.length)]} ${WORDS[randomInt(WORDS.length)]}`;
    const [job] = commands.add({
      command: privateMessage(target.name, `${PREFIX}${code} | Type this in the HARDPVP app to link your account. Not you? Ignore it.`),
      label: `Link code for ${target.name}`,
      priority: PRIORITY.staff,
      retryable: false,
    });
    this.#sentTo.set(target.id, [...recent, now]);
    this.#pending.set(playerId, { roblox: { id: target.id, username: target.name }, code, sentAt: now, tries: 0 });

    const wait = this.#deps.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    const until = now + ANSWER_MS;
    while ((job!.state === 'waiting' || job!.state === 'sending') && this.#deps.now() < until) await wait(100);
    if (job!.state === 'failed') {
      this.#pending.delete(playerId);
      throw new UserError('not_delivered', `ER:LC did not deliver the message: ${job!.detail}. Ask the staff to link you.`, 502);
    }
    return { username: target.name };
  }

  /** Returns the account that was proven, or explains what is wrong with the code. */
  finish(playerId: string, typed: string): { id: string; username: string } {
    const pending = this.#pending.get(playerId);
    if (!pending || this.#deps.now() - pending.sentAt > VALID_MS) {
      this.#pending.delete(playerId);
      throw new UserError('code_gone', 'That code has expired. Ask for a new one.');
    }
    // People may type the whole message or only the part after the #.
    if (letters(typed).replace(/^TRYHARD/, '') !== letters(pending.code)) {
      pending.tries += 1;
      if (pending.tries >= MAX_TRIES) {
        this.#pending.delete(playerId);
        throw new UserError('code_gone', 'That was not the code either. Ask for a new one.');
      }
      throw new UserError('code_wrong', 'That is not the code. It is the two words after TRY HARD # in the message.');
    }
    this.#pending.delete(playerId);
    return pending.roblox;
  }
}

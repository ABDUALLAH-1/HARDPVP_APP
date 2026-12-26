import { randomInt } from 'node:crypto';
import type { RobloxAccount } from './auth.ts';
import { UserError } from './errors.ts';

export interface ProfileCodesDeps {
  now: () => number;
  /** Looks an account up by its username. */
  find: (username: string) => Promise<RobloxAccount>;
  /** The About text on the Roblox profile, as Roblox shows it to everyone. */
  about: (robloxId: string) => Promise<string>;
  isTaken: (robloxId: string) => Promise<boolean>;
}

/** What the player is asked to put on their Roblox profile. */
export interface ProfileCode {
  robloxId: string;
  username: string;
  words: string;
}

interface Pending {
  roblox: RobloxAccount;
  words: string;
  madeAt: number;
  checks: number;
}

const VALID_MS = 30 * 60_000;
const MAX_CHECKS = 20;
const LENGTH = 4;

/** Everyday words, because Roblox hides numbers and anything that looks like a code on some profiles. */
const WORDS =
  'apple autumn banana beach bird bread breeze butter candle carrot castle cherry cloud coffee cookie copper coral daisy desert dragon eagle earth falcon feather field flower forest garden ginger grape harbor honey island jungle kitten lemon lion maple marble meadow melon moon mountain ocean olive orange panda paper peach pencil penguin planet pumpkin puppy rabbit rainbow river robin rocket sand silver snow spring summer sunset tiger tulip turtle valley violet water willow winter'.split(
    ' ',
  );

const letters = (text: string): string => text.toLowerCase().replace(/[^a-z]/g, '');

/**
 * Proves that a player owns a Roblox account without signing in to Roblox:
 * only its owner can put the words we chose on its profile.
 */
export class ProfileCodes {
  readonly #deps: ProfileCodesDeps;
  readonly #pending = new Map<string, Pending>();

  constructor(deps: ProfileCodesDeps) {
    this.#deps = deps;
  }

  /** The same words again for the same account, unless `fresh` asks for others. */
  async begin(playerId: string, username: string, fresh = false): Promise<ProfileCode> {
    const roblox = await this.#deps.find(username);
    if (await this.#deps.isTaken(roblox.id)) {
      throw new UserError('roblox_taken', 'That Roblox account is already linked to another HARDPVP player.', 409);
    }
    this.#forgetOld();
    const before = this.#pending.get(playerId);
    const keep = !fresh && before?.roblox.id === roblox.id;
    const words = keep ? before.words : Array.from({ length: LENGTH }, () => WORDS[randomInt(WORDS.length)]).join(' ');
    this.#pending.set(playerId, { roblox, words, madeAt: this.#deps.now(), checks: 0 });
    return { robloxId: roblox.id, username: roblox.username, words };
  }

  /** Returns the account that was proven, or explains what is missing. */
  async finish(playerId: string): Promise<RobloxAccount> {
    this.#forgetOld();
    const pending = this.#pending.get(playerId);
    if (!pending) throw new UserError('code_gone', 'Those words have expired. Get new ones.');
    pending.checks += 1;
    if (pending.checks > MAX_CHECKS) {
      this.#pending.delete(playerId);
      throw new UserError('code_gone', 'That was too many checks. Get new words.');
    }
    const about = await this.#deps.about(pending.roblox.id);
    if (!letters(about).includes(letters(pending.words))) {
      throw new UserError(
        'code_missing',
        about.trim()
          ? `The words are not on the profile of ${pending.roblox.username} yet. Save it, wait a few seconds and check again.`
          : `The About text of ${pending.roblox.username} is empty. Paste the words there, save, and check again.`,
      );
    }
    // Asking for other words while Roblox was answering makes this answer worthless.
    if (this.#pending.get(playerId) !== pending) throw new UserError('code_gone', 'Those words were replaced. Check again.');
    this.#pending.delete(playerId);
    return pending.roblox;
  }

  #forgetOld(): void {
    const now = this.#deps.now();
    for (const [id, { madeAt }] of this.#pending) if (now - madeAt > VALID_MS) this.#pending.delete(id);
  }
}

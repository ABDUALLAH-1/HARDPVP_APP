import type { Settings } from '@hardpvp/shared';
import type { PlayerDoc } from '../db/store.ts';
import { UserError } from './errors.ts';
import type { FightRulesBook } from './fight-rules.ts';
import type { People } from './people.ts';

export interface EligibilityDeps {
  people: People;
  fightRules: FightRulesBook;
  settings: () => Settings;
  /** In a Match, or about to be. */
  busy: (playerId: string) => boolean;
  /** Has the overlay open and is in the Game Server. */
  present: (doc: PlayerDoc) => boolean;
}

/**
 * Whether a Player may do something now, and the reason when not.
 * `askerId` is who reads the reason, so that it says "you" to them and a name to everybody else.
 */
export class Eligibility {
  readonly #d: EligibilityDeps;

  constructor(deps: EligibilityDeps) {
    this.#d = deps;
  }

  /** Enough to report, sign up or use what belongs to an account: Roblox is linked and there is no Game Ban. */
  account(doc: PlayerDoc | null | undefined, askerId: string | null): PlayerDoc {
    const { people } = this.#d;
    const you = !!doc && doc._id === askerId;
    const who = (doc && people.card(doc).name) || 'Someone';
    if (!doc?.roblox) throw new UserError('no_roblox', you ? 'You still need to link Roblox.' : `${who} still needs to link Roblox.`);
    if (people.isBanned(doc)) throw new UserError('banned', you ? 'You are banned.' : `${who} is banned.`, 403);
    return doc;
  }

  /** To come into the room of a Private Match, which the Game Server is not needed for yet. */
  room(playerId: string): void {
    this.account(this.#d.people.cached(playerId), playerId);
    if (this.#d.busy(playerId)) throw new UserError('in_match', 'You are still in a match.');
  }

  /** To be put in a Match right now. */
  play(playerId: string, askerId: string | null): PlayerDoc {
    const { people, fightRules, settings, busy, present } = this.#d;
    const doc = people.cached(playerId);
    const you = playerId === askerId;
    const who = (doc && people.card(doc).name) || 'Someone';
    // Someone whose app is closed is not in memory, which is not the same as not having linked.
    if (doc) this.account(doc, askerId);
    if (!settings().serverOpen) throw new UserError('server_closed', 'The server is closed right now.');
    if (busy(playerId)) throw new UserError('in_match', you ? 'You are still in a match.' : `${who} is still in a match.`);
    if (!doc || !present(doc)) throw new UserError('not_in_server', you ? 'You are not in the HARDPVP server.' : `${who} is not in the HARDPVP server.`);
    if (fightRules.due(doc)) {
      throw new UserError('rules_due', you ? 'Read and accept the fight rules on the Play page first.' : `${who} still has to accept the fight rules.`);
    }
    if (settings().antiCheat && people.legalDue(doc)) {
      throw new UserError('legal_due', you ? 'Accept the terms and the privacy policy in the HARDPVP window first.' : `${who} still has to accept the terms.`);
    }
    return doc;
  }
}

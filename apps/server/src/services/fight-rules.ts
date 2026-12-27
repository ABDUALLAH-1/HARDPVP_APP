import { FIRST_FIGHT_RULES, type FightRules } from '@hardpvp/shared';
import type { PlayerDoc, Store } from '../db/store.ts';
import { UserError } from './errors.ts';

/** The rules everybody accepts before their first Match, and again after an important change. */
export class FightRulesBook {
  readonly #store: Store;
  current: FightRules = FIRST_FIGHT_RULES;

  constructor(store: Store) {
    this.#store = store;
  }

  async open(): Promise<void> {
    this.current = (await this.#store.loadFightRules()) ?? FIRST_FIGHT_RULES;
  }

  due(doc: PlayerDoc): boolean {
    return (doc.rulesAccepted ?? 0) < this.current.version;
  }

  async save({ en, ar, important }: { en: string; ar: string; important: boolean }): Promise<FightRules> {
    const next = { en, ar, version: this.current.version + (important ? 1 : 0) };
    await this.#store.saveFightRules(next);
    return (this.current = next);
  }

  /** `version` is the one they read, which may have changed while they did. */
  check(version: number): void {
    if (version !== this.current.version) throw new UserError('rules_changed', 'The fight rules changed just now. Read them again.', 409);
  }
}

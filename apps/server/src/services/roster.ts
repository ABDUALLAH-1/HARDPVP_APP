import { createHash } from 'node:crypto';
import { LADDERS, LEVELS, type Ladder, type Level, type Rank } from '@hardpvp/shared';
import type { Store } from '../db/store.ts';
import type { Clans } from './clans.ts';
import type { People } from './people.ts';

type RosterRank = Pick<Rank, 'level' | 'tier' | 'label' | 'placementsLeft'>;

/** What RockHard Bot knows about a player. Changing it changes `bot/server/src/services/game.ts` too. */
export interface RosterPlayer {
  discordId: string;
  number: number;
  robloxId: string;
  robloxName: string;
  /** The tag of their Clan. */
  tag: string | null;
  ranks: Record<Ladder, RosterRank>;
  /** The higher of the two ranks. null while neither ladder has placed the player. */
  level: Level | null;
}
export interface RosterPage {
  version: string;
  /** null when nothing changed since the version that was asked about. */
  players: RosterPlayer[] | null;
}

/**
 * Every linked player, for RockHard Bot. It is always the whole list, so whatever the bot missed while it was
 * down is in the next one it reads. The version comes from the content, so a restart does not make it new.
 */
export class Roster {
  readonly #store: Store;
  readonly #people: People;
  readonly #clans: Pick<Clans, 'of' | 'revision'>;
  #revision = '';
  #page = { version: '', players: [] as RosterPlayer[] };

  constructor(store: Store, people: People, clans: Pick<Clans, 'of' | 'revision'>) {
    this.#store = store;
    this.#people = people;
    this.#clans = clans;
  }

  async read(since: string | null): Promise<RosterPage> {
    const revision = `${this.#people.revision}:${this.#clans.revision}`;
    if (revision !== this.#revision) {
      const players = await this.#build();
      const version = createHash('sha256').update(JSON.stringify(players)).digest('base64url').slice(0, 22);
      this.#page = { version, players };
      this.#revision = revision;
    }
    const { version, players } = this.#page;
    return { version, players: since === version ? null : players };
  }

  async #build(): Promise<RosterPlayer[]> {
    const docs = await this.#store.players.find({ roblox: { $ne: null } }).sort({ number: 1 }).toArray();
    return docs.map((doc) => {
      const rank = (ladder: Ladder): RosterRank => {
        const { level, tier, label, placementsLeft } = this.#people.rank(doc, ladder);
        return { level, tier, label, placementsLeft };
      };
      const ranks = { solo: rank('solo'), team: rank('team') };
      const best = Math.max(...LADDERS.map((ladder) => (ranks[ladder].level ? LEVELS.indexOf(ranks[ladder].level) : -1)));
      return {
        discordId: doc.discord.id,
        number: doc.number,
        robloxId: doc.roblox!.id,
        robloxName: doc.roblox!.username,
        tag: this.#clans.of(doc._id)?.tag ?? null,
        ranks,
        level: LEVELS[best] ?? null,
      };
    });
  }
}

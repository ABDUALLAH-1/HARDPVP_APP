import type { Desk } from './desk.ts';
import { randomUUID } from 'node:crypto';
import { NEW_SKILL, type Arena, type Ladder, type Mode, type Notice, type Settings } from '@hardpvp/shared';
import type { Matchmaker } from '../engine/matchmaker.ts';
import type { PlayerDoc } from '../db/store.ts';
import type { Eligibility } from './eligibility.ts';
import { UserError } from './errors.ts';
import type { Parties } from './parties.ts';
import type { People } from './people.ts';
import type { PrivateMatches } from './private-matches.ts';

export interface SearchDeps {
  log: Desk['post'];
  now: () => number;
  queue: Matchmaker;
  people: People;
  parties: Parties;
  privates: PrivateMatches;
  eligibility: Eligibility;
  settings: () => Settings;
  arenas: () => Arena[];
  inGame: (doc: PlayerDoc | undefined) => boolean;
  /** Their app shows whether they are searching. */
  changed: (playerId: string) => void;
  notify: (playerId: string, notice: Omit<Notice, 'id'>) => void;
}

/** Searching for a Match: who may start, and telling everybody in a Party when it starts or stops. */
export class Search {
  readonly #d: SearchDeps;

  constructor(deps: SearchDeps) {
    this.#d = deps;
  }

  /** Those of these Modes that have an Arena. */
  playable(modes: readonly Mode[]): Mode[] {
    const playable = modes.filter((mode) => this.#d.arenas().some((a) => a.enabled && a.modes.includes(mode)));
    if (playable.length === 0) throw new UserError('no_arena', 'There is no map ready for that mode yet.');
    return playable;
  }

  async start(playerId: string, modes: readonly Mode[], ranked: boolean): Promise<void> {
    const { now, queue, people, parties, privates, eligibility, settings, changed } = this.#d;
    const met = await people.metLately(parties.of(playerId)?.members ?? [playerId]);
    const party = parties.of(playerId);
    const ids = party ? party.members : [playerId];
    if (party && party.leaderId !== playerId) throw new UserError('party_leader', 'Only the party leader can start a search.');
    if (!settings().queueOpen) throw new UserError('queue_closed', 'Matchmaking is closed right now.');
    if (ranked && !settings().rankedOpen) throw new UserError('ranked_closed', 'Ranked matches are closed right now.');
    const fitting = modes.filter((mode) => Number(mode[0]) >= ids.length);
    if (fitting.length === 0) throw new UserError('party_big', `Your party of ${ids.length} does not fit in ${modes.join(' or ')}.`);
    const docs = ids.map((id) => {
      const doc = eligibility.play(id, playerId);
      if (doc.penalty.until > now()) {
        const minutes = Math.ceil((doc.penalty.until - now()) / 60_000);
        const who = people.card(doc).name;
        throw new UserError(
          'cooldown',
          id === playerId
            ? `You can search again in ${minutes} minute${minutes === 1 ? '' : 's'}.`
            : `${who} can search again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
        );
      }
      return doc;
    });
    const hidden = docs.find((d) => privates.of(d._id));
    if (hidden) {
      const { name } = people.card(hidden);
      throw new UserError('in_private', hidden._id === playerId ? 'Leave the private match first.' : `${name} is in a private match.`);
    }
    const playable = this.playable(fitting);
    for (const id of ids) queue.leave(id);
    const ratings = (ladder: Ladder) => docs.map((d) => (d.ladders[ladder].skill ?? NEW_SKILL).rating);
    queue.join({
      id: randomUUID(),
      playerIds: [...ids],
      ratings: { solo: ratings('solo'), team: ratings('team') },
      met,
      modes: playable,
      ranked,
      since: now(),
      holding: false,
    });
    for (const id of ids) changed(id);
    this.#d.log('search', 'search', { who: docs.map((d) => people.card(d).name).join(', '), modes: playable.join(', ') });
  }

  /** Takes them, and whoever searches with them, out. */
  stop(playerId: string): void {
    for (const id of this.#d.queue.leave(playerId)?.playerIds ?? []) this.#d.changed(id);
  }

  /** Someone who left the Game Server cannot be matched. */
  dropAbsent(): void {
    const { queue, people, inGame, changed, notify } = this.#d;
    for (const id of queue.entries.flatMap((e) => e.playerIds)) {
      if (inGame(people.cached(id))) continue;
      for (const member of queue.leave(id)?.playerIds ?? []) {
        changed(member);
        notify(member, { tone: 'info', title: 'Search stopped', body: 'Someone left the server.' });
      }
    }
  }
}

import { randomUUID } from 'node:crypto';
import type { Notice, PresenceState } from '@hardpvp/shared';
import type { Matchmaker } from '../engine/matchmaker.ts';
import type { Challenges } from './challenges.ts';
import type { Friends } from './friends.ts';
import type { Parties } from './parties.ts';
import type { People } from './people.ts';
import type { PrivateMatches } from './private-matches.ts';
import type { Sockets } from './sockets.ts';

export interface AppUpdatesDeps {
  sockets: Sockets;
  people: People;
  friends: Friends;
  parties: Parties;
  privates: PrivateMatches;
  challenges: Challenges;
  queue: Matchmaker;
  presence: (playerId: string) => PresenceState;
  later: (work: Promise<unknown>) => void;
}

/** What a connected app is told. Each call sends one part as it is now, and nothing to an app that is closed. */
export class AppUpdates {
  readonly #d: AppUpdatesDeps;
  /** Players whose app is about to be told how they are now. */
  readonly #unsent = new Set<string>();

  constructor(deps: AppUpdatesDeps) {
    this.#d = deps;
  }

  me(playerId: string): void {
    const doc = this.#d.people.cached(playerId);
    if (doc) this.#d.sockets.send(playerId, { t: 'me', me: this.#d.people.me(doc) });
  }
  everyone(): void {
    this.#d.sockets.players.forEach((id) => this.me(id));
  }
  /** A Player was written to. Changes that come together make one message. */
  changed(playerId: string): void {
    if (this.#unsent.has(playerId) || !this.#d.sockets.online(playerId)) return;
    this.#unsent.add(playerId);
    queueMicrotask(() => {
      this.#unsent.delete(playerId);
      this.me(playerId);
    });
  }

  notify(playerId: string, notice: Omit<Notice, 'id'>): void {
    this.#d.sockets.send(playerId, { t: 'notice', notice: { id: randomUUID(), ...notice } });
  }
  /** Something one Player asks another. Somebody who blocked them hears nothing. */
  notifyFrom(from: string, to: string, notice: Omit<Notice, 'id'>): void {
    if (!this.#d.people.blocks(to, from)) this.notify(to, notice);
  }

  queue(playerId: string): void {
    const entry = this.#d.queue.of(playerId);
    this.#d.sockets.send(playerId, {
      t: 'queue',
      queue: entry ? { modes: entry.modes, ranked: entry.ranked, since: entry.since, holding: entry.holding } : null,
    });
  }

  party(playerId: string): void {
    const { sockets, people, parties, presence } = this.#d;
    if (!sockets.online(playerId)) return;
    const card = (id: string) => {
      const doc = people.cached(id);
      return doc ? people.card(doc) : null;
    };
    const party = parties.of(playerId);
    sockets.send(playerId, {
      t: 'party',
      party: party
        ? {
            id: party.id,
            leaderId: party.leaderId,
            members: party.members.flatMap((id) => {
              const c = card(id);
              return c ? [{ ...c, presence: presence(id) }] : [];
            }),
            invited: [...party.invites.keys()].flatMap((id) => card(id) ?? []),
          }
        : null,
      invites: parties.invitesFor(playerId, card),
    });
  }

  private(playerId: string): void {
    this.#d.sockets.send(playerId, { t: 'private', room: this.#d.privates.view(playerId), invites: this.#d.privates.invitesFor(playerId) });
  }
  challenges(playerId: string): void {
    this.#d.sockets.send(playerId, { t: 'challenges', ...this.#d.challenges.view(playerId) });
  }
  friends(...playerIds: string[]): void {
    const { sockets, friends, presence, later } = this.#d;
    for (const id of playerIds) {
      if (sockets.online(id)) later(friends.view(id, presence).then((list) => sockets.send(id, { t: 'friends', friends: list })));
    }
  }
}

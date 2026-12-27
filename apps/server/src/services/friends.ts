import { rules, type FriendsView, type PresenceState } from '@hardpvp/shared';
import { pairId, type FriendDoc, type Store } from '../db/store.ts';
import { UserError } from './errors.ts';
import type { People } from './people.ts';


export class Friends {
  readonly #store: Store;
  readonly #people: People;
  readonly #now: () => number;
  /** Links of connected players. */
  readonly #links = new Map<string, FriendDoc[]>();

  constructor(store: Store, people: People, now: () => number) {
    this.#store = store;
    this.#people = people;
    this.#now = now;
  }

  async load(playerId: string): Promise<void> {
    this.#links.set(playerId, await this.#store.friends.find({ players: playerId }).limit(rules.friendLimit * 2).toArray());
  }
  forget(playerId: string): void {
    this.#links.delete(playerId);
  }
  /** Friends who may see this player come and go. */
  friendIds(playerId: string): string[] {
    return (this.#links.get(playerId) ?? []).filter((l) => l.state === 'friends').map((l) => other(l, playerId));
  }

  async view(playerId: string, presence: (id: string) => PresenceState): Promise<FriendsView> {
    const links = this.#links.get(playerId) ?? [];
    const blocked = this.#people.cached(playerId)?.blocked ?? [];
    const docs = await this.#people.many([...links.map((l) => other(l, playerId)), ...blocked]);
    const cards = blocked.flatMap((id) => docs.get(id) ?? []).map((doc) => this.#people.card(doc));
    const view: FriendsView = { friends: [], received: [], sent: [], blocked: cards };
    for (const link of links) {
      const doc = docs.get(other(link, playerId));
      if (!doc) continue;
      const card = this.#people.card(doc);
      if (link.state === 'friends') view.friends.push({ ...card, presence: presence(doc._id) });
      else if (link.from === playerId) view.sent.push(card);
      else if (!blocked.includes(doc._id)) view.received.push(card);
    }
    const order: PresenceState[] = ['match', 'queue', 'ingame', 'app', 'offline'];
    view.friends.sort(
      (a, b) => order.indexOf(a.presence) - order.indexOf(b.presence) || a.name.localeCompare(b.name),
    );
    return view;
  }

  /** Returns the players whose lists changed. */
  async add(from: string, to: string): Promise<string[]> {
    if (from === to) throw new UserError('friend_self', 'You cannot add yourself.');
    await this.#people.must(to);
    const _id = pairId(from, to);
    const existing = await this.#store.friends.findOne({ _id });
    if (existing?.state === 'friends') throw new UserError('friend_already', 'You are already friends.');
    if (existing?.from === from) throw new UserError('friend_sent', 'Your request is already waiting.');
    if (existing) return this.accept(from, to);
    if ((this.#links.get(from)?.length ?? 0) >= rules.friendLimit) throw new UserError('friend_limit', 'Your friends list is full.');
    await this.#store.friends.updateOne(
      { _id },
      { $setOnInsert: { players: [from, to], state: 'pending', from, at: this.#now() } },
      { upsert: true },
    );
    return this.#changed(from, to);
  }

  async accept(playerId: string, from: string): Promise<string[]> {
    const result = await this.#store.friends.updateOne(
      { _id: pairId(playerId, from), state: 'pending', from },
      { $set: { state: 'friends', at: this.#now() } },
    );
    if (result.matchedCount === 0) throw new UserError('friend_gone', 'That request is no longer open.');
    return this.#changed(playerId, from);
  }

  /** Removes a friend, declines a request or takes one back. */
  async remove(playerId: string, target: string): Promise<string[]> {
    await this.#store.friends.deleteOne({ _id: pairId(playerId, target) });
    return this.#changed(playerId, target);
  }

  async #changed(...playerIds: string[]): Promise<string[]> {
    await Promise.all(playerIds.filter((id) => this.#links.has(id)).map((id) => this.load(id)));
    return playerIds;
  }
}

const other = (link: FriendDoc, playerId: string): string =>
  link.players[0] === playerId ? link.players[1] : link.players[0];

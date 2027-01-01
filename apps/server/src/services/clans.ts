import type { Desk } from './desk.ts';
import { randomUUID } from 'node:crypto';
import {
  clanPrice,
  rules,
  type ClanCard,
  type ClanView,
  type ClanWarView,
  type ClansPage,
  type PresenceState,
  type clanInputSchema,
} from '@hardpvp/shared';
import type { z } from 'zod';
import type { ClanDoc, MatchDoc, PlayerDoc, Store } from '../db/store.ts';
import { UserError } from './errors.ts';
import type { People } from './people.ts';
import type { StarBook } from './stars.ts';

export interface ClansDeps {
  log: Desk['post'];
  now: () => number;
  store: Store;
  people: People;
  stars: StarBook;
  /** What their Membership takes off, in percent. */
  off: (doc: PlayerDoc) => number;
  presence: (playerId: string) => PresenceState;
  wars: (clanId: string, viewerId: string) => ClanWarView[];
  /** Their tag changed, or they were invited. */
  onChange: (playerIds: string[]) => void;
}

const LISTED = 50;

/** Every Clan is kept in memory, because the tag stands on every card of every member. */
export class Clans {
  readonly #d: ClansDeps;
  readonly #clans = new Map<string, ClanDoc>();
  readonly #of = new Map<string, ClanDoc>();
  /** Goes up whenever somebody's tag may have changed. */
  revision = 0;
  /** Changes happen one after another, or two Players could join on the same last place. */
  #line: Promise<unknown> = Promise.resolve();

  constructor(deps: ClansDeps) {
    this.#d = deps;
  }

  async open(): Promise<void> {
    for (const doc of await this.#d.store.clans.find().toArray()) this.#keep(doc);
  }
  #keep(doc: ClanDoc): void {
    this.#forget(doc._id);
    this.#clans.set(doc._id, doc);
    for (const id of doc.members) this.#of.set(id, doc);
  }
  #forget(id: string): void {
    this.revision++;
    for (const member of this.#clans.get(id)?.members ?? []) this.#of.delete(member);
    this.#clans.delete(id);
  }

  of(playerId: string): { id: string; tag: string } | null {
    const clan = this.#of.get(playerId);
    return clan ? { id: clan._id, tag: clan.tag } : null;
  }
  get(id: string): Readonly<ClanDoc> | undefined {
    return this.#clans.get(id);
  }

  // ------------------------------------------------------------ reading

  #ranked(): ClanDoc[] {
    return [...this.#clans.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.createdAt - b.createdAt);
  }
  #card(clan: ClanDoc, place: number): ClanCard {
    const { _id, name, tag, members, points, wins } = clan;
    return { id: _id, name, tag, members: members.length, points, wins, place };
  }
  async view(id: string, viewerId: string): Promise<ClanView> {
    const place = this.#ranked().findIndex((c) => c._id === id) + 1;
    const clan = this.must(id);
    const invited = clan.leaderId === viewerId ? clan.invited : [];
    const docs = await this.#d.people.many([...clan.members, ...invited]);
    const cards = (ids: string[]) => ids.flatMap((i) => (docs.has(i) ? [this.#d.people.card(docs.get(i)!)] : []));
    return {
      ...this.#card(clan, place),
      leaderId: clan.leaderId,
      createdAt: clan.createdAt,
      players: cards(clan.members).map((card) => ({ ...card, presence: this.#d.presence(card.id) })),
      invited: cards(invited),
    };
  }
  async page(viewerId: string): Promise<ClansPage> {
    const cards = this.#ranked().map((clan, i) => ({ clan, card: this.#card(clan, i + 1) }));
    const mine = this.#of.get(viewerId);
    return {
      clans: cards.slice(0, LISTED).map((c) => c.card),
      mine: mine ? await this.view(mine._id, viewerId) : null,
      wars: mine ? this.#d.wars(mine._id, viewerId) : [],
      invites: cards.filter((c) => c.clan.invited.includes(viewerId)).map((c) => c.card),
    };
  }

  // ------------------------------------------------------------ changing

  #next<T>(work: () => Promise<T>): Promise<T> {
    const next = this.#line.then(work, work);
    this.#line = next.catch(() => null);
    return next;
  }
  /** Throws when it does not exist. */
  must(id: string): ClanDoc {
    const clan = this.#clans.get(id);
    if (!clan) throw new UserError('no_clan', 'That clan does not exist any more.', 404);
    return clan;
  }
  /** The Clan this Player leads. Throws when they lead none. */
  led(playerId: string): ClanDoc {
    const clan = this.#of.get(playerId);
    if (clan?.leaderId !== playerId) throw new UserError('clan_leader', 'Only the leader of a clan can do that.', 403);
    return clan;
  }
  async #save(clan: ClanDoc, change: Partial<ClanDoc>, touched: string[]): Promise<void> {
    // Points can grow at the same moment, so only what changed is written.
    await this.#d.store.clans.updateOne({ _id: clan._id }, { $set: change });
    this.#keep({ ...this.must(clan._id), ...change });
    this.#d.onChange(touched);
  }

  create(playerId: string, input: z.output<typeof clanInputSchema>): Promise<ClanView> {
    return this.#next(() => this.#create(playerId, input));
  }
  async #create(playerId: string, { name, tag, price: agreed }: z.output<typeof clanInputSchema>): Promise<ClanView> {
    if (!rules.clansOpen) throw new UserError('clans_closed', 'New clans are closed right now.');
    if (this.#of.has(playerId)) throw new UserError('in_clan', 'You are already in a clan.');
    const key = name.toLowerCase().replace(/\s+/g, ' ');
    for (const clan of this.#clans.values()) {
      if (clan.key === key) throw new UserError('clan_name', 'There is already a clan with that name.', 409);
      if (clan.tag === tag) throw new UserError('clan_tag', 'There is already a clan with that tag.', 409);
    }
    const price = clanPrice(this.#d.now(), this.#d.off(await this.#d.people.must(playerId)));
    if (price !== agreed) throw new UserError('price', 'The price changed. Look again.', 409);
    const doc: ClanDoc = {
      _id: randomUUID().slice(0, 13), name, key, tag, leaderId: playerId, members: [playerId], invited: [],
      createdAt: this.#d.now(), points: 0, wins: 0,
    };
    const undo = price > 0 ? await this.#d.stars.spend(playerId, price, 'clan', name) : null;
    await this.#d.store.clans.insertOne(doc).catch(async (error) => {
      await undo?.();
      throw error;
    });
    this.#keep(doc);
    this.#d.onChange([playerId]);
    await this.#log('clanNew', playerId, doc);
    return this.view(doc._id, playerId);
  }

  invite(playerId: string, targetId: string): Promise<ClanDoc> {
    return this.#next(() => this.#invite(playerId, targetId));
  }
  async #invite(playerId: string, targetId: string): Promise<ClanDoc> {
    const clan = this.led(playerId);
    const target = await this.#d.people.must(targetId);
    if (!target.roblox) throw new UserError('no_roblox', 'They have not linked Roblox yet.');
    if (this.#of.has(targetId)) throw new UserError('in_clan', 'They are already in a clan.');
    if (clan.invited.includes(targetId)) throw new UserError('clan_invited', 'They are already invited.');
    if (clan.members.length + clan.invited.length >= rules.clanSize) throw new UserError('clan_full', `A clan holds ${rules.clanSize} players.`);
    await this.#save(clan, { invited: [...clan.invited, targetId] }, [targetId]);
    return clan;
  }
  accept(playerId: string, clanId: string): Promise<void> {
    return this.#next(() => this.#accept(playerId, clanId));
  }
  async #accept(playerId: string, clanId: string): Promise<void> {
    const clan = this.must(clanId);
    if (!clan.invited.includes(playerId)) throw new UserError('clan_gone', 'That invite is no longer open.');
    if (this.#of.has(playerId)) throw new UserError('in_clan', 'You are already in a clan.');
    if (clan.members.length >= rules.clanSize) throw new UserError('clan_full', `A clan holds ${rules.clanSize} players.`);
    await this.#save(clan, { members: [...clan.members, playerId], invited: clan.invited.filter((i) => i !== playerId) }, [playerId]);
    await this.#log('clanJoin', playerId, clan);
  }
  decline(playerId: string, clanId: string): Promise<void> {
    return this.#next(() => this.#decline(playerId, clanId));
  }
  async #decline(playerId: string, clanId: string): Promise<void> {
    const clan = this.must(clanId);
    await this.#save(clan, { invited: clan.invited.filter((i) => i !== playerId) }, [playerId]);
  }
  /** The leader takes back an invite the same way as they remove a member. */
  kick(playerId: string, targetId: string): Promise<void> {
    return this.#next(() => this.#kick(playerId, targetId));
  }
  async #kick(playerId: string, targetId: string): Promise<void> {
    const clan = this.led(playerId);
    if (targetId === playerId) throw new UserError('clan_self', 'Leave the clan instead.');
    const without = (list: string[]) => list.filter((i) => i !== targetId);
    const member = clan.members.includes(targetId);
    await this.#save(clan, { members: without(clan.members), invited: without(clan.invited) }, [targetId]);
    // Taking back an invite is not worth a line.
    if (member) await this.#log('clanKick', targetId, clan);
  }
  lead(playerId: string, targetId: string): Promise<void> {
    return this.#next(() => this.#lead(playerId, targetId));
  }
  async #lead(playerId: string, targetId: string): Promise<void> {
    const clan = this.led(playerId);
    if (!clan.members.includes(targetId)) throw new UserError('clan_member', 'They are not in your clan.');
    await this.#save(clan, { leaderId: targetId }, [playerId, targetId]);
  }
  /** Whoever has been in it longest leads next. The last one to leave closes the Clan. */
  leave(playerId: string): Promise<void> {
    return this.#next(() => this.#leave(playerId));
  }
  async #leave(playerId: string): Promise<void> {
    const clan = this.#of.get(playerId);
    if (!clan) throw new UserError('no_clan', 'You are not in a clan.', 404);
    const members = clan.members.filter((i) => i !== playerId);
    if (!members[0]) return void (await this.#remove(clan._id));
    await this.#save(clan, { members, leaderId: clan.leaderId === playerId ? members[0] : clan.leaderId }, [playerId]);
    await this.#log('clanLeave', playerId, clan);
  }
  remove(id: string): Promise<string> {
    return this.#next(() => this.#remove(id));
  }
  async #remove(id: string): Promise<string> {
    const clan = this.must(id);
    await this.#d.store.clans.deleteOne({ _id: id });
    this.#forget(id);
    this.#d.onChange([...clan.members, ...clan.invited]);
    this.#d.log('clan', 'clanGone', { clan: clan.name });
    return clan.name;
  }

  async #log(text: 'clanNew' | 'clanJoin' | 'clanLeave' | 'clanKick', playerId: string, clan: ClanDoc): Promise<void> {
    const doc = await this.#d.people.must(playerId);
    this.#d.log('clan', text, { who: this.#d.people.card(doc).name, clan: clan.name });
  }

  // ------------------------------------------------------------ points

  async addPoints(id: string, points: number): Promise<void> {
    const clan = this.must(id);
    clan.points += points;
    await this.#d.store.clans.updateOne({ _id: id }, { $inc: { points } });
  }

  async matchSaved(match: MatchDoc): Promise<void> {
    if (!match.ranked || match.winner === null) return;
    const side = (won: boolean) => match.players.filter((p) => (p.team === match.winner) === won);
    const beaten = new Set(side(false).flatMap((p) => this.#of.get(p.id)?._id ?? []));
    for (const player of side(true)) {
      const clan = this.#of.get(player.id);
      if (!clan || player.forfeited) continue;
      const points = [...beaten].some((id) => id !== clan._id) ? rules.clanWinOverClan : rules.clanWin;
      clan.points += points;
      clan.wins += 1;
      await this.#d.store.clans.updateOne({ _id: clan._id }, { $inc: { points, wins: 1 } });
    }
  }
}

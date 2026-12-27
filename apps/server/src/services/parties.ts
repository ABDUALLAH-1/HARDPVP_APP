import { rules, type PartyInvite, type PlayerCard } from '@hardpvp/shared';
import { UserError } from './errors.ts';

const PARTY_SIZE = 3;

export interface Party {
  id: string;
  leaderId: string;
  members: string[];
  invites: Map<string, { from: string; at: number }>;
}

interface Deps {
  now: () => number;
  newId: () => string;
  /** Whoever invited somebody who blocked them is not told. */
  blocks: (playerId: string, other: string) => boolean;
  /** `regrouped` when someone joined or left, and not when only an invite came or went. */
  onChange: (playerIds: string[], regrouped: boolean) => void;
}

/** Parties live in memory: after a restart everyone is simply on their own again. */
export class Parties {
  readonly #parties = new Map<string, Party>();
  readonly #away = new Map<string, number>();
  readonly #deps: Deps;

  constructor(deps: Deps) {
    this.#deps = deps;
  }

  of(playerId: string): Party | null {
    for (const party of this.#parties.values()) if (party.members.includes(playerId)) return party;
    return null;
  }

  invitesFor(playerId: string, card: (id: string) => PlayerCard | null): PartyInvite[] {
    const list: PartyInvite[] = [];
    for (const party of this.#parties.values()) {
      const invite = party.invites.get(playerId);
      const from = invite && card(invite.from);
      if (invite && from && !this.#deps.blocks(playerId, invite.from)) list.push({ partyId: party.id, from, at: invite.at });
    }
    return list;
  }

  invite(from: string, to: string): void {
    if (from === to) throw new UserError('party_self', 'You cannot invite yourself.');
    const party = this.of(from) ?? this.#create(from);
    if (party.members.includes(to)) throw new UserError('party_member', 'They are already in your party.');
    if (party.members.length + party.invites.size >= PARTY_SIZE) {
      throw new UserError('party_full', `A party holds ${PARTY_SIZE} players.`);
    }
    party.invites.set(to, { from, at: this.#deps.now() });
    this.#deps.onChange([...party.members, to], false);
  }

  accept(playerId: string, partyId: string): void {
    const party = this.#parties.get(partyId);
    if (!party?.invites.has(playerId)) throw new UserError('party_gone', 'That invite is no longer open.');
    if (party.members.length >= PARTY_SIZE) throw new UserError('party_full', 'That party is full now.');
    this.leave(playerId);
    party.invites.delete(playerId);
    party.members.push(playerId);
    this.#deps.onChange([...party.members], true);
  }

  decline(playerId: string, partyId: string): void {
    const party = this.#parties.get(partyId);
    if (!party?.invites.delete(playerId)) return;
    this.#deps.onChange([playerId, ...party.members], false);
    this.#dissolveIfAlone(party);
  }

  leave(playerId: string): void {
    const party = this.of(playerId);
    if (!party) return;
    party.members = party.members.filter((id) => id !== playerId);
    if (party.leaderId === playerId) party.leaderId = party.members[0] ?? '';
    this.#deps.onChange([playerId, ...party.members], true);
    this.#dissolveIfAlone(party);
  }

  kick(leaderId: string, playerId: string): void {
    const party = this.of(leaderId);
    if (!party || party.leaderId !== leaderId) throw new UserError('party_leader', 'Only the party leader can do that.');
    if (party.invites.delete(playerId)) {
      this.#deps.onChange([playerId, ...party.members], false);
      this.#dissolveIfAlone(party);
    } else if (party.members.includes(playerId) && playerId !== leaderId) this.leave(playerId);
  }

  setAway(playerId: string, away: boolean): void {
    if (away) this.#away.set(playerId, this.#deps.now());
    else this.#away.delete(playerId);
  }

  tick(): void {
    const now = this.#deps.now();
    for (const [playerId, since] of this.#away) {
      if (now - since < rules.awaySeconds * 1000) continue;
      this.#away.delete(playerId);
      this.leave(playerId);
    }
    for (const party of [...this.#parties.values()]) {
      for (const [playerId, invite] of party.invites) {
        if (now - invite.at < rules.inviteSeconds * 1000) continue;
        party.invites.delete(playerId);
        this.#deps.onChange([playerId, ...party.members], false);
        this.#dissolveIfAlone(party);
      }
    }
  }

  #create(leaderId: string): Party {
    const party: Party = { id: this.#deps.newId(), leaderId, members: [leaderId], invites: new Map() };
    this.#parties.set(party.id, party);
    return party;
  }

  #dissolveIfAlone(party: Party): void {
    if (party.members.length > 0 && party.members.length + party.invites.size > 1) return;
    this.#parties.delete(party.id);
    this.#deps.onChange([...party.members, ...party.invites.keys()], false);
  }
}

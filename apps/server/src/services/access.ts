import {
  OWNER_ACCESS,
  accessRulesSchema,
  discordRolesSchema,
  withPages,
  type Access,
  type AccessPage,
  type AccessRules,
  type DiscordRoles,
  type Right,
  type StaffMember,
  type StaffRole,
} from '@hardpvp/shared';
import type { PlayerDoc, Store } from '../db/store.ts';

export interface StaffAccessDeps {
  now: () => number;
  store: Store;
  ownerDiscordIds: readonly string[];
  /** Somebody may do more or less than before. */
  onChange: () => void;
  /** Roles the Rules name, whose members have to be known too. */
  alsoWatched: () => readonly string[];
}

/** RockHard Bot speaks every 15 seconds. After this long without it, a role taken away could still open doors. */
const TRUSTED_MS = 2 * 60_000;
const NOBODY: DiscordRoles = { roles: [], members: {} };

/**
 * Who is staff and what they may do: owners everything, everyone else what their Discord roles add up to (ADR 0012).
 * While the bot is silent nobody but owners gets in, but who is staff stays as last heard, also after a restart (ADR 0023).
 */
export class StaffAccess {
  readonly #d: StaffAccessDeps;
  readonly #owners: ReadonlySet<string>;
  #rules: AccessRules = {};
  #heard: DiscordRoles = NOBODY;
  #heardAt = Number.NEGATIVE_INFINITY;

  constructor(deps: StaffAccessDeps) {
    this.#d = deps;
    this.#owners = new Set(deps.ownerDiscordIds);
  }

  async open(): Promise<void> {
    this.#rules = accessRulesSchema.safeParse(await this.#d.store.loadAccess()).data ?? {};
    this.#heard = discordRolesSchema.safeParse(await this.#d.store.loadDiscordRoles()).data ?? NOBODY;
  }

  isOwner(discordId: string): boolean {
    return this.#owners.has(discordId);
  }

  of(discordId: string): Access {
    if (this.isOwner(discordId)) return OWNER_ACCESS;
    return this.connected ? withPages(this.#given(discordId).flatMap((role) => this.#rules[role]!)) : [];
  }

  isStaff(discordId: string): boolean {
    return this.isOwner(discordId) || this.#given(discordId).length > 0;
  }

  /** What everyone sees next to their name. null for somebody who is not staff. */
  roleOf(discordId: string): StaffRole | null {
    const [id] = this.#given(discordId);
    const role = this.#heard.roles.find((r) => r.id === id);
    if (role) return { name: role.name, color: role.color };
    return this.isOwner(discordId) ? { name: null, color: '' } : null;
  }

  /** All staff by Discord account, owners first and then by their highest role. */
  get everyone(): string[] {
    const place = new Map(this.#heard.roles.map((role, i) => [role.id, i]));
    const rank = (id: string) => place.get(this.#given(id)[0] ?? '') ?? place.size;
    const others = Object.keys(this.#heard.members).filter((id) => !this.isOwner(id) && this.isStaff(id));
    return [...this.#owners, ...others.sort((a, b) => rank(a) - rank(b))];
  }

  /** Takes what the bot says and answers which roles it should name the members of. */
  async hear(next: DiscordRoles): Promise<{ watched: string[] }> {
    const isNew = JSON.stringify(next) !== JSON.stringify(this.#heard);
    const changed = isNew || !this.connected;
    this.#heard = next;
    this.#heardAt = this.#d.now();
    if (changed) this.#d.onChange();
    if (isNew) await this.#d.store.saveDiscordRoles(next);
    return { watched: [...new Set([...Object.keys(this.#rules), ...this.#d.alsoWatched()])] };
  }

  async page(playersOf: (discordIds: readonly string[]) => Promise<Map<string, PlayerDoc>>): Promise<AccessPage> {
    const ids = this.everyone;
    const players = await playersOf(ids);
    const people = ids.map((discordId): StaffMember => {
      const doc = players.get(discordId);
      return {
        discordId,
        name: this.#heard.names?.[discordId] ?? doc?.discord.name ?? discordId,
        playerId: doc?._id ?? null,
        owner: this.isOwner(discordId),
        roleIds: this.#given(discordId),
      };
    });
    return { roles: this.#heard.roles, rules: this.#rules, people, connected: this.connected };
  }

  /** Returns what changed for each role, as the Log shows it. */
  async save(rules: AccessRules): Promise<string[]> {
    const before = this.#rules;
    const next = Object.fromEntries(Object.entries(rules).filter(([, rights]) => rights.length > 0));
    await this.#d.store.saveAccess(next);
    this.#rules = next;
    this.#d.onChange();
    const names = new Map(this.#heard.roles.map((role) => [role.id, role.name]));
    return [...new Set([...Object.keys(before), ...Object.keys(next)])]
      .filter((id) => JSON.stringify(before[id]) !== JSON.stringify(next[id]))
      .map((id) => {
        const [old, now] = [before[id] ?? [], next[id] ?? []];
        const given = now.filter((right) => !old.includes(right)).map((right) => `+${right}`);
        const taken = old.filter((right) => !now.includes(right)).map((right) => `-${right}`);
        return `${names.get(id) ?? id}: ${[...given, ...taken].join(' ')}`;
      });
  }

  /** Their roles with access, highest first. */
  #given(discordId: string): string[] {
    const { members, roles } = this.#heard;
    if (!Object.hasOwn(members, discordId)) return [];
    const place = new Map(roles.map((role, i) => [role.id, i]));
    return members[discordId]!
      .filter((role) => Object.hasOwn(this.#rules, role))
      .sort((a, b) => (place.get(a) ?? place.size) - (place.get(b) ?? place.size));
  }

  /** The roles of somebody that anything here depends on. null while the bot is silent. */
  rolesOf(discordId: string): readonly string[] | null {
    if (!this.connected) return null;
    return Object.hasOwn(this.#heard.members, discordId) ? this.#heard.members[discordId]! : [];
  }
  roleName(id: string): string {
    return this.#heard.roles.find((role) => role.id === id)?.name ?? id;
  }
  get roles(): DiscordRoles['roles'] {
    return this.#heard.roles;
  }

  get connected(): boolean {
    return this.#d.now() - this.#heardAt < TRUSTED_MS;
  }
}

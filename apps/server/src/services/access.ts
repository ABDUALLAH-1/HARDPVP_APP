import {
  OWNER_ACCESS,
  accessRulesSchema,
  withPages,
  type Access,
  type AccessPage,
  type AccessRules,
  type DiscordRoles,
  type Right,
} from '@hardpvp/shared';
import type { Store } from '../db/store.ts';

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

/** Who may do what on the staff pages: owners everything, everyone else what their Discord roles add up to (ADR 0012). */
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
  }

  isOwner(discordId: string): boolean {
    return this.#owners.has(discordId);
  }

  of(discordId: string): Access {
    if (this.isOwner(discordId)) return OWNER_ACCESS;
    if (!this.connected || !Object.hasOwn(this.#heard.members, discordId)) return [];
    return withPages(this.#heard.members[discordId]!.flatMap((role): Right[] => (Object.hasOwn(this.#rules, role) ? this.#rules[role]! : [])));
  }

  /** Everyone who has any access right now, by Discord account. */
  get everyone(): string[] {
    return [...new Set([...this.#owners, ...Object.keys(this.#heard.members).filter((id) => this.of(id).length > 0)])];
  }

  /** Takes what the bot says and answers which roles it should name the members of. */
  hear(next: DiscordRoles): { watched: string[] } {
    const changed = !this.connected || JSON.stringify(next.members) !== JSON.stringify(this.#heard.members);
    this.#heard = next;
    this.#heardAt = this.#d.now();
    if (changed) this.#d.onChange();
    return { watched: [...new Set([...Object.keys(this.#rules), ...this.#d.alsoWatched()])] };
  }

  page(): AccessPage {
    const members: Record<string, number> = {};
    for (const roles of Object.values(this.#heard.members)) for (const role of roles) members[role] = (members[role] ?? 0) + 1;
    return { roles: this.#heard.roles, rules: this.#rules, members, connected: this.connected };
  }

  /** Returns the names of the roles that changed. */
  async save(rules: AccessRules): Promise<string[]> {
    const before = this.#rules;
    const next = Object.fromEntries(Object.entries(rules).filter(([, rights]) => rights.length > 0));
    await this.#d.store.saveAccess(next);
    this.#rules = next;
    this.#d.onChange();
    const names = new Map(this.#heard.roles.map((role) => [role.id, role.name]));
    return [...new Set([...Object.keys(before), ...Object.keys(next)])]
      .filter((id) => JSON.stringify(before[id]) !== JSON.stringify(next[id]))
      .map((id) => names.get(id) ?? id);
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

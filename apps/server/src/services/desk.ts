import type { DeskAnswer, DeskPost, DeskText, DiscordRole, PostKind, RankMove, Settings } from '@hardpvp/shared';

/** RockHard Bot asks every few seconds. When it is away for long, old log lines are not worth much. */
const KEEP = 500;

/** What waits for RockHard Bot: things to write in Discord and Staff Ranks to change (ADR 0024). */
export class Desk {
  readonly #settings: () => Settings;
  #next: number;
  #posts: DeskPost[] = [];
  #moves: RankMove[] = [];
  channels: Pick<DiscordRole, 'id' | 'name'>[] = [];

  constructor(settings: () => Settings, now: () => number) {
    this.#settings = settings;
    // Numbers go on growing after a restart, so what the bot carried out before is never mixed up with something new.
    this.#next = now();
  }

  /** Written only when an owner picked a channel for it. */
  post(kind: PostKind, text: DeskText, data: Record<string, string>): void {
    const channel = this.#settings().posts[kind];
    if (!channel) return;
    this.#posts.push({ id: this.#next++, kind, channel, text, data });
    if (this.#posts.length > KEEP) this.#posts.splice(0, this.#posts.length - KEEP);
  }
  move(discordId: string, give: string | null, take: string[]): void {
    this.#moves.push({ id: this.#next++, discordId, give, take });
  }

  /** Forgets everything up to `got`, which the bot carried out. */
  answer(got: number, roles: DeskAnswer['roles']): DeskAnswer {
    this.#posts = this.#posts.filter((post) => post.id > got);
    this.#moves = this.#moves.filter((move) => move.id > got);
    // One page has the lowest numbers of both lists, so that `got` never skips something that was left out.
    const page = [...this.#posts, ...this.#moves].sort((a, b) => a.id - b.id).slice(0, 60);
    const last = page.at(-1)?.id ?? got;
    return { posts: this.#posts.filter((p) => p.id <= last), moves: this.#moves.filter((m) => m.id <= last), roles };
  }
}

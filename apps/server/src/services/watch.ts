import { rules, type StaffName } from '@hardpvp/shared';
import type { MatchDoc, Store } from '../db/store.ts';
import type { KillLog, PlayerRef } from '../erlc/client.ts';
import type { Files } from './files.ts';

export interface WatchDeps {
  now: () => number;
  store: Store;
  files: Files;
  /** The HARDPVP Player on this Roblox account, if there is one. */
  find: (robloxId: string) => Promise<StaffName | null>;
  /** For somebody without an account, who cannot have a Report. */
  alert: (text: string) => void;
}

const DAY = 86_400_000;
/** More kills than anybody gets by shooting, in this many seconds. */
const bursts = () => [
  { kills: rules.burstKills1, seconds: rules.burstSeconds1 },
  { kills: rules.burstKills2, seconds: rules.burstSeconds2 },
];

/** Notices what looks like cheating and tells staff. It never punishes anybody. */
export class Watch {
  readonly #d: WatchDeps;
  readonly #kills = new Map<string, { at: number; victim: string }[]>();
  readonly #told = new Map<string, number>();

  constructor(deps: WatchDeps) {
    this.#d = deps;
  }

  /** The same two playing each other again and again without a fight, whoever wins, are trading wins. */
  async match(doc: MatchDoc): Promise<void> {
    if (!doc.ranked || doc.mode !== '1v1' || doc.winner === null) return;
    const [a, b] = doc.players;
    if (!a || !b) return;
    const recent = await this.#d.store.matches
      .find({ 'players.id': { $all: [a.id, b.id] }, mode: '1v1', ranked: true, winner: { $ne: null }, endedAt: { $gt: this.#d.now() - DAY } })
      .toArray();
    const empty = recent.filter((m) => Math.min(...m.score) === 0).length;
    if (recent.length < rules.tradeMatches || (empty / recent.length) * 100 < rules.tradePercent) return;
    const pair = [a, b].sort((x, y) => x.id.localeCompare(y.id)).map(({ id, name }) => ({ id, name }));
    const day = Math.floor(this.#d.now() / DAY);
    await this.#d.files.suspect(
      `trade:${pair.map((p) => p.id).join(':')}:${day}`,
      'trading',
      `${recent.length} ranked 1v1s against each other in 24 hours, and in ${empty} of them the loser won no round.`,
      pair,
      doc._id,
    );
  }

  async kills(fresh: readonly KillLog[]): Promise<void> {
    const killers = new Map<string, PlayerRef>();
    for (const { killer, victim, timestamp } of fresh) {
      if (killer.id === victim.id) continue;
      const list = this.#kills.get(killer.id) ?? [];
      list.push({ at: timestamp, victim: victim.id });
      this.#kills.set(killer.id, list);
      killers.set(killer.id, killer);
    }
    const now = Math.floor(this.#d.now() / 1000);
    for (const [id, list] of this.#kills) {
      const kept = list.filter((k) => now - k.at < 180);
      if (kept.length > 0) this.#kills.set(id, kept);
      else this.#kills.delete(id);
    }
    for (const [id, at] of this.#told) if (now - at > 600) this.#told.delete(id);
    for (const [id, killer] of killers) {
      const burst = bursts().find(({ kills, seconds }) => densest(this.#kills.get(id) ?? [], seconds) >= kills);
      if (!burst || this.#told.has(id)) continue;
      this.#told.set(id, now);
      const text = `${densest(this.#kills.get(id)!, burst.seconds)} kills in ${burst.seconds} seconds.`;
      const player = await this.#d.find(id);
      if (player) await this.#d.files.suspect(`kills:${id}:${now}`, 'cheating', text, [player], null);
      else this.#d.alert(`${killer.name}: ${text}`);
    }
  }
}

/** The most kills within any stretch of this many seconds. */
function densest(kills: readonly { at: number }[], seconds: number): number {
  const times = kills.map((k) => k.at).sort((a, b) => a - b);
  let most = 0;
  for (let from = 0, to = 0; to < times.length; to++) {
    while (times[to]! - times[from]! >= seconds) from++;
    most = Math.max(most, to - from + 1);
  }
  return most;
}

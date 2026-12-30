import { rules, type StaffName } from '@hardpvp/shared';
import type { MatchDoc, Store } from '../db/store.ts';
import type { KillLog, PlayerRef, Snapshot } from '../erlc/client.ts';
import type { Files } from './files.ts';

export interface WatchDeps {
  now: () => number;
  store: Store;
  files: Files;
  /** The HARDPVP Player on this Roblox account, if there is one. */
  find: (robloxId: string) => Promise<StaffName | null>;
  /** For somebody without an account, who cannot have a Report. */
  alert: (text: string) => void;
  /** Somebody in a Match, who is teleported to the fight and comes back every round. */
  excused: (robloxId: string) => boolean;
}

const DAY = 86_400_000;
const FAR_SECONDS = 600;
/** Nobody is judged by a place older than this. */
const PLACES_MS = 20_000;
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
  readonly #runs = new Map<string, number[]>();
  readonly #far = new Map<string, number[]>();
  /** Where everybody was, newest last. */
  #places: { at: number; of: Map<string, { x: number; z: number }> }[] = [];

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
    const odd: { killer: PlayerRef; key: string; text: string }[] = this.#skill(fresh, now);
    for (const [id, killer] of killers) {
      const burst = bursts().find(({ kills, seconds }) => densest(this.#kills.get(id) ?? [], seconds) >= kills);
      if (!burst || this.#told.has(id)) continue;
      this.#told.set(id, now);
      const text = `${densest(this.#kills.get(id)!, burst.seconds)} kills in ${burst.seconds} seconds.`;
      odd.push({ killer, key: `kills:${id}:${now}`, text });
    }
    for (const { killer, key, text } of odd) {
      const player = await this.#d.find(killer.id);
      if (player) await this.#d.files.suspect(key, 'cheating', text, [player], null);
      else this.#d.alert(`${killer.name}: ${text}`);
    }
  }

  onSnapshot({ requestedAt: at, players }: Snapshot): void {
    const of = new Map(players.flatMap((p) => (p.location ? [[p.id, p.location] as const] : [])));
    this.#places = [...this.#places.filter((p) => at - p.at < PLACES_MS), { at, of }];
  }

  /** What aiming by a program looks like from outside: nobody ever hits back, or the shots come from where nobody is seen. */
  #skill(fresh: readonly KillLog[], now: number): { killer: PlayerRef; key: string; text: string }[] {
    const odd: { killer: PlayerRef; key: string; text: string }[] = [];
    const day = Math.floor(now / 86_400);
    for (const { killer, victim, timestamp } of [...fresh].sort((a, b) => a.timestamp - b.timestamp)) {
      this.#runs.delete(victim.id);
      if (killer.id === victim.id || this.#d.excused(killer.id) || this.#d.excused(victim.id)) continue;
      const run = [...(this.#runs.get(killer.id) ?? []), timestamp].filter((at) => timestamp - at < rules.runMinutes * 60);
      this.#runs.set(killer.id, run);
      if (run.length >= rules.runKills) {
        this.#runs.delete(killer.id);
        const text = `${run.length} kills in ${rules.runMinutes} minutes without dying once.`;
        odd.push({ killer, key: `run:${killer.id}:${day}`, text });
      }
      if (!this.#wereFar(killer.id, victim.id, timestamp * 1000)) continue;
      const far = [...(this.#far.get(killer.id) ?? []), timestamp].filter((at) => timestamp - at < FAR_SECONDS);
      this.#far.set(killer.id, far);
      if (far.length >= rules.farKills) {
        this.#far.delete(killer.id);
        const text = `${far.length} kills from very far away in ${FAR_SECONDS / 60} minutes.`;
        odd.push({ killer, key: `far:${killer.id}:${day}`, text });
      }
    }
    for (const [map, seconds] of [[this.#runs, rules.runMinutes * 60], [this.#far, FAR_SECONDS]] as const) {
      for (const [id, times] of map) if (now - times.at(-1)! > seconds) map.delete(id);
    }
    return odd;
  }

  /** Whether the last two places before the kill were both far apart. One can come from before a teleport. */
  #wereFar(a: string, b: string, at: number): boolean {
    const before = this.#places.filter((p) => p.at <= at && at - p.at < PLACES_MS).slice(-2);
    return before.length === 2 && before.every(({ of }) => {
      const [from, to] = [of.get(a), of.get(b)];
      return !!from && !!to && Math.hypot(from.x - to.x, from.z - to.z) >= rules.farDistance;
    });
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

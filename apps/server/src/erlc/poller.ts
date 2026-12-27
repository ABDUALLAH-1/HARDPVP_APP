import { ErlcError, type ErlcClient, type KillLog, type Snapshot } from './client.ts';

export interface PollerOptions {
  client: Pick<ErlcClient, 'snapshot' | 'rates'>;
  now: () => number;
  /** How often fresh data is wanted right now, in milliseconds. */
  wantedEvery: () => number;
  onSnapshot: (snapshot: Snapshot, newKills: KillLog[]) => void;
  onError?: (error: ErlcError) => void;
}

/** Asks ER:LC for the server's state as often as is useful and as often as it allows. */
export class Poller {
  readonly #options: PollerOptions;
  readonly #seen = new Map<string, number>();
  #busy = false;
  #nextAt = 0;
  #failures = 0;
  #baseline = true;
  latest: Snapshot | null = null;
  lastError: ErlcError | null = null;
  intervalMs = 0;

  constructor(options: PollerOptions) {
    this.#options = options;
  }

  get healthy(): boolean {
    return this.latest !== null && this.#failures === 0;
  }
  /** How long ER:LC has not answered, in milliseconds. */
  silentFor(now: number): number {
    return this.latest ? now - this.latest.receivedAt : Number.POSITIVE_INFINITY;
  }
  /** Ask again as soon as the allowance permits. */
  hurry(): void {
    const wanted = this.#options.now() + 300;
    if (this.#failures === 0) this.#nextAt = Math.min(this.#nextAt, Math.max(wanted, this.#allowedAt()));
  }

  tick(): void {
    const now = this.#options.now();
    if (this.#busy || now < this.#nextAt) return;
    this.#busy = true;
    this.#options.client.snapshot().then(
      (snapshot) => {
        this.#busy = false;
        this.#failures = 0;
        this.lastError = null;
        this.latest = snapshot;
        this.#schedule(now);
        this.#options.onSnapshot(snapshot, this.#newKills(snapshot));
      },
      (error: unknown) => {
        this.#busy = false;
        this.#failures += 1;
        const failure = error instanceof ErlcError ? error : new ErlcError('network', String(error));
        this.lastError = failure;
        this.#backOff(failure);
        // ER:LC shuts an empty server down and answers that it is offline. That is news, not a fault.
        if (failure.kind === 'empty' && this.latest) {
          const at = this.#options.now();
          this.latest = { ...this.latest, requestedAt: at, receivedAt: at, players: [], kills: [], joins: [], commands: [], calls: [], currentPlayers: 0, waiting: 0 };
          this.#options.onSnapshot(this.latest, []);
        }
        this.#options.onError?.(failure);
      },
    );
  }

  #allowedAt(): number {
    const now = this.#options.now();
    const rate = this.#options.client.rates.get('read');
    if (!rate || rate.resetAt <= now) return now;
    // Leave one read spare when there are plenty, for anything else using this key.
    if (rate.remaining <= (rate.limit > 10 ? 1 : 0)) return rate.resetAt;
    return now;
  }

  #schedule(startedAt: number): void {
    const now = this.#options.now();
    let interval = this.#options.wantedEvery();
    const rate = this.#options.client.rates.get('read');
    if (rate && rate.resetAt > now) {
      // Spread what is left of the allowance over the rest of its window.
      interval = Math.max(interval, Math.min(60_000, (rate.resetAt - now) / (rate.remaining + 1)));
    }
    this.intervalMs = interval;
    this.#nextAt = Math.max(startedAt + interval, this.#allowedAt());
  }

  #backOff(error: ErlcError): void {
    const now = this.#options.now();
    if (error.kind === 'rate') this.#nextAt = now + error.retryAfterMs;
    else if (error.kind === 'empty') {
      this.#failures = 0;
      this.#nextAt = Math.max(now + this.#options.wantedEvery(), this.#allowedAt());
    }
    // A rejected key will not fix itself, and repeating it gets the server blocked.
    else if (error.kind === 'auth') this.#nextAt = now + 5 * 60_000;
    else this.#nextAt = now + Math.min(60_000, 2_000 * 2 ** Math.min(5, this.#failures - 1));
  }

  #newKills(snapshot: Snapshot): KillLog[] {
    const fresh: KillLog[] = [];
    for (const kill of snapshot.kills) {
      const key = `${kill.timestamp}:${kill.killer.id}:${kill.victim.id}`;
      if (this.#seen.has(key)) continue;
      this.#seen.set(key, kill.timestamp);
      fresh.push(kill);
    }
    if (this.#seen.size > 2_000) {
      const oldest = [...this.#seen].sort((a, b) => a[1] - b[1]).slice(0, 1_000);
      for (const [key] of oldest) this.#seen.delete(key);
    }
    if (this.#baseline) {
      // The first answer after a start holds old kills that were counted before, or never will be.
      this.#baseline = false;
      return [];
    }
    return fresh.sort((a, b) => a.timestamp - b.timestamp);
  }
}

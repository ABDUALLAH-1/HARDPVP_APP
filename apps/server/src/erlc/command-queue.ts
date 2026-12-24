import { ErlcError } from './client.ts';

/** Lower runs first. Match commands never wait behind anything else. */
export const PRIORITY = { round: 0, match: 1, staff: 2, kick: 5, notice: 6 } as const;

export type CommandState = 'waiting' | 'sending' | 'sent' | 'failed' | 'dropped';

export interface CommandJob {
  readonly id: string;
  /** What this command is for, in words an admin understands. */
  readonly label: string;
  readonly priority: number;
  /** Jobs with the same owner can be cancelled together. */
  readonly owner: string | null;
  command: string;
  state: CommandState;
  detail: string;
  updatedAt: number;
  sentAt: number | null;
}

interface QueuedJob extends CommandJob {
  sequence: number;
  attempts: number;
  retryable: boolean;
  group: CommandGroup | null;
}

/** Commands of the same kind that name different players can go out as one. */
export interface CommandGroup {
  kind: string;
  names: readonly string[];
  build: (names: readonly string[]) => string;
}

export interface NewCommand {
  command: string;
  label: string;
  priority: number;
  owner?: string;
  /** Set false for commands that must not run twice, such as announcements. */
  retryable?: boolean;
  /** Set when this may be joined with waiting commands of the same kind. */
  group?: CommandGroup | null;
}

export interface CommandQueueOptions {
  send: (command: string) => Promise<string>;
  now: () => number;
  intervalMs?: number;
  onChange?: (job: CommandJob) => void;
}

const MAX_ATTEMPTS = 3;
const HISTORY = 60;

/**
 * ER:LC runs one command every five seconds for the whole server, so everything the backend
 * wants to do in the game waits in this one line.
 */
export class CommandQueue {
  readonly #options: Required<Omit<CommandQueueOptions, 'onChange'>> & Pick<CommandQueueOptions, 'onChange'>;
  readonly #waiting: QueuedJob[] = [];
  readonly #history: QueuedJob[] = [];
  readonly #sentTimes: number[] = [];
  #sequence = 0;
  /** More than one when they were joined into a single command. */
  #sending: QueuedJob[] = [];
  #nextAt = 0;
  /** Grows when ER:LC says we were too fast. */
  #margin = 0;

  constructor(options: CommandQueueOptions) {
    this.#options = { intervalMs: 5_100, ...options };
  }

  get spacing(): number {
    return this.#options.intervalMs + this.#margin;
  }
  get length(): number {
    return this.#waiting.length + this.#sending.length;
  }
  get recent(): readonly CommandJob[] {
    return [...this.#waiting, ...this.#sending, ...[...this.#history].reverse()];
  }

  sentInLast(ms: number): number {
    const from = this.#options.now() - ms;
    return this.#sentTimes.filter((at) => at >= from).length;
  }

  add(...commands: NewCommand[]): CommandJob[] {
    const now = this.#options.now();
    const jobs = commands.map((command): QueuedJob => ({
      id: `c${++this.#sequence}`,
      sequence: this.#sequence,
      command: command.command,
      label: command.label,
      priority: command.priority,
      owner: command.owner ?? null,
      retryable: command.retryable ?? true,
      state: 'waiting',
      detail: '',
      updatedAt: now,
      sentAt: null,
      attempts: 0,
      group: command.group ?? null,
    }));
    this.#waiting.push(...jobs);
    this.#sort();
    for (const job of jobs) this.#options.onChange?.(job);
    return jobs;
  }

  /** Drops everything an owner still has waiting. A command already on its way cannot be recalled. */
  cancel(owner: string): void {
    for (let i = this.#waiting.length - 1; i >= 0; i--) {
      const job = this.#waiting[i]!;
      if (job.owner !== owner) continue;
      this.#waiting.splice(i, 1);
      this.#finish(job, 'dropped', 'No longer needed');
    }
  }

  clear(reason: string): void {
    for (const job of this.#waiting.splice(0)) this.#finish(job, 'dropped', reason);
  }

  /** When a waiting job should have been sent. Past jobs return the time they were sent. */
  expectedAt(job: CommandJob): number {
    if (job.sentAt !== null) return job.sentAt;
    let slot = -1;
    const joined = new Map<string, number>();
    for (const other of this.#waiting) {
      const kind = other.group?.kind;
      const shared = kind === undefined ? undefined : joined.get(kind);
      if (shared === undefined) slot += 1;
      if (kind !== undefined && shared === undefined) joined.set(kind, slot);
      if (other.id === job.id) return this.#nextSlot() + (shared ?? slot) * this.spacing;
    }
    return this.#options.now();
  }

  /** When a new batch of this size would be fully sent. */
  estimate(priority: number, count: number): number {
    const ahead = this.#waiting.filter((job) => job.priority <= priority).length;
    return this.#nextSlot() + (ahead + count - 1) * this.spacing;
  }

  #nextSlot(): number {
    return Math.max(this.#options.now(), this.#nextAt);
  }

  tick(): void {
    const now = this.#options.now();
    if (this.#sending.length > 0 || now < this.#nextAt) return;
    const first = this.#waiting.shift();
    if (!first) return;
    const jobs = [first, ...this.#takeAlike(first.group)];
    const names = [...new Set(jobs.flatMap((job) => job.group?.names ?? []))];
    const command = first.group && jobs.length > 1 ? first.group.build(names) : first.command;
    this.#sending = jobs;
    for (const job of jobs) {
      job.state = 'sending';
      job.attempts += 1;
      job.updatedAt = now;
      this.#options.onChange?.(job);
    }
    this.#nextAt = now + this.spacing;
    this.#options.send(command).then(
      (message) => {
        this.#sending = [];
        this.#sentTimes.push(now);
        if (this.#sentTimes.length > 200) this.#sentTimes.shift();
        this.#margin = Math.max(0, this.#margin - 25);
        for (const job of jobs) {
          job.sentAt = now;
          this.#finish(job, 'sent', message);
        }
      },
      (error: unknown) => {
        this.#sending = [];
        this.#failed(jobs, error);
      },
    );
  }

  #takeAlike(group: CommandGroup | null): QueuedJob[] {
    if (!group) return [];
    const alike = this.#waiting.filter((job) => job.group?.kind === group.kind);
    for (const job of alike) this.#waiting.splice(this.#waiting.indexOf(job), 1);
    return alike;
  }

  #failed(jobs: QueuedJob[], error: unknown): void {
    const now = this.#options.now();
    const kind = error instanceof ErlcError ? error.kind : 'network';
    const message = error instanceof Error ? error.message : String(error);
    if (kind === 'rate') {
      // ER:LC asks for silence until the wait is over, and nothing was run.
      this.#nextAt = Math.max(this.#nextAt, now + (error as ErlcError).retryAfterMs);
      this.#margin = Math.min(2_000, this.#margin + 250);
      for (const job of jobs) {
        job.attempts -= 1;
        this.#requeue(job, message);
      }
      return;
    }
    const temporary = kind === 'upstream' || kind === 'network';
    for (const job of jobs) {
      // One bad name must not spoil the others, so after a failure everyone goes on their own.
      const joined = jobs.length > 1;
      job.group = null;
      if (joined || (temporary && job.retryable && job.attempts < MAX_ATTEMPTS)) this.#requeue(job, message);
      else this.#finish(job, 'failed', message);
    }
  }

  #requeue(job: QueuedJob, detail: string): void {
    job.state = 'waiting';
    job.detail = detail;
    job.updatedAt = this.#options.now();
    this.#waiting.push(job);
    this.#sort();
    this.#options.onChange?.(job);
  }

  #finish(job: QueuedJob, state: CommandState, detail: string): void {
    job.state = state;
    job.detail = detail;
    job.updatedAt = this.#options.now();
    this.#history.push(job);
    if (this.#history.length > HISTORY) this.#history.shift();
    this.#options.onChange?.(job);
  }

  #sort(): void {
    this.#waiting.sort((a, b) => a.priority - b.priority || a.sequence - b.sequence);
  }
}

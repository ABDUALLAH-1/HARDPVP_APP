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
  notBefore: number;
  retryable: boolean;
}

export interface NewCommand {
  command: string;
  label: string;
  priority: number;
  owner?: string;
  /** Set false for commands that must not run twice, such as announcements. */
  retryable?: boolean;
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
  #sending: QueuedJob | null = null;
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
    return this.#waiting.length + (this.#sending ? 1 : 0);
  }
  get recent(): readonly CommandJob[] {
    return [...this.#waiting, ...(this.#sending ? [this.#sending] : []), ...[...this.#history].reverse()];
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
      notBefore: 0,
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
    const index = this.#waiting.findIndex((other) => other.id === job.id);
    if (index < 0) return this.#options.now();
    return this.#nextSlot() + index * this.spacing;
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
    if (this.#sending || now < this.#nextAt) return;
    const index = this.#waiting.findIndex((job) => job.notBefore <= now);
    if (index < 0) return;
    const job = this.#waiting.splice(index, 1)[0]!;
    this.#sending = job;
    job.state = 'sending';
    job.attempts += 1;
    job.updatedAt = now;
    this.#nextAt = now + this.spacing;
    this.#options.onChange?.(job);
    this.#options.send(job.command).then(
      (message) => {
        this.#sending = null;
        job.sentAt = now;
        this.#sentTimes.push(now);
        if (this.#sentTimes.length > 200) this.#sentTimes.shift();
        this.#margin = Math.max(0, this.#margin - 25);
        this.#finish(job, 'sent', message);
      },
      (error: unknown) => {
        this.#sending = null;
        this.#failed(job, error);
      },
    );
  }

  #failed(job: QueuedJob, error: unknown): void {
    const now = this.#options.now();
    const kind = error instanceof ErlcError ? error.kind : 'network';
    const message = error instanceof Error ? error.message : String(error);
    if (kind === 'rate') {
      // ER:LC asks for silence until the wait is over, and nothing was run.
      this.#nextAt = Math.max(this.#nextAt, now + (error as ErlcError).retryAfterMs);
      this.#margin = Math.min(2_000, this.#margin + 250);
      job.attempts -= 1;
      this.#requeue(job, message);
      return;
    }
    const temporary = kind === 'upstream' || kind === 'network';
    if (temporary && job.retryable && job.attempts < MAX_ATTEMPTS) {
      this.#requeue(job, message);
      return;
    }
    this.#finish(job, 'failed', message);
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

/** A clock tests move by hand, so an hour of play takes milliseconds. */
export class Clock {
  time = Date.UTC(2027, 0, 1, 12);
  readonly now = (): number => this.time;
  /** Moves time forward in small steps, letting pending promises settle after each one. */
  async run(ms: number, tick: () => void, step = 100): Promise<void> {
    const end = this.time + ms;
    while (this.time < end) {
      this.time += step;
      tick();
      for (let i = 0; i < 12; i++) await Promise.resolve();
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  async until(done: () => boolean, tick: () => void, limitMs = 120_000): Promise<number> {
    const start = this.time;
    while (!done()) {
      if (this.time - start > limitMs) throw new Error(`Still waiting after ${limitMs / 1000}s of game time`);
      await this.run(100, tick);
    }
    return this.time - start;
  }
}

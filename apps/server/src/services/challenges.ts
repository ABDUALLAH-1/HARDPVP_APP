import { rules, type ChallengeView, type PlayerCard } from '@hardpvp/shared';
import { UserError } from './errors.ts';

export interface ChallengesDeps {
  now: () => number;
  card: (playerId: string) => PlayerCard | null;
  /** Whoever sent a Challenge to somebody who blocked them is not told. */
  blocks: (playerId: string, other: string) => boolean;
  /** Throws unless both could play right now. */
  check: (playerIds: string[], askerId: string) => void;
  start: (from: string, to: string, practice: boolean) => void;
  onChange: (playerId: string) => void;
}

/** One Player asks another for a friendly 1v1, or for Practice. Everybody can ask one person at a time. */
export class Challenges {
  readonly #d: ChallengesDeps;
  readonly #open = new Map<string, { to: string; until: number; practice: boolean }>();

  constructor(deps: ChallengesDeps) {
    this.#d = deps;
  }

  view(playerId: string): { received: ChallengeView[]; sent: ChallengeView | null } {
    const show = (id: string, { until: expiresAt, practice }: { until: number; practice: boolean }): ChallengeView[] => {
      const player = this.#d.card(id);
      return player ? [{ player, expiresAt, practice }] : [];
    };
    const sent = this.#open.get(playerId);
    return {
      received: [...this.#open].filter(([from, c]) => c.to === playerId && !this.#d.blocks(playerId, from)).flatMap(([from, c]) => show(from, c)),
      sent: (sent && show(sent.to, sent)[0]) ?? null,
    };
  }

  send(from: string, to: string, practice = false): void {
    if (from === to) throw new UserError('challenge_self', 'You cannot challenge yourself.');
    this.#d.check([from, to], from);
    this.#drop(from);
    this.#open.set(from, { to, until: this.#d.now() + rules.challengeSeconds * 1000, practice });
    this.#changed(from, to);
  }
  accept(playerId: string, from: string): void {
    const challenge = this.#open.get(from);
    if (challenge?.to !== playerId) throw new UserError('challenge_gone', 'That challenge is no longer open.');
    this.#d.check([playerId, from], playerId);
    for (const id of [playerId, from]) this.forget(id);
    this.#d.start(from, playerId, challenge.practice);
  }
  decline(playerId: string, from: string): void {
    if (this.#open.get(from)?.to === playerId) this.#drop(from);
  }
  cancel(playerId: string): void {
    this.#drop(playerId);
  }
  /** Takes back everything to and from this player. */
  forget(playerId: string): void {
    for (const [from, { to }] of [...this.#open]) if (from === playerId || to === playerId) this.#drop(from);
  }
  tick(): void {
    for (const [from, { until }] of [...this.#open]) if (this.#d.now() >= until) this.#drop(from);
  }

  #drop(from: string): void {
    const challenge = this.#open.get(from);
    if (!challenge) return;
    this.#open.delete(from);
    this.#changed(from, challenge.to);
  }
  #changed(...ids: string[]): void {
    for (const id of ids) this.#d.onChange(id);
  }
}

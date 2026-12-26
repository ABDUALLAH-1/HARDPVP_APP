/** A knockout bracket: whoever loses is out. */
export interface BracketMatch {
  /** Team ids. null while the Team is not known yet, or in the first round when nobody is there to play. */
  teams: [string | null, string | null];
  winner: string | null;
  score: [number, number] | null;
}
export type Bracket = BracketMatch[][];

/** Places so that the best two only meet in the final: 1 against the last, 2 in the other half. */
function seats(size: number): number[] {
  let order = [0];
  while (order.length < size) {
    const next = order.length * 2;
    order = order.flatMap((seed) => [seed, next - 1 - seed]);
  }
  return order;
}

/** `teams` with the strongest first. With an odd number, the strongest go through without playing. */
export function makeBracket(teams: readonly string[]): Bracket {
  const size = 2 ** Math.ceil(Math.log2(Math.max(2, teams.length)));
  const order = seats(size).map((seed) => teams[seed] ?? null);
  const rounds: Bracket = [];
  for (let count = size / 2; count >= 1; count /= 2) {
    rounds.push(Array.from({ length: count }, () => ({ teams: [null, null], winner: null, score: null })));
  }
  rounds[0]!.forEach((match, i) => (match.teams = [order[i * 2]!, order[i * 2 + 1]!]));
  let bracket = rounds;
  rounds[0]!.forEach((match, i) => {
    const [a, b] = match.teams;
    if ((a === null) !== (b === null)) bracket = settleBracket(bracket, 0, i, (a ?? b)!, null);
  });
  return bracket;
}

/** Writes down who won and moves them to the next round. */
export function settleBracket(
  bracket: Bracket,
  round: number,
  index: number,
  winner: string,
  score: [number, number] | null,
): Bracket {
  const next = bracket.map((matches) => matches.map((m) => ({ ...m, teams: [...m.teams] as BracketMatch['teams'] })));
  const match = next[round]?.[index];
  if (!match || !match.teams.includes(winner)) throw new Error('That team does not play there');
  match.winner = winner;
  match.score = score;
  const following = next[round + 1]?.[Math.floor(index / 2)];
  if (following) following.teams[index % 2] = winner;
  return next;
}

/** The Match a Team has to play now. */
export function nextInBracket(bracket: Bracket, team: string): { round: number; index: number } | null {
  for (const [round, matches] of bracket.entries()) {
    const index = matches.findIndex((m) => m.teams.includes(team) && m.winner === null);
    if (index >= 0) return matches[index]!.teams.includes(null) ? null : { round, index };
  }
  return null;
}

export const champion = (bracket: Bracket): string | null => bracket.at(-1)?.[0]?.winner ?? null;

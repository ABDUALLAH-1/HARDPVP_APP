import { ladderOf, NEW_SKILL, skillAfter, type Ladder, type Skill, type TeamIndex } from '@hardpvp/shared';
import type { MatchDoc } from '../db/store.ts';

type Fought = Pick<MatchDoc, 'winner' | 'reason' | 'score'> & {
  players: readonly { id: string; team: TeamIndex; forfeited: boolean }[];
};

/** The Skill of everybody in a Ranked Match afterwards. */
export function skillsAfter(match: Fought, before: (id: string) => Skill | undefined): Map<string, Skill> {
  const own = new Map(match.players.map((p) => [p.id, before(p.id) ?? { ...NEW_SKILL }]));
  // Rounds given away by leaving say nothing about how close it was.
  const margin =
    match.reason === 'score' ? { rounds: Math.abs(match.score[0] - match.score[1]), toWin: Math.max(...match.score) } : undefined;
  const side = (team: TeamIndex, without?: string) =>
    match.players.filter((p) => p.team === team && p.id !== without).map((p) => own.get(p.id)!);
  return new Map(
    match.players.map((p) => [
      p.id,
      skillAfter({
        own: own.get(p.id)!,
        mates: side(p.team, p.id),
        opponents: side(p.team === 0 ? 1 : 0),
        won: p.team === match.winner && !p.forfeited,
        margin,
      }),
    ]),
  );
}

/** Works out everybody's Skill from the Matches saved so far, oldest first. */
export async function replaySkills(matches: AsyncIterable<MatchDoc>): Promise<Map<string, Partial<Record<Ladder, Skill>>>> {
  const skills = new Map<string, Partial<Record<Ladder, Skill>>>();
  for await (const match of matches) {
    const ladder = ladderOf(match.mode);
    for (const [id, skill] of skillsAfter(match, (player) => skills.get(player)?.[ladder])) {
      skills.set(id, { ...skills.get(id), [ladder]: skill });
    }
  }
  return skills;
}

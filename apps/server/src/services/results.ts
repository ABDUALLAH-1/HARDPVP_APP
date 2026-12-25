import {
  START_BARS,
  barsAfter,
  ladderOf,
  type MatchResultView,
  type TeamIndex,
} from '@hardpvp/shared';
import type { Fighter, FinishReason, Match } from '../engine/match.ts';
import type { MatchDoc, PlayerDoc, Store } from '../db/store.ts';
import type { People } from './people.ts';

const HOUR = 3_600_000;
/** Queue bans for leaving, in minutes. Starts over after a day without leaving. */
const PENALTY_MINUTES = [5, 15, 60];
const DECLINE_SECONDS = 30;

export function nextPenalty(current: PlayerDoc['penalty'], now: number): PlayerDoc['penalty'] {
  const level = now - current.lastAt > 24 * HOUR ? 1 : Math.min(PENALTY_MINUTES.length, current.level + 1);
  return { level, lastAt: now, until: now + PENALTY_MINUTES[level - 1]! * 60_000 };
}

export class Results {
  readonly #people: People;
  readonly #store: Store;
  readonly #now: () => number;

  constructor(people: People, store: Store, now: () => number) {
    this.#people = people;
    this.#store = store;
    this.#now = now;
  }

  /** What changes for each player. Computed at once so the result screen never waits for the database. */
  settle(match: Match, winner: TeamIndex | null, reason: FinishReason): MatchResultView {
    const ladder = ladderOf(match.mode);
    const counted = match.ranked && winner !== null;
    const moves: MatchResultView['moves'] = {};
    if (counted) {
      const docs = new Map(match.fighters.map((f) => [f.playerId, this.#people.cached(f.playerId)]));
      const average = (team: TeamIndex) => {
        const list = match.team(team).map((f) => docs.get(f.playerId)?.ladders[ladder].bars ?? START_BARS);
        return list.reduce((sum, bars) => sum + bars, 0) / list.length;
      };
      const teams = [average(0), average(1)] as const;
      for (const fighter of match.fighters) {
        const doc = docs.get(fighter.playerId);
        if (!doc) continue;
        const before = doc.ladders[ladder];
        const won = fighter.team === winner && !fighter.forfeited;
        const bars = barsAfter({
          bars: before.bars,
          played: before.played,
          streak: before.streak,
          teamBars: teams[fighter.team],
          opponentBars: teams[fighter.team === 0 ? 1 : 0],
          won,
        });
        const after = { ...doc, ladders: { ...doc.ladders, [ladder]: { ...before, bars, played: before.played + 1 } } };
        moves[fighter.playerId] = {
          bars: bars - before.bars,
          from: this.#people.rank(doc, ladder),
          to: this.#people.rank(after, ladder),
        };
      }
    }
    return { winner, reason, mvpId: mostValuable(match, winner)?.playerId ?? null, moves };
  }

  async save(match: Match, result: MatchResultView): Promise<void> {
    if (!match.arena) return;
    const ladder = ladderOf(match.mode);
    const { winner } = result;
    const doc: MatchDoc = {
      _id: match.id,
      mode: match.mode,
      ranked: match.ranked,
      arenaId: match.arena.id,
      arenaName: match.arena.name,
      startedAt: match.startedAt,
      endedAt: match.finishedAt ?? this.#now(),
      winner,
      reason: result.reason,
      score: [...match.score],
      players: match.fighters.map((f) => ({
        id: f.playerId,
        name: f.card.name,
        avatarUrl: f.card.avatarUrl,
        team: f.team,
        kills: f.kills,
        deaths: f.deaths,
        forfeited: f.forfeited,
        bars: result.moves[f.playerId]?.bars ?? null,
      })),
      rounds: match.rounds,
    };
    // Written first: if the process stops here, a match without its stats is better than the reverse.
    await this.#store.matches.insertOne(doc);
    if (winner === null) return;
    await Promise.all(
      match.fighters.map((fighter) => {
        const won = fighter.team === winner && !fighter.forfeited;
        const own = match.score[fighter.team];
        const theirs = match.score[fighter.team === 0 ? 1 : 0];
        const move = result.moves[fighter.playerId];
        const streak = won ? { $add: ['$stats.streak', 1] } : 0;
        const add = (path: string, amount: number) => ({ [path]: { $add: [`$${path}`, amount] } });
        return this.#people.update(fighter.playerId, [
          {
            $set: {
              ...add('stats.kills', fighter.kills),
              ...add('stats.deaths', fighter.deaths),
              ...add('stats.wins', won ? 1 : 0),
              ...add('stats.losses', won ? 0 : 1),
              ...add('stats.roundsWon', own),
              ...add('stats.roundsLost', theirs),
              'stats.streak': streak,
              ...(move
                ? {
                    ...add(`ladders.${ladder}.bars`, move.bars),
                    [`ladders.${ladder}.streak`]: won ? { $add: [`$ladders.${ladder}.streak`, 1] } : 0,
                    ...add(`ladders.${ladder}.played`, 1),
                    ...add(`ladders.${ladder}.wins`, won ? 1 : 0),
                    ...add(`ladders.${ladder}.losses`, won ? 0 : 1),
                  }
                : {}),
            },
          },
          {
            $set: {
              'stats.bestStreak': { $max: ['$stats.bestStreak', '$stats.streak'] },
              ...(move ? { [`ladders.${ladder}.peak`]: { $max: [`$ladders.${ladder}.peak`, `$ladders.${ladder}.bars`] } } : {}),
            },
          },
        ] as never);
      }),
    );
    if (Object.keys(result.moves).length > 0) await this.#people.refreshBest();
  }

  async punishLeaver(playerId: string): Promise<void> {
    const doc = await this.#people.must(playerId);
    await this.#people.update(playerId, { $set: { penalty: nextPenalty(doc.penalty, this.#now()) } });
  }

  /** Not accepting is a shorter wait and does not count towards the longer ones. */
  async delayDecliner(playerId: string): Promise<void> {
    const until = this.#now() + DECLINE_SECONDS * 1000;
    await this.#people.update(playerId, { $max: { 'penalty.until': until } });
  }

  async streetKill(killerRobloxId: string, victimRobloxId: string): Promise<void> {
    const { players } = this.#store;
    await Promise.all([
      players.updateOne({ 'roblox.id': killerRobloxId }, { $inc: { 'stats.streetKills': 1 } }),
      players.updateOne({ 'roblox.id': victimRobloxId }, { $inc: { 'stats.streetDeaths': 1 } }),
    ]);
  }
}

function mostValuable(match: Match, winner: TeamIndex | null): Fighter | null {
  if (winner === null || match.rounds.length === 0) return null;
  const best = match
    .team(winner)
    .filter((f) => !f.forfeited)
    .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)[0];
  return best && best.kills > 0 ? best : null;
}

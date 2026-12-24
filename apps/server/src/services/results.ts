import {
  ladderOf,
  ratingChange,
  type MatchResultView,
  type Rank,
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
    const ratings: MatchResultView['ratings'] = {};
    if (counted) {
      const docs = new Map(match.fighters.map((f) => [f.playerId, this.#people.cached(f.playerId)]));
      const average = (team: TeamIndex) => {
        const list = match.team(team).map((f) => docs.get(f.playerId)?.ladders[ladder].rating ?? 1000);
        return list.reduce((sum, r) => sum + r, 0) / list.length;
      };
      const teams = [average(0), average(1)] as const;
      for (const fighter of match.fighters) {
        const doc = docs.get(fighter.playerId);
        if (!doc) continue;
        const before = doc.ladders[ladder];
        const won = fighter.team === winner && !fighter.forfeited;
        const change = ratingChange({
          rating: before.rating,
          played: before.played,
          teamRating: teams[fighter.team],
          opponentRating: teams[fighter.team === 0 ? 1 : 0],
          won,
        });
        const after = { ...before, rating: before.rating + change, played: before.played + 1 };
        const rankAfter: Rank = this.#people.rank({ ...doc, ladders: { ...doc.ladders, [ladder]: after } }, ladder);
        ratings[fighter.playerId] = {
          before: before.rating,
          after: after.rating,
          rankBefore: this.#people.rank(doc, ladder),
          rankAfter,
        };
      }
    }
    return { winner, reason, mvpId: mostValuable(match, winner)?.playerId ?? null, ratings };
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
        ratingBefore: result.ratings[f.playerId]?.before ?? null,
        ratingAfter: result.ratings[f.playerId]?.after ?? null,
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
        const rating = result.ratings[fighter.playerId];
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
              ...(rating
                ? {
                    [`ladders.${ladder}.rating`]: { $literal: rating.after },
                    [`ladders.${ladder}.peak`]: { $max: [`$ladders.${ladder}.peak`, rating.after] },
                    ...add(`ladders.${ladder}.played`, 1),
                    ...add(`ladders.${ladder}.wins`, won ? 1 : 0),
                    ...add(`ladders.${ladder}.losses`, won ? 0 : 1),
                  }
                : {}),
            },
          },
          { $set: { 'stats.bestStreak': { $max: ['$stats.bestStreak', '$stats.streak'] } } },
        ] as never);
      }),
    );
    if (Object.keys(result.ratings).length > 0) await this.#people.refreshBest();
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

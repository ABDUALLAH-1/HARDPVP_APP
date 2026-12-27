import {
  barsAfter,
  ladderOf,
  missionsOf,
  rules,
  newWeek,
  weekOf,
  type MatchResultView,
  type TeamIndex,
} from '@hardpvp/shared';
import type { Fighter, FinishReason, Match } from '../engine/match.ts';
import type { MatchDoc, PlayerDoc, Store } from '../db/store.ts';
import type { People } from './people.ts';

const HOUR = 3_600_000;
/** Queue bans for leaving, in minutes. Starts over after a day without leaving. */

export function nextPenalty(current: PlayerDoc['penalty'], now: number): PlayerDoc['penalty'] {
  const minutes = [rules.leaveMinutes1, rules.leaveMinutes2, rules.leaveMinutes3];
  const level = now - current.lastAt > rules.leaveForgetHours * HOUR ? 1 : Math.min(minutes.length, current.level + 1);
  return { level, lastAt: now, until: now + minutes[level - 1]! * 60_000 };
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
        const list = match.team(team).map((f) => docs.get(f.playerId)?.ladders[ladder].bars ?? rules.startBars);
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

  /** Returns what was stored, or null for a Match that never reached an Arena. */
  async save(match: Match, result: MatchResultView): Promise<MatchDoc | null> {
    if (!match.arena) return null;
    const ladder = ladderOf(match.mode);
    const { winner } = result;
    const barsBefore = new Map(match.fighters.map((f) => [f.playerId, this.#people.cached(f.playerId)?.ladders[ladder].bars]));
    const doc: MatchDoc = {
      _id: match.id,
      mode: match.mode,
      ranked: match.ranked,
      friendly: match.friendly,
      arenaId: match.arena.id,
      arenaName: match.arena.name,
      startedAt: match.startedAt,
      endedAt: match.finishedAt ?? this.#now(),
      winner,
      reason: result.reason,
      score: [...match.score],
      players: match.fighters.map((f) => {
        const move = result.moves[f.playerId];
        const before = barsBefore.get(f.playerId);
        return {
          id: f.playerId,
          name: f.card.name,
          avatarUrl: f.card.avatarUrl,
          team: f.team,
          kills: f.kills,
          deaths: f.deaths,
          forfeited: f.forfeited,
          bars: move?.bars ?? null,
          ...(move && before !== undefined ? { after: before + move.bars } : {}),
        };
      }),
      rounds: match.rounds,
    };
    // Written first: if the process stops here, a match without its stats is better than the reverse.
    await this.#store.matches.insertOne(doc);
    if (winner === null || match.friendly) return doc;
    await Promise.all(
      match.fighters.map(async (fighter) => {
        const won = fighter.team === winner && !fighter.forfeited;
        const own = match.score[fighter.team];
        const theirs = match.score[fighter.team === 0 ? 1 : 0];
        const move = result.moves[fighter.playerId];
        const week = this.#week(await this.#people.must(fighter.playerId), match, fighter, won);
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
              ...week,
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
    return doc;
  }

  /** Counts the Match towards this week's missions. */
  #week(doc: PlayerDoc, match: Match, fighter: Fighter, won: boolean): Partial<PlayerDoc> {
    const week = weekOf(this.#now());
    const current = doc.weekly?.week === week ? doc.weekly : { week, counts: newWeek(), finished: false };
    const counts = { ...current.counts };
    if (!fighter.forfeited) {
      counts.matches += 1;
      counts.kills += fighter.kills;
      counts.rounds += match.score[fighter.team];
      if (won) {
        counts.wins += 1;
        if (match.mode !== '1v1') counts.teamWins += 1;
        if (match.ranked) counts.rankedWins += 1;
      }
    }
    // Done stays done, or changing the Missions would let a week count twice.
    const finished = current.finished || missionsOf(week).every((m) => counts[m.counts] >= m.goal);
    return {
      weekly: { week, counts, finished },
      weeksDone: (doc.weeksDone ?? 0) + (finished && !current.finished ? 1 : 0),
    };
  }

  async punishLeaver(playerId: string): Promise<void> {
    const doc = await this.#people.must(playerId);
    await this.#people.update(playerId, { $set: { penalty: nextPenalty(doc.penalty, this.#now()) } });
  }

  /** Not accepting is a shorter wait and does not count towards the longer ones. */
  async delayDecliner(playerId: string): Promise<void> {
    const until = this.#now() + rules.declineSeconds * 1000;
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

import {
  barsAfter,
  earnStars,
  levelsReached,
  ladderOf,
  missionsOf,
  rules,
  newWeek,
  weekOf,
  type MatchResultView,
  type StarEarning,
  type Skill,
  type Stars,
  type TeamIndex,
} from '@hardpvp/shared';
import type { Fighter, FinishReason, Match } from '../engine/match.ts';
import type { MatchDoc, PlayerDoc, Store } from '../db/store.ts';
import type { People } from './people.ts';
import { skillsAfter } from './skills.ts';
import { starsOf, type StarBook } from './stars.ts';

const HOUR = 3_600_000;
/** Queue bans for leaving, in minutes. Starts over after a day without leaving. */

export function nextPenalty(current: PlayerDoc['penalty'], now: number): PlayerDoc['penalty'] {
  const minutes = [rules.leaveMinutes1, rules.leaveMinutes2, rules.leaveMinutes3];
  const level = now - current.lastAt > rules.leaveForgetHours * HOUR ? 1 : Math.min(minutes.length, current.level + 1);
  return { level, lastAt: now, until: now + minutes[level - 1]! * 60_000 };
}

/** What a Match does to somebody's week and their Hard Stars. */
interface Progress {
  week: Pick<PlayerDoc, 'weekly' | 'weeksDone'>;
  stars: Stars | null;
  earned: StarEarning[];
}

export class Results {
  readonly #people: People;
  readonly #store: Store;
  readonly #book: StarBook;
  readonly #now: () => number;
  /** Worked out for the result screen and saved exactly like that. */
  readonly #progress = new WeakMap<MatchResultView, Map<string, Progress>>();
  /** Not in the result, because Players never see it. */
  readonly #skills = new WeakMap<MatchResultView['moves'], Map<string, Skill>>();

  constructor(people: People, store: Store, book: StarBook, now: () => number) {
    this.#people = people;
    this.#store = store;
    this.#book = book;
    this.#now = now;
  }

  /** What changes for each player. Computed at once so the result screen never waits for the database. */
  settle(match: Match, winner: TeamIndex | null, reason: FinishReason): MatchResultView {
    const ladder = ladderOf(match.mode);
    const counted = match.ranked && winner !== null;
    const moves: MatchResultView['moves'] = {};
    if (counted) {
      const docs = new Map(match.fighters.map((f) => [f.playerId, this.#people.cached(f.playerId)]));
      const skills = skillsAfter(
        { winner, reason, score: match.score, players: match.fighters.map((f) => ({ id: f.playerId, team: f.team, forfeited: f.forfeited })) },
        (id) => docs.get(id)?.ladders[ladder].skill,
      );
      this.#skills.set(moves, skills);
      for (const fighter of match.fighters) {
        const doc = docs.get(fighter.playerId);
        if (!doc) continue;
        const before = doc.ladders[ladder];
        const won = fighter.team === winner && !fighter.forfeited;
        const { bars, why } = barsAfter({ bars: before.bars, played: before.played, won, rating: skills.get(fighter.playerId)!.rating });
        const after = { ...doc, ladders: { ...doc.ladders, [ladder]: { ...before, bars, played: before.played + 1 } } };
        moves[fighter.playerId] = {
          bars: bars - before.bars,
          why,
          from: this.#people.rank(doc, ladder),
          to: this.#people.rank(after, ladder),
        };
      }
    }
    const result: MatchResultView = { winner, reason, mvpId: mostValuable(match, winner)?.playerId ?? null, moves, stars: {} };
    if (winner !== null && !match.friendly && match.arena) {
      const progress = new Map<string, Progress>();
      for (const fighter of match.fighters) {
        const doc = this.#people.cached(fighter.playerId);
        if (!doc) continue;
        const own = this.#progressOf(doc, match, fighter, winner, moves[fighter.playerId]?.bars ?? null);
        progress.set(fighter.playerId, own);
        if (own.earned.length > 0) result.stars[fighter.playerId] = own.earned;
      }
      this.#progress.set(result, progress);
    }
    return result;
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
          ...(move?.why ? { why: move.why } : {}),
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
        const { week, stars, earned } =
          this.#progress.get(result)?.get(fighter.playerId) ??
          this.#progressOf(await this.#people.must(fighter.playerId), match, fighter, winner, move?.bars ?? null);
        const sum = earned.reduce((all, { amount }) => all + amount, 0);
        const streak = won ? { $add: ['$stats.streak', 1] } : 0;
        const add = (path: string, amount: number) => ({ [path]: { $add: [`$${path}`, amount] } });
        const saved = await this.#people.update(fighter.playerId, [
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
              ...(stars
                ? {
                    // Staff or the shop can change the balance at the same moment, so it is added to.
                    'stars.balance': { $add: [{ $ifNull: ['$stars.balance', 0] }, sum] },
                    'stars.total': { $add: [{ $ifNull: ['$stars.total', 0] }, sum] },
                    'stars.day': stars.day,
                    'stars.days': stars.days,
                    'stars.today': stars.today,
                    'stars.level': stars.level,
                    'stars.first': stars.first,
                  }
                : {}),
              ...(move
                ? {
                    ...add(`ladders.${ladder}.bars`, move.bars),
                    [`ladders.${ladder}.skill`]: this.#skills.get(result.moves)!.get(fighter.playerId)!,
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
              ...(move ? {
                    // Bars from before the last Placement Match were never a Rank.
                    [`ladders.${ladder}.peak`]:
                      move.why === 'placed'
                        ? `$ladders.${ladder}.bars`
                        : { $max: [`$ladders.${ladder}.peak`, `$ladders.${ladder}.bars`] },
                  } : {}),
            },
          },
        ] as never);
        await this.#book.earned(saved, earned);
      }),
    );
    if (Object.keys(result.moves).length > 0) await this.#people.refreshBest();
    return doc;
  }

  /** Counts the Match towards this week's Missions and works out the Hard Stars. Whoever left gets none. */
  #progressOf(doc: PlayerDoc, match: Match, fighter: Fighter, winner: TeamIndex, bars: number | null): Progress {
    const won = fighter.team === winner && !fighter.forfeited;
    const week = weekOf(this.#now());
    const current = doc.weekly?.week === week ? doc.weekly : { week, counts: newWeek(), finished: false, paid: [] };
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
    const missions = missionsOf(week);
    const finished = current.finished || missions.every((m) => counts[m.counts] >= m.goal);
    const paid = current.paid ?? [];
    const due = fighter.forfeited ? [] : missions.flatMap((m, i) => (counts[m.counts] >= m.goal && !paid.includes(i) ? [i] : []));
    const weekly = { week, counts, finished, paid: [...paid, ...due] };
    const weeksDone = (doc.weeksDone ?? 0) + (finished && !current.finished ? 1 : 0);
    if (fighter.forfeited) return { week: { weekly, weeksDone }, stars: null, earned: [] };
    const ladder = ladderOf(match.mode);
    const before = doc.ladders[ladder];
    const after = bars === null ? before : { peak: Math.max(before.peak, before.bars + bars), played: before.played + 1 };
    const { stars, earned } = earnStars(starsOf(doc), {
      now: this.#now(),
      ranked: match.ranked,
      won,
      missions: due.length,
      week: finished && !current.finished,
      levelsBefore: levelsReached(doc.ladders),
      levelsAfter: levelsReached({ ...doc.ladders, [ladder]: after }),
    });
    return { week: { weekly, weeksDone }, stars, earned };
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

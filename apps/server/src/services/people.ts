import {
  mayWear,
  BOARDS,
  LADDERS,
  LEGAL_VERSION,
  ladderOf,
  badgesOf,
  hardinetBars,
  missionsOf,
  OWN_BANNER,
  rules,
  rankOf,
  weekEnds,
  weekOf,
  type Access,
  type Board,
  type Ladder,
  type LadderStats,
  type LeaderboardPage,
  type LeaderboardRow,
  type MatchDetail,
  type MatchSummary,
  type Me,
  type MissionsPage,
  type PlayerCard,
  type PlayerProfile,
  type PlayerTrends,
  type PresenceState,
  type ProfileBanner,
  type Rank,
  type StaffRole,
  type Wardrobe,
} from '@hardpvp/shared';
import type { Document, Filter, UpdateFilter } from 'mongodb';
import type { MatchDoc, PlayerDoc, Store } from '../db/store.ts';
import type { StaffAccess } from './access.ts';
import { UserError } from './errors.ts';

const PAGE = 50;
const BOARD_CACHE_MS = 15_000;

/** Fields each board sorts by, and who qualifies for it. */
const boardQuery = (): Record<Board, { value: Document; filter: Filter<PlayerDoc> }> => ({
  solo: { value: { $toDouble: '$ladders.solo.bars' }, filter: { 'ladders.solo.played': { $gte: rules.placementMatches } } },
  team: { value: { $toDouble: '$ladders.team.bars' }, filter: { 'ladders.team.played': { $gte: rules.placementMatches } } },
  wins: { value: { $toDouble: '$stats.wins' }, filter: { 'stats.wins': { $gt: 0 } } },
  kills: { value: { $toDouble: '$stats.kills' }, filter: { 'stats.kills': { $gt: 0 } } },
  // The lowest number of kills keeps a lucky first match from topping the list.
  kd: { value: { $divide: ['$stats.kills', { $max: ['$stats.deaths', 1] }] }, filter: { 'stats.kills': { $gte: rules.boardKills } } },
  streak: { value: { $toDouble: '$stats.bestStreak' }, filter: { 'stats.bestStreak': { $gt: 1 } } },
  street: { value: { $toDouble: '$stats.streetKills' }, filter: { 'stats.streetKills': { $gt: 0 } } },
});

const MAX_BLOCKED = 200;

/** What describing a Player needs to know from elsewhere. */
export interface PeopleWorld {
  inServer: (robloxId: string) => boolean;
  /** Since when they are in the Game Server, or null. */
  inServerSince: (robloxId: string) => number | null;
  clanOf: (playerId: string) => { id: string; tag: string } | null;
  rulesDue: (doc: PlayerDoc) => boolean;
  wardrobeOf: (doc: PlayerDoc) => Wardrobe;
  bannerUrl: (file: string) => string;
}

/** Loads, caches, writes and describes players. */
export class People {
  readonly #store: Store;
  readonly #now: () => number;
  readonly #access: StaffAccess;
  /** Players who are connected or in a Match. Everyone else is read when needed. */
  readonly #cache = new Map<string, PlayerDoc>();
  readonly #boards = new Map<Board, { at: number; rows: LeaderboardRow[]; total: number }>();
  #best: Record<Ladder, { id: string; bars: number }[]> = { solo: [], team: [] };
  /** Goes up whenever a player or a rank may have changed, so readers know when to look again. */
  revision = 0;
  readonly #world: PeopleWorld;
  readonly #listeners: ((doc: PlayerDoc) => void)[] = [];

  constructor(store: Store, now: () => number, access: StaffAccess, world: PeopleWorld) {
    this.#store = store;
    this.#now = now;
    this.#access = access;
    this.#world = world;
  }

  inServer(robloxId: string): boolean {
    return this.#world.inServer(robloxId);
  }
  bannerUrl(file: string): string {
    return this.#world.bannerUrl(file);
  }

  async open(): Promise<void> {
    await this.refreshBest();
  }

  // ------------------------------------------------------------ loading

  cached(id: string): PlayerDoc | undefined {
    return this.#cache.get(id);
  }
  cachedByRoblox(robloxId: string): PlayerDoc | undefined {
    for (const doc of this.#cache.values()) if (doc.roblox?.id === robloxId) return doc;
    return undefined;
  }
  async byRoblox(robloxId: string): Promise<PlayerDoc | null> {
    return this.cachedByRoblox(robloxId) ?? (await this.#store.players.findOne({ 'roblox.id': robloxId }));
  }
  async hold(id: string): Promise<PlayerDoc | null> {
    const existing = this.#cache.get(id);
    if (existing) return existing;
    const doc = await this.#store.players.findOne({ _id: id });
    if (doc) this.#cache.set(id, doc);
    return doc;
  }
  /** After something changed many Players at once in the database. */
  async reread(): Promise<void> {
    for await (const doc of this.#store.players.find({ _id: { $in: [...this.#cache.keys()] } })) {
      if (this.#cache.has(doc._id)) this.#cache.set(doc._id, doc);
    }
  }
  release(id: string): void {
    this.#cache.delete(id);
  }
  async get(id: string): Promise<PlayerDoc | null> {
    return this.#cache.get(id) ?? (await this.#store.players.findOne({ _id: id }));
  }
  async must(id: string): Promise<PlayerDoc> {
    const doc = await this.get(id);
    if (!doc) throw new UserError('no_player', 'That player does not exist.', 404);
    return doc;
  }
  async byDiscord(discordId: string): Promise<PlayerDoc | null> {
    for (const doc of this.#cache.values()) if (doc.discord.id === discordId) return doc;
    return this.#store.players.findOne({ 'discord.id': discordId });
  }
  /** Everyone with an account among these Discord accounts, by that account. */
  async byDiscords(discordIds: readonly string[]): Promise<Map<string, PlayerDoc>> {
    const docs = await this.#store.players.find({ 'discord.id': { $in: [...discordIds] } }).toArray();
    return new Map(docs.map((doc) => [doc.discord.id, doc]));
  }
  async many(ids: readonly string[]): Promise<Map<string, PlayerDoc>> {
    const found = new Map<string, PlayerDoc>();
    const missing: string[] = [];
    for (const id of new Set(ids)) {
      const doc = this.#cache.get(id);
      if (doc) found.set(id, doc);
      else missing.push(id);
    }
    if (missing.length > 0) {
      for (const doc of await this.#store.players.find({ _id: { $in: missing } }).toArray()) found.set(doc._id, doc);
    }
    return found;
  }

  // ------------------------------------------------------------ writing

  /** Is told about every Player as they are after a change. */
  onWrite(listener: (doc: PlayerDoc) => void): void {
    this.#listeners.push(listener);
  }
  async add(doc: PlayerDoc): Promise<void> {
    await this.#store.playerWrites.insertOne(doc);
    this.#written(doc);
  }
  async update(id: string, change: UpdateFilter<PlayerDoc>): Promise<PlayerDoc> {
    const doc = await this.#store.playerWrites.findOneAndUpdate({ _id: id }, change, { returnDocument: 'after' });
    if (!doc) throw new UserError('no_player', 'That player does not exist.', 404);
    return this.#written(doc);
  }
  /** Like `update`, but only when the Player still is as `filter` says. Returns null when they are not. */
  async updateIf(id: string, filter: Filter<PlayerDoc>, change: UpdateFilter<PlayerDoc>): Promise<PlayerDoc | null> {
    const doc = await this.#store.playerWrites.findOneAndUpdate({ ...filter, _id: id }, change, { returnDocument: 'after' });
    return doc && this.#written(doc);
  }
  /** A Street Kill, which is told by Roblox accounts. Either may have no HARDPVP account. */
  async streetKill(killerRobloxId: string, victimRobloxId: string): Promise<void> {
    await Promise.all(
      ([[killerRobloxId, 'stats.streetKills'], [victimRobloxId, 'stats.streetDeaths']] as const).map(async ([robloxId, stat]) => {
        const doc = await this.#store.playerWrites.findOneAndUpdate({ 'roblox.id': robloxId }, { $inc: { [stat]: 1 } }, { returnDocument: 'after' });
        if (doc) this.#written(doc);
      }),
    );
  }
  /** When their app was last open. Nothing shows differently to anybody for it. */
  async seen(id: string): Promise<void> {
    const at = this.#now();
    await this.#store.playerWrites.updateOne({ _id: id }, { $set: { lastSeenAt: at } });
    const held = this.#cache.get(id);
    if (held) held.lastSeenAt = at;
  }
  #written(doc: PlayerDoc): PlayerDoc {
    if (this.#cache.has(doc._id)) this.#cache.set(doc._id, doc);
    this.revision++;
    for (const listener of this.#listeners) listener(doc);
    return doc;
  }

  // ------------------------------------------------------------ describing

  /** Whether their Discord roles, or being an owner, let them do this on the staff pages. */
  can(doc: PlayerDoc, right: Access[number]): boolean {
    return this.#access.of(doc.discord.id).includes(right);
  }
  isStaff(doc: PlayerDoc): boolean {
    return this.#access.isStaff(doc.discord.id);
  }
  staffRole(doc: PlayerDoc): StaffRole | null {
    return this.#access.roleOf(doc.discord.id);
  }

  rank(doc: PlayerDoc, ladder: Ladder): Rank {
    const { bars, played } = doc.ladders[ladder];
    // Counted from the bars at hand, so a result can already show the slot it wins or loses.
    const others = this.#best[ladder].filter((b) => b.id !== doc._id && b.bars >= hardinetBars());
    return rankOf({
      bars,
      played,
      place: others.filter((b) => b.bars >= bars).length + 1,
      lastSlotBars: others[rules.hardinetSlots - 1]?.bars ?? null,
    });
  }

  card(doc: PlayerDoc): PlayerCard {
    const { font, color, frame: worn } = doc.cosmetics?.wearing ?? {};
    const wardrobe = this.#world.wardrobeOf(doc);
    const frame = worn && mayWear(worn, wardrobe) ? worn : null;
    const member = wardrobe.member?.tier;
    return {
      id: doc._id,
      number: doc.number,
      name: doc.roblox?.username ?? doc.discord.name,
      discordName: doc.discord.name,
      avatarUrl: doc.discord.avatarUrl,
      bodyUrl: doc.roblox?.bodyUrl ?? '',
      ranks: { solo: this.rank(doc, 'solo'), team: this.rank(doc, 'team') },
      clan: this.#world.clanOf(doc._id)?.tag ?? null,
      ...(font || color || frame || member ? { look: { ...(font && { font }), ...(color && { color }), ...(frame && { frame }), ...(member && { member }) } } : {}),
    };
  }

  banner(doc: PlayerDoc): ProfileBanner | null {
    const { wearing, picture } = doc.cosmetics ?? {};
    if (wearing?.banner !== OWN_BANNER) return wearing?.banner && mayWear(wearing.banner, this.#world.wardrobeOf(doc)) ? { id: wearing.banner } : null;
    return picture ? { url: this.#world.bannerUrl(picture.file), moving: picture.moving } : null;
  }

  /** What Elite lent is gone from the profile once it ran out, and back when they join again. */
  panel(doc: PlayerDoc): string | null {
    const panel = doc.cosmetics?.wearing?.panel;
    return panel && mayWear(panel, this.#world.wardrobeOf(doc)) ? panel : null;
  }

  me(doc: PlayerDoc): Me {
    const now = this.#now();
    const { ban, roblox, penalty } = doc;
    return {
      id: doc._id,
      number: doc.number,
      access: this.#access.of(doc.discord.id),
      discord: { username: doc.discord.username, name: doc.discord.name, avatarUrl: doc.discord.avatarUrl },
      roblox: roblox
        ? { id: roblox.id, username: roblox.username, displayName: roblox.displayName }
        : null,
      bio: doc.bio,
      banned: this.isBanned(doc) ? { until: ban!.until, reason: ban!.reason } : null,
      cooldownUntil: penalty.until > now ? penalty.until : null,
      stars: { balance: doc.stars?.balance ?? 0, total: doc.stars?.total ?? 0 },
      wardrobe: this.#world.wardrobeOf(doc),
      card: roblox ? this.card(doc) : null,
      inServer: roblox !== null && this.#world.inServer(roblox.id),
      inServerSince: roblox && this.#world.inServerSince(roblox.id),
      rulesDue: this.#world.rulesDue(doc),
      legalDue: this.legalDue(doc),
    };
  }

  legalDue(doc: PlayerDoc): boolean {
    return (doc.legalAccepted ?? 0) < LEGAL_VERSION;
  }

  isBanned(doc: PlayerDoc): boolean {
    return doc.ban !== null && (doc.ban.until === null || doc.ban.until > this.#now());
  }

  /** Has this Player blocked the other one? They have to be connected. */
  readonly blocks = (playerId: string, other: string): boolean => this.#cache.get(playerId)?.blocked?.includes(other) ?? false;

  async block(playerId: string, target: string, on: boolean): Promise<void> {
    if (playerId === target) throw new UserError('block_self', 'You cannot block yourself.');
    const doc = await this.must(playerId);
    if (on && (doc.blocked?.length ?? 0) >= MAX_BLOCKED) throw new UserError('block_limit', 'You have blocked too many players.');
    await this.must(target);
    await this.update(playerId, on ? { $addToSet: { blocked: target } } : { $pull: { blocked: target } });
  }

  /** Discord accounts are private: the player and staff with this right see them. */
  seesDiscord(viewer: PlayerDoc): boolean {
    return this.can(viewer, 'discord');
  }

  async profile(doc: PlayerDoc, viewer: PlayerDoc, presence: PresenceState): Promise<PlayerProfile> {
    const viewerId = viewer._id;
    const link =
      viewerId === doc._id
        ? null
        : await this.#store.friends.findOne({ players: { $all: [viewerId, doc._id] } });
    const relation =
      viewerId === doc._id
        ? 'self'
        : viewer.blocked?.includes(doc._id)
          ? 'blocked'
        : !link
          ? 'none'
          : link.state === 'friends'
            ? 'friends'
            : link.from === viewerId
              ? 'sent'
              : 'received';
    const places = await Promise.all(LADDERS.map((ladder) => this.#place(doc, ladder)));
    return {
      ...this.card(doc),
      banner: this.banner(doc),
      panel: this.panel(doc),
      bio: doc.bio,
      joinedAt: doc.createdAt,
      staffRole: this.staffRole(doc),
      presence,
      ladders: {
        solo: this.#ladder(doc, 'solo', places[0]!),
        team: this.#ladder(doc, 'team', places[1]!),
      },
      stats: doc.stats,
      relation,
      badges: badgesOf({ stats: doc.stats, ladders: doc.ladders, weeksDone: doc.weeksDone ?? 0, titles: doc.titles ?? 0, bestWeeks: doc.bestWeeks?.length ?? 0 }),
      clanId: this.#world.clanOf(doc._id)?.id ?? null,
      bannedUntil: this.isBanned(doc) ? (doc.ban!.until ?? Number.MAX_SAFE_INTEGER) : null,
      discord:
        viewerId === doc._id || this.seesDiscord(viewer) ? { id: doc.discord.id, username: doc.discord.username } : null,
    };
  }

  missions(doc: PlayerDoc): MissionsPage {
    const week = weekOf(this.#now());
    const counts = doc.weekly?.week === week ? doc.weekly.counts : null;
    return {
      missions: missionsOf(week).map((m) => ({ ...m, done: Math.min(m.goal, counts?.[m.counts] ?? 0) })),
      endsAt: weekEnds(week),
      weeksDone: doc.weeksDone ?? 0,
    };
  }

  /** Who these Players fought against in their last three Matches, and in the five before those. */
  async metLately(ids: string[]): Promise<{ lately: Set<string>; before: Set<string> }> {
    const { matches } = this.#store;
    const foes = await Promise.all(
      ids.map(async (id) => {
        const last = await matches
          .find({ 'players.id': id, friendly: { $ne: true }, winner: { $ne: null } })
          .sort({ endedAt: -1 })
          .limit(8)
          .project<Pick<MatchDoc, 'players'>>({ 'players.id': 1, 'players.team': 1 })
          .toArray();
        return last.map(({ players }) => {
          const { team } = players.find((p) => p.id === id)!;
          return players.filter((p) => p.team !== team).map((p) => p.id);
        });
      }),
    );
    return {
      lately: new Set(foes.flatMap((own) => own.slice(0, 3).flat())),
      before: new Set(foes.flatMap((own) => own.slice(3).flat())),
    };
  }

  /** From the last Matches rather than all of them, so a long history never makes a profile slow. */
  async trends(doc: PlayerDoc, viewerId: string): Promise<PlayerTrends> {
    const { matches } = this.#store;
    const [recent, shared] = await Promise.all([
      matches.find({ 'players.id': doc._id, winner: { $ne: null } }).sort({ endedAt: -1 }).limit(300).toArray(),
      viewerId === doc._id
        ? []
        : matches
            .find({ 'players.id': { $all: [doc._id, viewerId] }, winner: { $ne: null } })
            .sort({ endedAt: -1 })
            .limit(300)
            .toArray(),
    ]);
    const bars: PlayerTrends['bars'] = { solo: [], team: [] };
    // Older Matches only say how the bars changed, so those are worked out backwards from today.
    const held = { solo: doc.ladders.solo.bars, team: doc.ladders.team.bars };
    const arenas = new Map<string, { name: string; played: number; wins: number }>();
    for (const match of recent) {
      const own = match.players.find((p) => p.id === doc._id)!;
      const ladder = ladderOf(match.mode);
      if (own.bars !== null && bars[ladder].length < 30) {
        const after = own.after ?? held[ladder];
        bars[ladder].unshift({ at: match.endedAt, bars: after });
        held[ladder] = after - own.bars;
      }
      const place = match.arenaId ?? match.arenaName;
      const arena = arenas.get(place) ?? { name: match.arenaName, played: 0, wins: 0 };
      arena.played += 1;
      if (match.winner === own.team && !own.forfeited) arena.wins += 1;
      arenas.set(place, arena);
    }
    const against = shared.flatMap((match) => {
      const me = match.players.find((p) => p.id === viewerId)!;
      return me.team === match.players.find((p) => p.id === doc._id)!.team ? [] : [{ won: match.winner === me.team, at: match.endedAt }];
    });
    const wins = against.filter((m) => m.won).length;
    return {
      bars,
      arenas: [...arenas.values()].sort((a, b) => b.wins / b.played - a.wins / a.played || b.played - a.played).slice(0, 5),
      versus: against[0] ? { played: against.length, wins, losses: against.length - wins, lastAt: against[0].at } : null,
    };
  }

  #ladder(doc: PlayerDoc, ladder: Ladder, place: number | null): LadderStats {
    const { bars, peak, played, wins, losses } = doc.ladders[ladder];
    return { bars, played, wins, losses, place, rank: this.rank(doc, ladder), best: rankOf({ bars: peak, played }) };
  }

  async #place(doc: PlayerDoc, ladder: Ladder): Promise<number | null> {
    const own = doc.ladders[ladder];
    if (own.played < rules.placementMatches) return null;
    const ahead = await this.#store.players.countDocuments({
      [`ladders.${ladder}.bars`]: { $gt: own.bars },
      [`ladders.${ladder}.played`]: { $gte: rules.placementMatches },
      roblox: { $ne: null },
    } as Filter<PlayerDoc>);
    return ahead + 1;
  }

  // ------------------------------------------------------------ boards

  /** The best of each ladder decide who holds HARDINET. One more than the slots, so a holder also sees who is behind. */
  /** Ranks and boards by the new rules, at once. */
  async rulesChanged(): Promise<void> {
    this.#boards.clear();
    await this.refreshBest();
  }

  async refreshBest(): Promise<void> {
    const top = (ladder: Ladder) =>
      this.#store.players
        .find({ [`ladders.${ladder}.played`]: { $gte: rules.placementMatches }, roblox: { $ne: null } } as Filter<PlayerDoc>)
        .sort({ [`ladders.${ladder}.bars`]: -1, number: 1 })
        .limit(rules.hardinetSlots + 1)
        .project<{ _id: string; ladders: PlayerDoc['ladders'] }>({ [`ladders.${ladder}.bars`]: 1 })
        .map((d) => ({ id: d._id, bars: d.ladders[ladder].bars }))
        .toArray();
    const [solo, team] = await Promise.all([top('solo'), top('team')]);
    this.#best = { solo, team };
    this.revision++;
    this.#boards.clear();
  }

  async leaderboard(board: Board, viewerId: string): Promise<LeaderboardPage> {
    if (!BOARDS.includes(board)) throw new UserError('bad_board', 'That leaderboard does not exist.', 404);
    const { value, filter } = boardQuery()[board];
    let cached = this.#boards.get(board);
    if (!cached || this.#now() - cached.at > BOARD_CACHE_MS) {
      const qualified = { ...filter, roblox: { $ne: null } } as Filter<PlayerDoc>;
      const [docs, total] = await Promise.all([
        this.#store.players
          .aggregate<PlayerDoc & { value: number }>([
            { $match: qualified },
            { $addFields: { value } },
            { $sort: { value: -1, number: 1 } },
            { $limit: PAGE },
          ])
          .toArray(),
        this.#store.players.countDocuments(qualified),
      ]);
      cached = { at: this.#now(), rows: docs.map((doc, i) => this.#row(doc, doc.value, i + 1)), total };
      this.#boards.set(board, cached);
    }
    const you = cached.rows.find((row) => row.player.id === viewerId) ?? (await this.#ownRow(board, viewerId));
    return { board, rows: cached.rows, total: cached.total, you };
  }

  #row(doc: PlayerDoc, value: number, place: number): LeaderboardRow {
    const { wins, losses, kills, deaths } = doc.stats;
    return { place, player: this.card(doc), value: Math.round(value * 100) / 100, wins, losses, kills, deaths };
  }

  async #ownRow(board: Board, viewerId: string): Promise<LeaderboardRow | null> {
    const { value, filter } = boardQuery()[board];
    const qualified = { ...filter, roblox: { $ne: null } } as Filter<PlayerDoc>;
    const [own] = await this.#store.players
      .aggregate<PlayerDoc & { value: number }>([
        { $match: { $and: [{ _id: viewerId }, qualified] } },
        { $addFields: { value } },
      ])
      .toArray();
    if (!own) return null;
    const [ahead] = await this.#store.players
      .aggregate<{ n: number }>([
        { $match: qualified },
        { $addFields: { value } },
        { $match: { value: { $gt: own.value } } },
        { $count: 'n' },
      ])
      .toArray();
    return this.#row(own, own.value, (ahead?.n ?? 0) + 1);
  }

  /** By ID, Roblox name or Discord name. Those who see Discord accounts can also search by username and Discord ID. */
  async search(text: string, viewer: PlayerDoc): Promise<PlayerCard[]> {
    return (await this.find(text, viewer)).map((doc) => this.card(doc));
  }
  async find(text: string, viewer: PlayerDoc): Promise<PlayerDoc[]> {
    const query = text.trim().replace(/^[#@]/, '');
    if (query.length < 1) return [];
    const starts = { $regex: `^${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, $options: 'i' };
    const matches: Filter<PlayerDoc>[] = [{ 'roblox.username': starts }, { 'roblox.displayName': starts }, { 'discord.name': starts }];
    const number = /^\d{1,9}$/.test(query) ? Number(query) : null;
    if (number !== null) matches.push({ number }, { oldNumbers: number });
    if (this.seesDiscord(viewer)) matches.push({ 'discord.username': starts }, { 'discord.id': query });
    const docs = await this.#store.players
      .find({ roblox: { $ne: null }, $or: matches } as Filter<PlayerDoc>)
      .limit(20)
      .toArray();
    if (number !== null && !docs.some((doc) => holds(doc, number))) {
      const exact = await this.#store.byNumber(number);
      if (exact?.roblox) docs.push(exact);
    }
    // Whoever types an ID wants that player, not someone whose name starts with the same digits.
    return docs.sort((a, b) => Number(holds(b, number)) - Number(holds(a, number)));
  }

  async match(id: string, arenaImage: (arenaId: string) => string | null): Promise<MatchDetail> {
    const doc = await this.#store.matches.findOne({ _id: id });
    if (!doc) throw new UserError('no_match', 'That match does not exist.', 404);
    return {
      id: doc._id,
      mode: doc.mode,
      ranked: doc.ranked,
      friendly: doc.friendly ?? false,
      arenaName: doc.arenaName,
      arenaImage: doc.arenaId ? arenaImage(doc.arenaId) : null,
      endedAt: doc.endedAt,
      durationMs: doc.endedAt - doc.startedAt,
      reason: doc.reason,
      score: doc.score,
      winner: doc.winner,
      players: doc.players.map(({ id: playerId, name, avatarUrl, team, kills, deaths, forfeited, bars, why, after }) => ({
        id: playerId, name, avatarUrl, team, kills, deaths, forfeited, bars, why: why ?? null,
        rank: after === undefined || bars === null ? null : rankOf({ bars: after, played: rules.placementMatches }),
      })),
      rounds: doc.rounds,
    };
  }

  async history(playerId: string, before: number | null): Promise<MatchSummary[]> {
    const docs = await this.#store.matches
      .find({ 'players.id': playerId, ...(before ? { endedAt: { $lt: before } } : {}) })
      .sort({ endedAt: -1 })
      .limit(20)
      .toArray();
    return docs.map((doc) => {
      const own = doc.players.find((p) => p.id === playerId)!;
      const other = own.team === 0 ? 1 : 0;
      const brief = ({ id, name, avatarUrl }: (typeof doc.players)[number]) => ({ id, name, avatarUrl });
      return {
        id: doc._id,
        mode: doc.mode,
        ranked: doc.ranked,
        friendly: doc.friendly ?? false,
        arenaName: doc.arenaName,
        endedAt: doc.endedAt,
        durationMs: doc.endedAt - doc.startedAt,
        won: doc.winner === null ? null : doc.winner === own.team && !own.forfeited,
        reason: doc.reason,
        score: [doc.score[own.team], doc.score[other]],
        kills: own.kills,
        deaths: own.deaths,
        bars: own.bars,
        opponents: doc.players.filter((p) => p.team !== own.team).map(brief),
        teammates: doc.players.filter((p) => p.team === own.team && p.id !== own.id).map(brief),
      };
    });
  }
}

const holds = (doc: PlayerDoc, number: number | null): boolean => number !== null && (doc.number === number || !!doc.oldNumbers?.includes(number));

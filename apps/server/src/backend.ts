import { randomUUID } from 'node:crypto';
import {
  settingsSchema,
  type Arena,
  type ClientMessage,
  type CommunityEvent,
  type GameServerStatus,
  type Links,
  type Notice,
  type PresenceState,
  type Settings,
  type VoicePlan,
} from '@hardpvp/shared';
import type { Config } from './config.ts';
import { Store, type PlayerDoc, type StaffDoc } from './db/store.ts';
import { Director } from './engine/director.ts';
import type { Match } from './engine/match.ts';
import { ErlcClient, type KillLog, type RateWindow, type Snapshot } from './erlc/client.ts';
import { CommandQueue } from './erlc/command-queue.ts';
import { Poller } from './erlc/poller.ts';
import { Auth } from './services/auth.ts';
import { UserError } from './services/errors.ts';
import { Friends } from './services/friends.ts';
import { Gate } from './services/gate.ts';
import { LinkCodes } from './services/link-codes.ts';
import { Parties } from './services/parties.ts';
import { People } from './services/people.ts';
import { Results } from './services/results.ts';
import { Roster } from './services/roster.ts';
import { Sockets, type Connection } from './services/sockets.ts';
import { OFF, VoicePlanner, voiceToken, type Listener, type VoiceConfig } from './services/voice.ts';

export interface Alert {
  id: string;
  at: number;
  text: string;
  matchId: string | null;
}

export interface BackendOptions {
  fetch?: typeof fetch;
  random?: () => number;
  /** Tests ask the simulator more often than ER:LC would allow. */
  pollEveryMs?: number;
  log?: (message: string, detail?: unknown) => void;
}

/** Ties the parts together and keeps every connected app up to date. */
export class Backend {
  readonly now = Date.now;
  readonly config: Config;
  readonly store: Store;
  readonly people: People;
  readonly auth: Auth;
  readonly friends: Friends;
  readonly parties: Parties;
  readonly results: Results;
  readonly roster: Roster;
  readonly sockets = new Sockets();
  readonly commands: CommandQueue;
  readonly director: Director;
  readonly gate: Gate;
  readonly linkCodes: LinkCodes;
  readonly poller: Poller | null;
  readonly alerts: Alert[] = [];
  readonly log: (message: string, detail?: unknown) => void;
  settings!: Settings;
  arenas: Arena[] = [];
  readonly #client: ErlcClient | null;
  readonly #voice: VoiceConfig | null;
  readonly #planner = new VoicePlanner();
  readonly #plans = new Map<string, string>();
  readonly #currentPlans = new Map<string, VoicePlan>();
  readonly #dirtyMatches = new Set<Match>();
  readonly #dirtyFriends = new Set<string>();
  readonly #presence = new Map<string, PresenceState>();
  readonly #pinned = new Set<string>();
  #lastStatus = '';
  #statusAt = 0;
  #slowTickAt = 0;
  #timer: NodeJS.Timeout | null = null;
  readonly #background = new Set<Promise<unknown>>();

  constructor(config: Config, options: BackendOptions = {}) {
    const { now } = this;
    const newId = () => randomUUID().slice(0, 13);
    this.config = config;
    this.log = options.log ?? (() => {});
    this.store = new Store(config.MONGODB_URI, config.MONGODB_DB);
    this.people = new People(this.store, now, config.OWNER_DISCORD_IDS);
    this.people.inServer = (robloxId) => !!this.poller?.latest?.players.some((p) => p.id === robloxId);
    this.auth = new Auth(config, this.store, this.people, now, options.fetch);
    this.friends = new Friends(this.store, this.people, now);
    this.results = new Results(this.people, this.store, now);
    this.roster = new Roster(this.store, this.people);
    this.parties = new Parties({ now, newId, onChange: (ids, regrouped) => this.#partyChanged(ids, regrouped) });
    this.#voice =
      config.LIVEKIT_URL && config.LIVEKIT_API_KEY && config.LIVEKIT_API_SECRET
        ? { url: config.LIVEKIT_URL, apiKey: config.LIVEKIT_API_KEY, apiSecret: config.LIVEKIT_API_SECRET }
        : null;

    const client = config.ERLC_SERVER_KEY
      ? new ErlcClient({
          baseUrl: config.ERLC_API_URL,
          serverKey: config.ERLC_SERVER_KEY,
          appKey: config.ERLC_APP_KEY,
          ...(options.fetch ? { fetch: options.fetch } : {}),
        })
      : null;
    this.#client = client;
    this.commands = new CommandQueue({
      send: (command) => (client ? client.command(command) : Promise.reject(new Error('No ER:LC server key is set'))),
      now,
      intervalMs: config.ERLC_COMMAND_INTERVAL_MS,
    });
    this.director = new Director({
      now,
      random: options.random ?? Math.random,
      newId,
      commands: this.commands,
      settings: () => this.settings,
      arenas: () => this.arenas,
      canPlay: () => !!this.poller && this.poller.silentFor(now()) < 20_000,
      fighter: (playerId, team) => {
        const doc = this.people.cached(playerId);
        if (!doc?.roblox) return null;
        this.#pinned.add(playerId);
        return { playerId, robloxId: doc.roblox.id, robloxName: doc.roblox.username, card: this.people.card(doc), team };
      },
      onQueueChange: (ids) => ids.forEach((id) => this.#sendQueue(id)),
      onMatchChange: (match) => this.#dirtyMatches.add(match),
      onMatchGone: (match) => this.#matchGone(match),
      onFinish: (match, winner, reason) => this.#finished(match, winner, reason),
      onDeclined: (ids) => {
        for (const id of ids) this.#later(this.results.delayDecliner(id).then(() => this.sendMe(id)));
      },
      onForfeit: (match, fighter) => {
        // Giving up a 1v1 hurts nobody else. Leaving a match, or a team, does.
        if (match.mode === '1v1' && fighter.inGame && fighter.connected) return;
        this.#later(this.results.punishLeaver(fighter.playerId).then(() => this.sendMe(fighter.playerId)));
      },
      onStreetKill: (kill) => this.#streetKill(kill),
      onMatchKill: (kill, match) => this.#feed(kill, match),
      onAlert: (text, match) => this.alert(text, match?.id ?? null),
    });
    this.linkCodes = new LinkCodes({
      now,
      commands: this.commands,
      players: () => (this.poller?.latest && this.poller.silentFor(now()) < 60_000 ? this.poller.latest.players : null),
      refresh: () => this.#freshSnapshot(),
      isTaken: async (robloxId) => (await this.store.players.countDocuments({ 'roblox.id': robloxId }, { limit: 1 })) > 0,
    });
    this.gate = new Gate({
      now,
      commands: this.commands,
      settings: () => this.settings,
      site: new URL(config.PUBLIC_URL).host,
      isStaff: (robloxId) => this.people.roleOfRoblox(robloxId) !== 'player',
      hasApp: (robloxId) => {
        const doc = this.people.cachedByRoblox(robloxId);
        return (!!doc && this.sockets.hasOverlay(doc._id)) || this.linkCodes.isLinking(robloxId);
      },
      findBanned: async (robloxIds) => {
        const docs = await this.store.players
          .find({ 'roblox.id': { $in: robloxIds }, ban: { $ne: null } })
          .toArray();
        return docs.filter((doc) => this.people.isBanned(doc)).map((doc) => doc.roblox!.id);
      },
    });
    this.poller = client
      ? new Poller({
          client,
          now,
          wantedEvery: () => options.pollEveryMs ?? this.#pollEvery(),
          onSnapshot: (snapshot, kills) => this.#onSnapshot(snapshot, kills),
          onError: (error) => this.log(`ER:LC: ${error.kind}: ${error.message}`),
        })
      : null;
  }

  async open(): Promise<void> {
    await this.store.open();
    this.settings = await this.store.loadSettings();
    await Promise.all([this.people.open(), this.reloadArenas()]);
    this.#timer = setInterval(() => this.tick(), 100);
  }

  async close(): Promise<void> {
    if (this.#timer) clearInterval(this.#timer);
    // A result that is still being written is worth waiting for.
    await Promise.allSettled([...this.#background]);
    await this.store.close();
  }

  tick(): void {
    const now = this.now();
    this.poller?.tick();
    this.director.tick();
    this.commands.tick();
    for (const match of this.#dirtyMatches) this.#sendMatch(match);
    this.#dirtyMatches.clear();
    if (now - this.#slowTickAt < 1_000) return;
    this.#slowTickAt = now;
    this.parties.tick();
    this.#sendStatus();
    this.#updatePresence();
    this.#updateVoice();
    for (const id of this.#dirtyFriends) this.#later(this.#sendFriends(id));
    this.#dirtyFriends.clear();
  }

  /** Runs something nobody waits for, without letting a failure take the process down. */
  #later(work: Promise<unknown>): void {
    const guarded = work
      .catch((error: unknown) => this.log('Background work failed', error))
      .finally(() => this.#background.delete(guarded));
    this.#background.add(guarded);
  }

  // ------------------------------------------------------------ the game server

  #pollEvery(): number {
    const players = this.poller?.latest?.currentPlayers ?? 0;
    if (this.director.liveMatches.some((m) => m.phase === 'live')) return 1_500;
    if (this.director.liveMatches.length > 0) return 2_000;
    const watched = this.sockets.players.length > 0;
    if (players === 0) return watched ? 5_000 : 15_000;
    return watched ? 2_500 : 6_000;
  }

  #onSnapshot(snapshot: Snapshot, kills: KillLog[]): void {
    const staff: StaffDoc = {
      owner: snapshot.ownerId,
      coOwners: snapshot.coOwnerIds,
      admins: snapshot.admins,
      mods: snapshot.mods,
      helpers: snapshot.helpers,
      joinKey: snapshot.joinKey,
    };
    if (JSON.stringify(staff) !== JSON.stringify(this.people.staff)) {
      this.people.staff = staff;
      this.#later(this.store.saveStaff(staff));
      for (const id of this.sockets.players) this.sendMe(id);
    }
    this.director.onSnapshot(snapshot, kills);
    this.gate.onSnapshot(snapshot);
    this.#dropAbsentFromQueue();
    this.#updatePresence();
    this.#updateVoice();
  }

  async #freshSnapshot(): Promise<void> {
    const asked = this.now();
    this.poller?.hurry();
    while (this.now() - asked < 6_000 && (this.poller?.latest?.requestedAt ?? 0) < asked) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  pollRate(): RateWindow | null {
    return this.#client?.rates.get('read') ?? null;
  }

  inGame(doc: PlayerDoc | undefined): boolean {
    return !!doc?.roblox && this.people.inServer(doc.roblox.id);
  }

  status(): GameServerStatus {
    const { poller } = this;
    const latest = poller?.latest ?? null;
    const waiting = new Set(this.director.queue.entries.flatMap((e) => e.playerIds));
    const online = latest && poller!.silentFor(this.now()) < 60_000;
    const joinKey = this.people.staff?.joinKey;
    return {
      state: !poller
        ? 'unconfigured'
        : !latest
          ? !poller.lastError
            ? 'connecting'
            : poller.lastError.kind === 'empty'
              ? 'empty'
              : 'unreachable'
          : !online
            ? 'unreachable'
            : latest.currentPlayers > 0
              ? 'online'
              : 'empty',
      name: latest?.name ?? 'HARDPVP',
      players: latest?.currentPlayers ?? 0,
      maxPlayers: latest?.maxPlayers ?? 0,
      waiting: latest?.waiting ?? 0,
      joinUrl:
        this.settings.joinUrl ||
        (joinKey ? `https://policeroleplay.community/join/${encodeURIComponent(joinKey)}` : null),
      appPlayers: this.sockets.players.length,
      liveMatches: this.director.liveMatches.length,
      queued: waiting.size,
      queueOpen: this.settings.queueOpen,
      updatedAt: latest?.receivedAt ?? 0,
    };
  }

  get links(): Links {
    const { PUBLIC_URL, DISCORD_INVITE_URL, BOT_PORT } = this.config;
    const website = PUBLIC_URL.replace(/\/$/, '');
    return { website, discord: DISCORD_INVITE_URL ?? null, dashboard: BOT_PORT ? `${website}/dashboard` : null };
  }

  #sendStatus(): void {
    const status = this.status();
    const { updatedAt: _, ...visible } = status;
    const key = JSON.stringify(visible);
    // Repeated now and then so the app can tell fresh data from a stalled connection.
    if (key === this.#lastStatus && this.now() - this.#statusAt < 15_000) return;
    this.#lastStatus = key;
    this.#statusAt = this.now();
    this.sockets.broadcast({ t: 'server', status });
  }

  alert(text: string, matchId: string | null): void {
    this.alerts.unshift({ id: randomUUID(), at: this.now(), text, matchId });
    this.alerts.length = Math.min(this.alerts.length, 30);
    this.log(`Alert: ${text}`);
  }

  // ------------------------------------------------------------ connections

  async connect(connection: Connection, doc: PlayerDoc): Promise<void> {
    const { playerId } = connection;
    const first = !this.sockets.online(playerId);
    await this.people.hold(playerId);
    if (first) {
      await this.friends.load(playerId);
      this.freshen(doc);
    }
    // They closed the app while it was loading.
    if (connection.closed) return this.disconnect(connection);
    this.sockets.add(connection);
    // An empty server is asked rarely. Someone opening the app is a reason to look now.
    this.poller?.hurry();
    this.parties.setAway(playerId, false);
    if (connection.surface === 'overlay') this.director.matchOf(playerId)?.setConnected(playerId, true);
    const current = this.people.cached(playerId) ?? doc;
    connection.send({ t: 'hello', now: this.now(), me: this.people.me(current), voiceEnabled: this.#voice !== null, links: this.links });
    connection.send({ t: 'server', status: this.status() });
    this.#sendQueue(playerId);
    this.#sendParty(playerId);
    const match = this.director.matchOf(playerId);
    connection.send({ t: 'match', match: match ? match.view(match.fighter(playerId)!.team) : null });
    if (connection.surface === 'overlay') {
      this.#plans.delete(playerId);
      this.#updateVoice();
    }
    connection.send({ t: 'friends', friends: await this.friends.view(playerId, (id) => this.presence(id)) });
    this.#updatePresence();
  }

  disconnect(connection: Connection): void {
    const { playerId } = connection;
    connection.closed = true;
    this.sockets.remove(connection);
    if (!this.sockets.hasOverlay(playerId)) {
      this.director.matchOf(playerId)?.setConnected(playerId, false);
      this.#leaveQueue(playerId);
      this.#plans.delete(playerId);
      this.#currentPlans.delete(playerId);
    }
    if (this.sockets.online(playerId)) return;
    this.parties.setAway(playerId, true);
    this.#updatePresence();
    this.friends.forget(playerId);
    this.#presence.delete(playerId);
    this.#releaseIfUnused(playerId);
    this.#later(this.store.players.updateOne({ _id: playerId }, { $set: { lastSeenAt: this.now() } }));
  }

  #releaseIfUnused(playerId: string): void {
    if (!this.sockets.online(playerId) && !this.#pinned.has(playerId)) this.people.release(playerId);
  }

  presence(playerId: string): PresenceState {
    if (!this.sockets.online(playerId)) return 'offline';
    if (this.director.busyWith(playerId)) return 'match';
    if (this.director.queue.of(playerId)) return 'queue';
    return this.inGame(this.people.cached(playerId)) ? 'ingame' : 'app';
  }

  #updatePresence(): void {
    const everyone = new Set([...this.#presence.keys(), ...this.sockets.players]);
    for (const id of everyone) {
      const state = this.presence(id);
      const before = this.#presence.get(id);
      if (before === state) continue;
      this.#presence.set(id, state);
      // Entering or leaving the server changes what the player's own app shows.
      if (before === 'app' || state === 'app') this.sendMe(id);
      for (const friend of this.friends.friendIds(id)) if (this.sockets.online(friend)) this.#dirtyFriends.add(friend);
      const party = this.parties.of(id);
      if (party) for (const member of party.members) this.#sendParty(member);
    }
  }

  /** Fetches new pictures in the background. Whoever looks next sees them. */
  freshen(doc: PlayerDoc): void {
    this.#later(this.auth.refreshLooks(doc).then((fresh) => fresh !== doc && this.sendMe(doc._id)));
  }
  /** Tells the player's windows about an account that was linked just now, and fetches its avatar. */
  linked(doc: PlayerDoc): void {
    this.sendMe(doc._id);
    this.freshen(doc);
  }
  sendMe(playerId: string): void {
    const doc = this.people.cached(playerId);
    if (doc) this.sockets.send(playerId, { t: 'me', me: this.people.me(doc) });
  }

  notify(playerId: string, notice: Omit<Notice, 'id'>): void {
    this.sockets.send(playerId, { t: 'notice', notice: { id: randomUUID(), ...notice } });
  }

  // ------------------------------------------------------------ what players ask for

  async handle(playerId: string, message: Exclude<ClientMessage, { t: 'auth' | 'ping' }>): Promise<void> {
    const match = () => {
      const found = this.director.matchOf(playerId);
      if (!found) throw new UserError('no_match', 'You are not in a match.');
      return found;
    };
    switch (message.t) {
      case 'queue.join':
        return this.#joinQueue(playerId, message.modes, message.ranked);
      case 'queue.leave':
        return this.#leaveQueue(playerId);
      case 'match.accept':
        return match().accept(playerId);
      case 'match.decline':
        return match().decline(playerId);
      case 'match.vote':
        return match().vote(playerId, message.arenaId);
      case 'match.replay':
        return match().requestReplay(playerId);
      case 'match.forfeit':
        return match().surrender(playerId);
      case 'match.close': {
        this.director.matchOf(playerId)?.close(playerId);
        this.sockets.send(playerId, { t: 'match', match: null });
        return;
      }
      case 'party.invite': {
        if (!this.sockets.online(message.playerId)) throw new UserError('offline', 'They are not online.');
        const target = this.people.cached(message.playerId);
        if (!target?.roblox) throw new UserError('no_roblox', 'They have not linked Roblox yet.');
        this.parties.invite(playerId, message.playerId);
        const from = this.people.cached(playerId)!;
        this.notify(message.playerId, { tone: 'info', title: `${this.people.card(from).name} invited you to a party` });
        return;
      }
      case 'party.accept':
        return this.parties.accept(playerId, message.partyId);
      case 'party.decline':
        return this.parties.decline(playerId, message.partyId);
      case 'party.leave':
        return this.parties.leave(playerId);
      case 'party.kick':
        return this.parties.kick(playerId, message.playerId);
      case 'friend.add': {
        this.#friendsChanged(await this.friends.add(playerId, message.playerId));
        const from = this.people.cached(playerId)!;
        this.notify(message.playerId, { tone: 'info', title: `Friend request from ${this.people.card(from).name}` });
        return;
      }
      case 'friend.accept':
        return this.#friendsChanged(await this.friends.accept(playerId, message.playerId));
      case 'friend.remove':
        return this.#friendsChanged(await this.friends.remove(playerId, message.playerId));
    }
  }

  // ------------------------------------------------------------ queue and party

  #joinQueue(playerId: string, modes: Parameters<Director['queue']['join']>[0]['modes'], ranked: boolean): void {
    const party = this.parties.of(playerId);
    const ids = party ? party.members : [playerId];
    if (party && party.leaderId !== playerId) throw new UserError('party_leader', 'Only the party leader can start a search.');
    if (!this.settings.queueOpen) throw new UserError('queue_closed', 'Matchmaking is closed right now.');
    const fitting = modes.filter((mode) => Number(mode[0]) >= ids.length);
    if (fitting.length === 0) throw new UserError('party_big', `Your party of ${ids.length} does not fit in ${modes.join(' or ')}.`);
    const docs = ids.map((id) => {
      const doc = this.people.cached(id);
      const who = id === playerId ? 'You' : (doc && this.people.card(doc).name) || 'A party member';
      const is = id === playerId ? 'are' : 'is';
      if (!doc?.roblox) throw new UserError('no_roblox', `${who} still need${is === 'is' ? 's' : ''} to link Roblox.`);
      if (this.people.isBanned(doc)) throw new UserError('banned', `${who} ${is} banned.`);
      if (doc.penalty.until > this.now()) {
        const minutes = Math.ceil((doc.penalty.until - this.now()) / 60_000);
        throw new UserError('cooldown', `${who} can search again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
      }
      if (this.director.busyWith(id)) throw new UserError('in_match', `${who} ${is} still in a match.`);
      if (!this.sockets.hasOverlay(id) || !this.inGame(doc)) {
        throw new UserError('not_in_server', `${who} ${is} not in the HARDPVP server.`);
      }
      return doc;
    });
    const playable = fitting.filter((mode) => this.arenas.some((a) => a.enabled && a.modes.includes(mode)));
    if (playable.length === 0) throw new UserError('no_arena', 'There is no map ready for that mode yet.');
    for (const id of ids) this.director.queue.leave(id);
    const average = (ladder: 'solo' | 'team') => docs.reduce((sum, d) => sum + d.ladders[ladder].bars, 0) / docs.length;
    this.director.queue.join({
      id: randomUUID(),
      playerIds: [...ids],
      bars: { solo: average('solo'), team: average('team') },
      modes: playable,
      ranked,
      since: this.now(),
      holding: false,
    });
    for (const id of ids) this.#sendQueue(id);
  }

  #leaveQueue(playerId: string): void {
    const entry = this.director.queue.leave(playerId);
    for (const id of entry?.playerIds ?? []) this.#sendQueue(id);
  }

  /** Someone who left the Game Server cannot be matched. */
  #dropAbsentFromQueue(): void {
    for (const id of this.director.queue.entries.flatMap((e) => e.playerIds)) {
      if (this.inGame(this.people.cached(id))) continue;
      const entry = this.director.queue.leave(id);
      for (const member of entry?.playerIds ?? []) {
        this.#sendQueue(member);
        this.notify(member, { tone: 'info', title: 'Search stopped', body: 'Someone left the server.' });
      }
    }
  }

  #sendQueue(playerId: string): void {
    const entry = this.director.queue.of(playerId);
    this.sockets.send(playerId, {
      t: 'queue',
      queue: entry ? { modes: entry.modes, ranked: entry.ranked, since: entry.since, holding: entry.holding } : null,
    });
  }

  #partyChanged(playerIds: string[], regrouped: boolean): void {
    for (const id of new Set(playerIds)) {
      if (regrouped) this.#leaveQueue(id);
      this.#sendParty(id);
    }
  }

  #sendParty(playerId: string): void {
    if (!this.sockets.online(playerId)) return;
    const card = (id: string) => {
      const doc = this.people.cached(id);
      return doc ? this.people.card(doc) : null;
    };
    const party = this.parties.of(playerId);
    this.sockets.send(playerId, {
      t: 'party',
      party: party
        ? {
            id: party.id,
            leaderId: party.leaderId,
            members: party.members.flatMap((id) => {
              const c = card(id);
              return c ? [{ ...c, presence: this.presence(id) }] : [];
            }),
            invited: [...party.invites.keys()].flatMap((id) => card(id) ?? []),
          }
        : null,
      invites: this.parties.invitesFor(playerId, card),
    });
  }

  #friendsChanged(playerIds: string[]): void {
    for (const id of playerIds) if (this.sockets.online(id)) this.#later(this.#sendFriends(id));
  }
  async #sendFriends(playerId: string): Promise<void> {
    const friends = await this.friends.view(playerId, (id) => this.presence(id));
    this.sockets.send(playerId, { t: 'friends', friends });
  }

  // ------------------------------------------------------------ matches

  #sendMatch(match: Match): void {
    for (const fighter of match.fighters) {
      if (this.director.matchOf(fighter.playerId) === match) {
        this.sockets.send(fighter.playerId, { t: 'match', match: match.view(fighter.team) });
      } else if (match.phase === 'cancelled' || fighter.forfeited) {
        this.sockets.send(fighter.playerId, { t: 'match', match: null });
      }
    }
  }

  #finished(match: Match, winner: 0 | 1 | null, reason: 'score' | 'forfeit' | 'admin' | 'void'): void {
    match.result = this.results.settle(match, winner, reason);
    this.#later(
      this.results.save(match, match.result).then(() => match.fighters.forEach((f) => this.sendMe(f.playerId))),
    );
  }

  #matchGone(match: Match): void {
    for (const { playerId } of match.fighters) {
      this.#pinned.delete(playerId);
      if (!this.director.matchOf(playerId)) this.sockets.send(playerId, { t: 'match', match: null });
      this.#releaseIfUnused(playerId);
    }
  }

  #feed(kill: KillLog, match: Match | null): void {
    const item = {
      id: `${kill.timestamp}:${kill.killer.id}:${kill.victim.id}`,
      at: kill.timestamp * 1000,
      killer: kill.killer.name,
      victim: kill.victim.name,
      matchId: match?.id ?? null,
    };
    const audience = match
      ? match.fighters.map((f) => f.playerId)
      : this.sockets.players.filter((id) => !this.director.busyWith(id));
    for (const id of audience) this.sockets.send(id, { t: 'feed', item }, 'overlay');
    this.#later(
      this.store.kills.updateOne(
        { _id: item.id },
        { $setOnInsert: { at: new Date(item.at), killer: kill.killer.id, victim: kill.victim.id, matchId: item.matchId } },
        { upsert: true },
      ),
    );
  }

  #streetKill(kill: KillLog): void {
    this.#feed(kill, null);
    this.#later(this.results.streetKill(kill.killer.id, kill.victim.id));
  }

  // ------------------------------------------------------------ voice

  #updateVoice(): void {
    if (!this.#voice) return;
    const places = new Map(this.poller?.latest?.players.map((p) => [p.id, p.location]) ?? []);
    const listeners: Listener[] = [];
    for (const id of this.sockets.players) {
      const doc = this.people.cached(id);
      if (!doc?.roblox || !this.sockets.hasOverlay(id)) continue;
      const match = this.director.busyWith(id);
      const seated = match && match.phase !== 'accept' ? match : null;
      const card = this.people.card(doc);
      listeners.push({
        id,
        name: card.name,
        avatarUrl: card.avatarUrl,
        at: places.get(doc.roblox.id) ?? null,
        match: seated ? { id: seated.id, team: seated.fighter(id)!.team } : null,
      });
    }
    for (const [id, plan] of this.#planner.plan(listeners, this.settings)) {
      this.#currentPlans.set(id, plan);
      const key = JSON.stringify(plan);
      if (this.#plans.get(id) === key) continue;
      this.#plans.set(id, key);
      this.sockets.send(id, { t: 'voice', plan }, 'overlay');
    }
  }

  voiceAccess(playerId: string): { url: string; token: string; room: string } {
    if (!this.#voice) throw new UserError('voice_off', 'Voice is not set up yet.', 503);
    const plan = this.#currentPlans.get(playerId) ?? OFF;
    const doc = this.people.cached(playerId);
    if (!plan.room || !doc) throw new UserError('voice_nobody', 'There is nobody to talk to right now.', 409);
    const token = voiceToken(this.#voice, plan.room, { id: playerId, name: this.people.card(doc).name }, this.now());
    return { url: this.#voice.url, token, room: plan.room };
  }

  // ------------------------------------------------------------ stored content

  async reloadArenas(): Promise<void> {
    const docs = await this.store.arenas.find().sort({ name: 1 }).toArray();
    this.arenas = docs.map(({ _id, ...rest }) => ({ id: _id, ...rest }));
  }
  async changeSettings(patch: Partial<Settings>): Promise<Settings> {
    const next = settingsSchema.parse({ ...this.settings, ...patch });
    if (next.voiceLeaveDistance < next.voiceEnterDistance) {
      throw new UserError('voice_distance', 'Voice has to end farther away than it starts.');
    }
    await this.store.saveSettings(next);
    this.settings = next;
    if (!next.queueOpen) {
      for (const entry of [...this.director.queue.entries]) this.#leaveQueue(entry.playerIds[0]!);
    }
    return next;
  }
  async events(includeDrafts: boolean): Promise<CommunityEvent[]> {
    const docs = await this.store.events
      .find(includeDrafts ? {} : { published: true, startsAt: { $gt: this.now() - 86_400_000 } })
      .sort({ startsAt: 1 })
      .limit(50)
      .toArray();
    return docs.map(({ _id, ...rest }) => ({ id: _id, ...rest }));
  }
}

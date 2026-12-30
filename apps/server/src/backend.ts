import { randomUUID } from 'node:crypto';
import {
  INJECTOR,
  LADDERS,
  LEGAL_VERSION,
  MODES,
  NEW_SKILL,
  type Ladder,
  PICTURES,
  defaultSettings,
  settingsSchema,
  type Arena,
  type Clicking,
  type Found,
  type Program,
  type ClientMessage,
  type GameServerStatus,
  type LiveMatch,
  type MatchKind,
  type MatchView,
  type TeamIndex,
  publicRules,
  setRules,
  type Links,
  type Mode,
  type Notice,
  type PresenceState,
  type Right,
  type StaffRole,
  type Settings,
  type VoicePlan,
  type DeskAnswer,
  type deskQuestionSchema,
} from '@hardpvp/shared';
import type { z } from 'zod';
import type { Config } from './config.ts';
import { STAR_RESET, Store, type PlayerDoc } from './db/store.ts';
import { Director, type Arranged } from './engine/director.ts';
import type { Match } from './engine/match.ts';
import { ErlcClient, type KillLog, type PlayerRef, type RateWindow, type Snapshot } from './erlc/client.ts';
import { CommandQueue, PRIORITY } from './erlc/command-queue.ts';
import { kick as kickCommand, privateMessage } from './erlc/commands.ts';
import { Poller } from './erlc/poller.ts';
import { StaffAccess } from './services/access.ts';
import { Auth } from './services/auth.ts';
import { Care } from './services/care.ts';
import { Challenges } from './services/challenges.ts';
import { Chat, chatIn } from './services/chat.ts';
import { BestWeek } from './services/best-week.ts';
import { ClanWars } from './services/clan-wars.ts';
import { Clans } from './services/clans.ts';
import { BANNERS, Cosmetics } from './services/cosmetics.ts';
import { Pictures } from './services/pictures.ts';
import { County } from './services/county.ts';
import { Desk } from './services/desk.ts';
import { UserError, whyDropped } from './services/errors.ts';
import { Events } from './services/events.ts';
import { Devices } from './services/devices.ts';
import { FightRulesBook } from './services/fight-rules.ts';
import { Files } from './services/files.ts';
import { Friends } from './services/friends.ts';
import { Gate } from './services/gate.ts';
import { LinkCodes } from './services/link-codes.ts';
import { Parties } from './services/parties.ts';
import { People } from './services/people.ts';
import { PrivateMatches } from './services/private-matches.ts';
import { Punishments } from './services/punishments.ts';
import { SafeZones } from './services/safe-zones.ts';
import { Team } from './services/team.ts';
import { LiveMatches } from './services/live-matches.ts';
import { Results } from './services/results.ts';
import { StarBook, checkStarSettings } from './services/stars.ts';
import { Roster } from './services/roster.ts';
import { ServerLog } from './services/server-log.ts';
import { Sockets, type Connection } from './services/sockets.ts';
import { OFF, VoicePlanner, voiceToken, type Listener, type VoiceConfig } from './services/voice.ts';
import { Moves } from './services/moves.ts';
import { Watch } from './services/watch.ts';

const DAY_MS = 86_400_000;
/** Long enough for a computer that sleeps or loses the connection for a while. */
const SILENT_MS = 15 * 60_000;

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
  readonly access: StaffAccess;
  readonly auth: Auth;
  readonly friends: Friends;
  readonly parties: Parties;
  readonly results: Results;
  readonly stars: StarBook;
  readonly liveMatches: LiveMatches;
  readonly roster: Roster;
  readonly sockets = new Sockets();
  readonly commands: CommandQueue;
  readonly director: Director;
  readonly gate: Gate;
  readonly linkCodes: LinkCodes;
  readonly files: Files;
  readonly clans: Clans;
  readonly events: Events;
  readonly challenges: Challenges;
  readonly privates: PrivateMatches;
  readonly clanWars: ClanWars;
  readonly #arranged = new WeakMap<Match, 'event' | 'war'>();
  readonly bestWeek: BestWeek;
  readonly serverLog: ServerLog;
  readonly watch: Watch;
  readonly moves: Moves;
  readonly desk: Desk;
  readonly punishments: Punishments;
  readonly safeZones: SafeZones;
  readonly care: Care;
  readonly team: Team;
  readonly chat: Chat;
  readonly poller: Poller | null;
  readonly alerts: Alert[] = [];
  readonly log: (message: string, detail?: unknown) => void;
  settings!: Settings;
  readonly fightRules: FightRulesBook;
  readonly county: County;
  readonly cosmetics: Cosmetics;
  readonly pictures: Pictures;
  readonly #devices: Devices;
  arenas: Arena[] = [];
  readonly #client: ErlcClient | null;
  readonly #voice: VoiceConfig | null;
  readonly #planner = new VoicePlanner();
  readonly #plans = new Map<string, string>();
  readonly #currentPlans = new Map<string, VoicePlan>();
  readonly #dirtyMatches = new Set<Match>();
  readonly #dirtyFriends = new Set<string>();
  /** Players whose app is about to be told how they are now. */
  readonly #unsent = new Set<string>();
  readonly #presence = new Map<string, PresenceState>();
  readonly #pinned = new Set<string>();
  /** When everybody in the Game Server was first seen there, by Roblox id. */
  readonly #arrivals = new Map<string, number>();
  /** When the app of everybody in the Game Server last asked what to look for. */
  readonly #asked = new Map<string, number>();
  #chatHeard = false;
  /** Kept so players can still join while the server is empty and says nothing about itself. */
  #joinKey = '';
  /** The Discord account behind each Roblox account of staff. */
  #staffAccounts: ReadonlyMap<string, string> = new Map();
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
    this.access = new StaffAccess({
      now,
      store: this.store,
      ownerDiscordIds: config.OWNER_DISCORD_IDS,
      onChange: () => {
        this.readStaff();
        // The app shows and hides the staff pages by it.
        this.sockets.players.forEach((id) => this.sendMe(id));
      },
      alsoWatched: () => {
        const { limits, staffRanks, quotas } = this.settings;
        return [...limits.flatMap((limit) => limit.roles), ...staffRanks, ...Object.keys(quotas)];
      },
    });
    this.people = new People(this.store, now, this.access, {
      inServer: (robloxId) => !!this.poller?.latest?.players.some((p) => p.id === robloxId),
      inServerSince: (robloxId) => this.#arrivals.get(robloxId) ?? null,
      clanOf: (playerId) => this.clans.of(playerId),
      rulesDue: (doc) => this.fightRules.due(doc),
      wardrobeOf: (doc) => this.cosmetics.wardrobe(doc),
      bannerUrl: (file) => new URL(BANNERS + file, config.PUBLIC_URL).href,
    });
    this.people.onWrite((doc) => this.#changed(doc._id));
    this.fightRules = new FightRulesBook(this.store);
    this.county = new County(config.MAP_FOLDER, options.fetch ?? fetch);
    this.#devices = new Devices(this.store, now);
    this.auth = new Auth(config, this.store, this.people, now, options.fetch);
    this.friends = new Friends(this.store, this.people, now);
    this.stars = new StarBook({ now, store: this.store, people: this.people });
    this.cosmetics = new Cosmetics({ now, store: this.store, people: this.people, stars: this.stars, folder: config.BANNER_FOLDER });
    this.pictures = new Pictures({
      now,
      folder: config.PICTURE_FOLDER,
      urlOf: (file) => new URL(PICTURES + file, config.PUBLIC_URL).href,
      usedIn: () => JSON.stringify([this.arenas, this.settings]),
    });
    this.results = new Results(this.people, this.store, this.stars, now);
    this.liveMatches = new LiveMatches(this.store, now);
    this.roster = new Roster(this.store, this.people);
    this.parties = new Parties({ now, newId, blocks: this.people.blocks, onChange: (ids, regrouped) => this.#partyChanged(ids, regrouped) });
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
      send: (command) => {
        this.moves.commanded(command);
        return client ? client.command(command) : Promise.reject(new Error('No ER:LC server key is set'));
      },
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
        for (const id of ids) this.#later(this.results.delayDecliner(id));
      },
      onForfeit: (match, fighter) => {
        if (match.friendly) return;
        // Giving up a 1v1 hurts nobody else. Leaving a match, or a team, does.
        if (match.mode === '1v1' && fighter.inGame && fighter.connected) return;
        this.#later(this.results.punishLeaver(fighter.playerId));
      },
      onStreetKill: (kill) => this.#streetKill(kill),
      onMatchKill: (kill, match) => this.#feed(kill, match),
      onAlert: (text, match) => this.alert(text, match?.id ?? null),
      onGaveWay: (match) => {
        for (const { playerId } of match.fighters) this.notify(playerId, { tone: 'info', title: 'Practice ended', body: 'Another match needed the arena.' });
      },
    });
    this.linkCodes = new LinkCodes({
      now,
      commands: this.commands,
      players: () => (this.poller?.latest && this.poller.silentFor(now()) < 60_000 ? this.poller.latest.players : null),
      refresh: () => this.#freshSnapshot(),
      isTaken: async (robloxId) => (await this.store.players.countDocuments({ 'roblox.id': robloxId }, { limit: 1 })) > 0,
      chat: () => this.#chatHeard,
    });
    this.files = new Files({
      now,
      store: this.store,
      people: this.people,
      settings: () => this.settings,
      presence: (id) => this.presence(id),
      onWaiting: (text, matchId) => {
        this.desk.post('report', 'report', { text });
        this.alert(text, matchId);
        this.#tellStaff('closeReport', text);
      },
    });
    this.clans = new Clans({
      now,
      store: this.store,
      people: this.people,
      stars: this.stars,
      off: (doc) => this.cosmetics.off(doc),
      presence: (id) => this.presence(id),
      wars: (clanId, viewerId) => this.clanWars.view(clanId, viewerId),
      onChange: (ids) => ids.forEach((id) => this.sendMe(id)),
    });
    this.clanWars = new ClanWars({
      now,
      store: this.store,
      people: this.people,
      clans: this.clans,
      check: (ids, askerId) => {
        if (!this.settings.queueOpen) throw new UserError('queue_closed', 'Matchmaking is closed right now.');
        for (const id of ids) this.#ready(id, askerId);
      },
      arrange: (match) => this.#arrangeAs('war', match),
      notify: (ids, title, body) => {
        for (const id of ids) this.notify(id, { tone: 'info', title, ...(body ? { body } : {}) });
      },
      onChange: (ids) => ids.forEach((id) => this.sockets.send(id, { t: 'clan' })),
      onError: (error) => this.log('A clan war could not go on', error),
    });
    this.bestWeek = new BestWeek({
      now,
      store: this.store,
      people: this.people,
      notify: (id, title) => this.notify(id, { tone: 'good', title }),
    });
    this.events = new Events({
      now,
      store: this.store,
      people: this.people,
      stars: this.stars,
      check: (ids) => ids.forEach((id) => this.#ready(id, null)),
      arrange: (match) => this.#arrangeAs('event', match),
      notify: (ids, title, body) => {
        for (const id of ids) this.notify(id, { tone: 'good', title, ...(body ? { body } : {}) });
      },
      alert: (text) => this.alert(text, null),
    });
    this.challenges = new Challenges({
      now,
      card: (id) => {
        const doc = this.people.cached(id);
        return doc?.roblox ? this.people.card(doc) : null;
      },
      blocks: this.people.blocks,
      check: (ids, askerId) => {
        if (!this.settings.queueOpen) throw new UserError('queue_closed', 'Matchmaking is closed right now.');
        if (!this.settings.challengesOpen) throw new UserError('challenges_closed', 'Challenges are closed right now.');
        this.#playable(['1v1']);
        for (const id of ids) this.#ready(id, askerId);
      },
      start: (from, to, practice) => this.#arrangeFriendly('1v1', [[from], [to]], { practice }),
      onChange: (id) => this.#sendChallenges(id),
    });
    this.privates = new PrivateMatches({
      now,
      arenas: (mode) => this.arenas.filter((a) => a.enabled && a.modes.includes(mode) && a.spawns.every((spawns) => spawns.length > 0)),
      blocks: this.people.blocks,
      member: (id) => {
        const doc = this.people.cached(id);
        return doc ? { ...this.people.card(doc), presence: this.presence(id) } : null;
      },
      callOff: (match) => this.director.callOff(match),
      onChange: (ids) => new Set(ids).forEach((id) => this.#sendPrivate(id)),
    });
    const tell = (player: PlayerRef, text: string): void => this.#answerChat(player, text, false);
    const isStaff = (robloxId: string): boolean => this.isStaffAccount(robloxId);
    this.desk = new Desk(() => this.settings, now);
    this.punishments = new Punishments({ now, store: this.store, playerId: (id) => this.#accounts.get(id)?.playerId ?? null });
    this.safeZones = new SafeZones({
      now,
      store: this.store,
      settings: () => this.settings,
      desk: this.desk,
      isStaff,
      isBusy: (robloxId) => {
        const playerId = this.#accounts.get(robloxId)?.playerId;
        return !!playerId && !!this.director.busyWith(playerId);
      },
      show: (robloxId, zone) => {
        const doc = this.people.cachedByRoblox(robloxId);
        if (doc) this.sockets.send(doc._id, { t: 'zone', zone }, 'overlay');
      },
      tell: (player, text) => {
        const doc = this.people.cachedByRoblox(player.id);
        // The overlay has a place of its own for it.
        if (!doc || !this.sockets.hasOverlay(doc._id)) tell(player, text);
      },
      punish: (player, action, reason) => this.#later(this.#punish(player, action, reason)),
    });
    this.care = new Care({
      now,
      commands: this.commands,
      settings: () => this.settings,
      isStaff,
      rolesOf: (robloxId) => {
        const account = this.#accounts.get(robloxId);
        return account === undefined ? null : account ? this.access.rolesOf(account.discordId) : this.access.connected ? [] : null;
      },
      teamBan: (robloxId, team) => this.punishments.isTeamBanned(robloxId, team),
    });
    this.team = new Team({
      now,
      store: this.store,
      people: this.people,
      access: this.access,
      settings: () => this.settings,
      desk: this.desk,
      inServer: (robloxId) => this.people.inServer(robloxId),
      tell,
      notify: (id, title) => this.notify(id, { tone: 'info', title }),
    });
    this.serverLog = new ServerLog({
      now,
      store: this.store,
      playerId: (robloxId) => this.people.cachedByRoblox(robloxId)?._id ?? null,
      onCall: (call) => this.#tellStaff('live', `${call.caller.name} asks for a moderator`),
      onLine: ({ kind, name, text }) => {
        if (kind === 'kill') this.desk.post('kill', 'kill', { who: name, victim: text });
        else if (kind === 'command') this.desk.post('command', 'command', { who: name, command: text });
        else if (kind === 'call') this.desk.post('call', 'call', { who: name, by: text });
        else this.desk.post('join', kind === 'join' ? 'join' : 'left', { who: name });
      },
      onChat: (player, text) => this.#later(this.chat.hear(player, text)),
    });
    this.watch = new Watch({
      now,
      store: this.store,
      files: this.files,
      find: async (robloxId) => {
        const doc = await this.#byRoblox(robloxId);
        return doc && this.files.name(doc);
      },
      alert: (text) => this.alert(text, null),
      excused: (robloxId) => this.#inMatch(robloxId),
    });
    this.moves = new Moves({
      now,
      // A Match teleports its Players all the time.
      excused: (robloxId) => this.isStaffAccount(robloxId) || this.#inMatch(robloxId),
      onImpossible: (player, times, minutes) => this.#later(this.#movedImpossibly(player, times, minutes)),
    });
    this.chat = new Chat({
      now,
      rank: (player, name) => this.#chatRank(player, name),
      queue: async (player, modes, ranked) => {
        const doc = await this.#chatPlayer(player);
        await this.#joinQueue(doc._id, modes.length > 0 ? modes : [...MODES], ranked);
        const { modes: joined } = this.director.queue.of(doc._id)!;
        return `Searching for ${ranked ? 'a ranked' : 'an unranked'} match: ${joined.join(', ')}.`;
      },
      leave: async (player) => {
        this.#leaveQueue((await this.#chatPlayer(player))._id);
        return 'You stopped searching.';
      },
      report: async (player, name, kind, text) => {
        const from = await this.#chatPlayer(player);
        const about = await this.#chatFind(name);
        await this.files.report(from, { playerId: about._id, matchId: null, kind, text, video: null }, 'game');
        return `Staff got your report about ${this.people.card(about).name}.`;
      },
      link: async (player, code) => {
        const { playerId, roblox } = this.linkCodes.typed(player, code);
        this.linked(await this.auth.link(playerId, await this.auth.named(roblox)));
        return 'Your Roblox account is linked to HARDPVP.';
      },
      shift: async (player, what) => {
        const doc = await this.#chatPlayer(player);
        if (what === 'break') return (await this.team.pause(doc)) ? 'Your break started.' : 'Welcome back. Your Shift goes on.';
        if (!this.team.shiftOf(doc._id)) {
          await this.team.start(doc);
          return 'Your Shift started. Type ;shift again to end it.';
        }
        const { workedMs } = await this.team.end(doc);
        return `Your Shift ended after ${Math.round(workedMs / 60_000)} minutes.`;
      },
      answer: (player, text, ok) => this.#answerChat(player, text, ok),
      onHeard: () => {
        if (this.#chatHeard) return;
        this.#chatHeard = true;
        this.log('ER:LC passes on messages that start with a semicolon');
        this.#later(this.store.saveChatSeen());
      },
      onError: (error) => this.log('A message from the game failed', error),
    });
    this.gate = new Gate({
      now,
      commands: this.commands,
      settings: () => this.settings,
      site: new URL(config.PUBLIC_URL).host,
      isStaff: (robloxId) => this.isStaffAccount(robloxId),
      hasApp: (robloxId) => {
        const doc = this.people.cachedByRoblox(robloxId);
        return (!!doc && this.sockets.hasOverlay(doc._id)) || this.linkCodes.isLinking(robloxId);
      },
      findBanned: async (robloxIds) => {
        const docs = await this.store.players
          .find({ 'roblox.id': { $in: robloxIds }, ban: { $ne: null } })
          .toArray();
        return [...docs.filter((doc) => this.people.isBanned(doc)).map((doc) => doc.roblox!.id), ...(await this.#meetBolos(robloxIds))];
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
    setRules(this.settings);
    await this.access.open();
    await this.#readStaff();
    this.#joinKey = await this.store.loadJoinKey();
    await this.fightRules.open();
    if (this.config.OWNER_DISCORD_IDS.length === 0) this.log('OWNER_DISCORD_IDS is empty, so nobody can hand out Staff Access');
    this.#chatHeard = await this.store.loadChatSeen();
    await Promise.all([this.people.open(), this.reloadArenas(), this.files.open(), this.clans.open(), this.bestWeek.open(), this.safeZones.open(), this.punishments.open(), this.team.open()]);
    await this.#restoreMatches();
    this.#timer = setInterval(() => this.tick(), 100);
  }

  /** Goes on with the Matches that ran when the backend stopped. */
  async #restoreMatches(): Promise<void> {
    const saved = await this.liveMatches.open();
    const running = new Set<string>();
    for (const { match, expired } of saved) {
      const ids = match.fighters.map((f) => f.playerId);
      const known = (await Promise.all(ids.map((id) => this.people.hold(id)))).every((doc) => doc !== null);
      if (!known) {
        this.#later(this.liveMatches.drop(match.id));
        continue;
      }
      for (const id of ids) this.#pinned.add(id);
      const restored = this.director.restore(match);
      if (expired) restored.void();
      else running.add(match.id);
    }
    await Promise.all([this.events.open(running), this.clanWars.open(running)]);
    if (saved.length > 0) this.log(`${running.size} of ${saved.length} matches go on after the restart`);
  }

  async close(): Promise<void> {
    if (this.#timer) clearInterval(this.#timer);
    // A result that is still being written is worth waiting for, and so is what follows from it.
    do {
      await Promise.allSettled([...this.#background]);
      await new Promise((resolve) => setImmediate(resolve));
    } while (this.#background.size > 0);
    this.#closed = true;
    await this.store.close();
  }

  tick(): void {
    const now = this.now();
    this.poller?.tick();
    this.director.tick();
    this.commands.tick();
    for (const match of this.#dirtyMatches) {
      this.#sendMatch(match);
      if (match.hostId !== null) this.privates.heard(match);
      const saving = this.liveMatches.note(match);
      if (saving) this.#later(saving);
    }
    this.#dirtyMatches.clear();
    if (now - this.#slowTickAt < 1_000) return;
    this.#slowTickAt = now;
    const beat = this.liveMatches.beat();
    if (beat) this.#later(beat);
    this.parties.tick();
    this.privates.tick();
    this.challenges.tick();
    this.clanWars.tick();
    const week = this.bestWeek.tick();
    if (week) this.#later(week);
    this.care.tick(this.poller && this.poller.silentFor(now) < 60_000 ? (this.poller.latest?.currentPlayers ?? 0) : 0);
    if (now - this.#minuteAt >= 60_000) {
      this.#minuteAt = now;
      this.safeZones.forget();
      this.#later(this.team.keepRoster());
    }
    this.#sendStatus();
    this.#updatePresence();
    this.#updateVoice();
    for (const id of this.#dirtyFriends) this.#later(this.#sendFriends(id));
    this.#dirtyFriends.clear();
  }

  #minuteAt = 0;

  /** What RockHard Bot should write and who should have which role. */
  async deskAnswer({ channels, got }: z.output<typeof deskQuestionSchema>): Promise<DeskAnswer> {
    this.desk.channels = channels;
    const known = this.poller?.latest && this.poller.silentFor(this.now()) < 60_000;
    // While ER:LC is silent nobody loses the role for being in the server.
    if (!known) return this.desk.answer(got, null);
    const here = [...this.#accounts.values()].flatMap((account) => account?.discordId ?? []);
    return this.desk.answer(got, await this.team.given(here));
  }

  /** Runs something nobody waits for, without letting a failure take the process down. */
  #closed = false;
  #later(work: Promise<unknown>): void {
    const guarded = work
      .catch((error: unknown) => this.log('Background work failed', error))
      .finally(() => this.#background.delete(guarded));
    this.#background.add(guarded);
  }

  // ------------------------------------------------------------ staff

  /** Is this Roblox account in the Game Server one of our staff? It counts with and without the app open. */
  isStaffAccount(robloxId: string): boolean {
    const discordId = this.#staffAccounts.get(robloxId);
    return discordId !== undefined && this.access.isStaff(discordId);
  }
  staffRoleOf(robloxId: string): StaffRole | null {
    const discordId = this.#staffAccounts.get(robloxId);
    return discordId === undefined ? null : this.access.roleOf(discordId);
  }
  /** After somebody became staff or stopped, and after staff linked or unlinked an account. */
  readStaff(): void {
    this.#later(this.#readStaff());
  }
  async #readStaff(): Promise<void> {
    const docs = await this.store.players
      .find({ 'discord.id': { $in: this.access.everyone }, roblox: { $ne: null } })
      .project<Pick<PlayerDoc, 'discord' | 'roblox'>>({ 'discord.id': 1, 'roblox.id': 1 })
      .toArray();
    this.#staffAccounts = new Map(docs.map((doc) => [doc.roblox!.id, doc.discord.id]));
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
    if (snapshot.joinKey !== this.#joinKey) {
      this.#joinKey = snapshot.joinKey;
      this.#later(this.store.saveJoinKey(snapshot.joinKey));
    }
    this.#noteArrivals(snapshot);
    this.#later(this.#learnAccounts(snapshot));
    this.director.onSnapshot(snapshot, kills);
    // After the Matches, which hear of the kills first: those are not decided by where people stand now.
    this.safeZones.onSnapshot(snapshot);
    this.gate.onSnapshot(snapshot);
    this.care.onSnapshot(snapshot);
    this.#later(this.team.onSnapshot(snapshot));
    this.#later(this.serverLog.onSnapshot(snapshot));
    if (kills.length > 0) this.#later(this.watch.kills(kills));
    this.watch.onSnapshot(snapshot);
    if (this.settings.antiCheat) this.moves.onSnapshot(snapshot);
    this.#noteSilentApps(snapshot);
    this.#dropAbsentFromQueue();
    this.#updatePresence();
    this.#updateVoice();
  }

  #inMatch(robloxId: string): boolean {
    const doc = this.people.cachedByRoblox(robloxId);
    return !!doc && this.director.busyWith(doc._id) !== null;
  }

  /** The app asks every minute what to look for. One that is open and never does was changed. */
  #noteSilentApps({ players }: Snapshot): void {
    const now = this.now();
    const expected = new Set<string>();
    for (const { id } of players) {
      const doc = this.people.cachedByRoblox(id);
      if (doc && this.sockets.hasOverlay(doc._id) && this.programsFor(doc)) expected.add(doc._id);
    }
    for (const id of this.#asked.keys()) if (!expected.has(id)) this.#asked.delete(id);
    for (const id of expected) {
      const since = this.#asked.get(id);
      if (since === undefined) this.#asked.set(id, now);
      else if (now - since >= SILENT_MS) {
        this.#asked.set(id, now);
        this.#later(this.#caught(id, `silent:${id}:${Math.floor(now / DAY_MS)}`, `The app has not asked what to look for in ${SILENT_MS / 60_000} minutes. It may have been changed.`, true));
      }
    }
  }

  #noteArrivals({ players, currentPlayers }: Snapshot): void {
    // An empty list with Players in the server is a glitch, not everybody leaving.
    if (players.length === 0 && currentPlayers > 0) return;
    const here = new Set(players.map((p) => p.id));
    for (const id of this.#arrivals.keys()) if (!here.has(id)) this.#arrivals.delete(id);
    for (const id of here) if (!this.#arrivals.has(id)) this.#arrivals.set(id, this.now());
  }

  /** Who the people in the Game Server are, with or without the app open. null has no HARDPVP account. */
  readonly #accounts = new Map<string, { playerId: string; discordId: string } | null>();
  async #learnAccounts({ players }: Snapshot): Promise<void> {
    const here = new Set(players.map((p) => p.id));
    for (const id of this.#accounts.keys()) if (!here.has(id)) this.#accounts.delete(id);
    const unknown = [...here].filter((id) => !this.#accounts.has(id));
    if (unknown.length === 0) return;
    const docs = await this.store.players.find({ 'roblox.id': { $in: unknown } }).toArray();
    for (const id of unknown) this.#know(id, docs.find((doc) => doc.roblox!.id === id));
  }
  #know(robloxId: string, doc: PlayerDoc | undefined): void {
    this.#accounts.set(robloxId, doc ? { playerId: doc._id, discordId: doc.discord.id } : null);
  }

  /** What follows from something nobody on the Staff Team did. */
  async #punish(player: PlayerRef, action: 'kick' | 'ban', reason: string): Promise<void> {
    const doc = await this.#byRoblox(player.id);
    // A Game Ban needs a HARDPVP account. Without one a Bolo does the same.
    if (action === 'ban' && doc) return this.ban(doc, { hours: this.settings.zoneBanHours, reason, by: 'HARDPVP', byId: null, evidence: [] });
    if (action === 'ban') {
      if (this.punishments.boloOf(player.id)) return;
      await this.punishments.bolo(player, this.settings.zoneBanHours, { reason, by: 'HARDPVP' });
      return this.gate.ban(player.id);
    }
    this.kick(player, reason);
    await this.punishments.kicked(player, { reason, by: 'HARDPVP' });
  }
  kick(player: PlayerRef, reason: string): void {
    this.commands.add({ command: kickCommand(player.name, reason), label: `Kick ${player.name}`, priority: PRIORITY.kick });
  }
  async ban({ _id }: PlayerDoc, { hours, reason, by, byId, evidence }: { hours: number | null; reason: string; by: string; byId: string | null; evidence: string[] }): Promise<void> {
    const at = this.now();
    const ban = { until: hours === null ? null : at + hours * 3_600_000, reason, by, at };
    const doc = await this.people.update(_id, { $set: { ban } });
    await this.files.banned(_id, ban, byId, evidence);
    if (doc.roblox) this.gate.ban(doc.roblox.id);
    this.desk.post('punishment', 'ban', { who: this.people.card(doc).name, by, reason, until: ban.until === null ? '' : String(ban.until), evidence: evidence.join('\n') });
  }
  /** Which of these somebody is looking for. */
  async #meetBolos(robloxIds: readonly string[]): Promise<string[]> {
    const found = robloxIds.flatMap((id) => this.punishments.boloOf(id) ?? []);
    for (const { id, name, reason } of found) {
      if (!(await this.punishments.met(id))) continue;
      this.alert(`${name} was found by a Bolo: ${reason}`, null);
      this.desk.post('punishment', 'boloFound', { who: name, reason });
    }
    return found.map((bolo) => bolo.robloxId);
  }
  /** Somebody linked the account a Bolo is about, so it becomes a Game Ban that they can appeal. */
  async #boloToBan(doc: PlayerDoc): Promise<void> {
    const bolo = doc.roblox && this.punishments.boloOf(doc.roblox.id);
    if (!bolo) return;
    await this.punishments.undo(bolo.id, 'HARDPVP', 'It became a Game Ban');
    const hours = bolo.until === null ? null : (bolo.until - this.now()) / 3_600_000;
    await this.ban(doc, { hours, reason: bolo.reason, by: bolo.by, byId: null, evidence: bolo.evidence });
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
    const joinKey = this.#joinKey;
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
      searching: this.director.queue.counts(),
      queued: waiting.size,
      queueOpen: this.settings.queueOpen,
      updatedAt: latest?.receivedAt ?? 0,
    };
  }

  get links(): Links {
    const { PUBLIC_URL, DISCORD_INVITE_URL, BOT_PORT } = this.config;
    const website = PUBLIC_URL.replace(/\/$/, '');
    return { website, discord: this.settings.discordUrl || DISCORD_INVITE_URL || null, dashboard: BOT_PORT ? `${website}/dashboard` : null, discordApp: this.config.DISCORD_CLIENT_ID || null, chat: this.#chatHeard };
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

  /** Tells members of staff who have the app open. */
  #tellStaff(right: Right, title: string): void {
    for (const id of this.sockets.players) {
      const doc = this.people.cached(id);
      if (doc && this.people.can(doc, right)) this.notify(id, { tone: 'info', title });
    }
  }

  // ------------------------------------------------------------ what players type in the game

  /** ER:LC signed this. Its shape is not documented, so an unknown one is described in the log without what it says. */
  hearWebhook(body: string): void {
    let payload: unknown = null;
    try {
      payload = JSON.parse(body);
    } catch {
      return this.log('ER:LC sent something that is not JSON');
    }
    const messages = chatIn(payload);
    if (messages.length === 0) this.log(`ER:LC sent an event nobody uses: ${shapeOf(payload)}`);
    for (const { player, text } of messages.slice(0, 20)) this.#later(this.chat.hear(player, text));
  }

  async #byRoblox(robloxId: string): Promise<PlayerDoc | null> {
    return this.people.cachedByRoblox(robloxId) ?? (await this.store.players.findOne({ 'roblox.id': robloxId }));
  }
  async #chatPlayer(player: PlayerRef): Promise<PlayerDoc> {
    const doc = await this.#byRoblox(player.id);
    if (!doc) throw new UserError('no_roblox', 'Link this Roblox account in the HARDPVP app first.');
    return doc;
  }
  /** By the start of a name, looking first at who is in the server. */
  async #chatFind(name: string): Promise<PlayerDoc> {
    const start = name.toLowerCase().replace(/^@/, '');
    const here = this.poller?.latest?.players.filter((p) => p.name.toLowerCase().startsWith(start)) ?? [];
    const exact = here.find((p) => p.name.toLowerCase() === start) ?? (here.length === 1 ? here[0] : undefined);
    if (!exact && here.length > 1) throw new UserError('many_names', `More than one player starts with ${name}. Type the whole name.`);
    const doc = exact
      ? await this.#byRoblox(exact.id)
      : /^[a-z0-9_]{3,20}$/.test(start)
        ? await this.store.players.findOne({ 'roblox.username': { $regex: `^${start}$`, $options: 'i' } })
        : null;
    if (!doc) throw new UserError('no_player', `${exact?.name ?? name} does not play HARDPVP.`, 404);
    return doc;
  }
  async #chatRank(player: PlayerRef, name: string | null): Promise<string> {
    const doc = name ? await this.#chatFind(name) : await this.#chatPlayer(player);
    const [solo, team] = LADDERS.map((ladder) => this.people.rank(doc, ladder).label);
    return `${this.people.card(doc).name}: 1v1 ${solo}, teams ${team}.`;
  }
  /** In the app when it is open, so the one command line stays free. */
  #answerChat(player: PlayerRef, text: string, ok: boolean): void {
    const doc = this.people.cachedByRoblox(player.id);
    if (doc && this.sockets.hasOverlay(doc._id)) return this.notify(doc._id, { tone: ok ? 'good' : 'bad', title: text });
    this.commands.add({
      command: privateMessage(player.name, text),
      label: `Answer ${player.name}`,
      priority: PRIORITY.notice,
      retryable: false,
    });
  }

  // ------------------------------------------------------------ connections

  async connect(connection: Connection, doc: PlayerDoc): Promise<void> {
    const { playerId } = connection;
    const first = !this.sockets.online(playerId);
    await this.people.hold(playerId);
    if (first) {
      if (this.people.isStaff(doc)) this.readStaff();
      await this.friends.load(playerId);
      this.freshen(doc);
    }
    // They closed the app while it was loading.
    if (connection.closed) return this.disconnect(connection);
    this.sockets.add(connection);
    // An empty server is asked rarely. Someone opening the app is a reason to look now.
    this.poller?.hurry();
    this.parties.setAway(playerId, false);
    this.privates.setAway(playerId, false);
    if (connection.surface === 'overlay') this.director.matchOf(playerId)?.setConnected(playerId, true);
    const current = this.people.cached(playerId) ?? doc;
    connection.send({ t: 'hello', now: this.now(), me: this.people.me(current), voiceEnabled: this.#voice !== null, links: this.links, rules: publicRules(this.settings) });
    connection.send({ t: 'server', status: this.status() });
    this.#sendQueue(playerId);
    this.#sendParty(playerId);
    this.#sendChallenges(playerId);
    this.#sendPrivate(playerId);
    const match = this.director.matchOf(playerId);
    connection.send({ t: 'match', match: match ? this.#matchView(match, match.fighter(playerId)!.team) : null });
    if (connection.surface === 'overlay') {
      this.#plans.delete(playerId);
      this.#updateVoice();
    }
    connection.send({ t: 'zone', zone: current.roblox ? this.safeZones.of(current.roblox.id) : null });
    connection.send({ t: 'friends', friends: await this.friends.view(playerId, (id) => this.presence(id)) });
    this.#updatePresence();
  }

  disconnect(connection: Connection): void {
    if (this.#closed) return;
    const { playerId } = connection;
    connection.closed = true;
    this.sockets.remove(connection);
    if (!this.sockets.hasOverlay(playerId)) {
      this.director.matchOf(playerId)?.setConnected(playerId, false);
      this.#leaveQueue(playerId);
      this.challenges.forget(playerId);
      this.#plans.delete(playerId);
      this.#currentPlans.delete(playerId);
    }
    if (this.sockets.online(playerId)) return;
    this.parties.setAway(playerId, true);
    this.privates.setAway(playerId, true);
    this.#updatePresence();
    this.friends.forget(playerId);
    this.#presence.delete(playerId);
    this.#releaseIfUnused(playerId);
    this.#later(this.people.seen(playerId));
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
      for (const member of this.privates.of(id)?.members.keys() ?? []) this.#sendPrivate(member);
    }
  }

  /** Fetches new pictures in the background. Whoever looks next sees them. */
  freshen(doc: PlayerDoc): void {
    this.#later(this.auth.refreshLooks(doc).then((fresh) => fresh !== doc && this.sendMe(doc._id)));
  }
  /** Tells the player's windows about an account that was linked just now, and fetches its avatar. */
  linked(doc: PlayerDoc): void {
    if (this.people.isStaff(doc)) this.readStaff();
    if (doc.roblox && this.#accounts.has(doc.roblox.id)) this.#know(doc.roblox.id, doc);
    this.#later(this.#boloToBan(doc));
    this.sendMe(doc._id);
    this.freshen(doc);
  }
  /** A Player was written to, so their own app hears how they are now. Changes that come together make one message. */
  #changed(playerId: string): void {
    if (this.#unsent.has(playerId) || !this.sockets.online(playerId)) return;
    this.#unsent.add(playerId);
    queueMicrotask(() => {
      this.#unsent.delete(playerId);
      this.sendMe(playerId);
    });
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
      case 'match.rematch': {
        const old = match();
        if (!old.voteRematch(playerId)) return;
        const side = (team: 0 | 1) => old.team(team).map((f) => f.playerId);
        this.#arrangeFriendly(old.mode, [side(0), side(1)]);
        return;
      }
      case 'challenge.send': {
        await this.#mayAsk(playerId, message.playerId);
        this.challenges.send(playerId, message.playerId, message.practice);
        const from = this.people.cached(playerId)!;
        this.#notifyFrom(playerId, message.playerId, { tone: 'info', title: message.practice ? `${this.people.card(from).name} wants to practice with you` : `${this.people.card(from).name} challenges you to a 1v1` });
        return;
      }
      case 'challenge.accept':
        return this.challenges.accept(playerId, message.playerId);
      case 'challenge.decline':
        return this.challenges.decline(playerId, message.playerId);
      case 'challenge.cancel':
        return this.challenges.cancel(playerId);
      case 'match.close': {
        this.director.matchOf(playerId)?.close(playerId);
        this.sockets.send(playerId, { t: 'match', match: null });
        return;
      }
      case 'party.invite': {
        await this.#mayInvite(playerId, message.playerId);
        this.parties.invite(playerId, message.playerId);
        const from = this.people.cached(playerId)!;
        this.#notifyFrom(playerId, message.playerId, { tone: 'info', title: `${this.people.card(from).name} invited you to a party` });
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
      case 'private.open':
        this.#mayEnter(playerId);
        this.#leaveQueue(playerId);
        return this.privates.open(playerId, message.mode);
      case 'private.join':
        this.#mayEnter(playerId);
        this.privates.join(playerId, message.code);
        return this.#leaveQueue(playerId);
      case 'private.decline':
        return this.privates.decline(playerId, message.code);
      case 'private.invite': {
        await this.#mayInvite(playerId, message.playerId);
        this.privates.invite(playerId, message.playerId);
        const from = this.people.cached(playerId)!;
        this.#notifyFrom(playerId, message.playerId, { tone: 'info', title: `${this.people.card(from).name} invited you to a private match` });
        return;
      }
      case 'private.kick':
        return this.privates.kick(playerId, message.playerId);
      case 'private.leave':
        return this.privates.leave(playerId);
      case 'private.team':
        return this.privates.pick(playerId, message.team);
      case 'private.set':
        return this.privates.set(playerId, message);
      case 'private.start':
        return this.#startPrivate(playerId);
      case 'private.run':
        return this.#runPrivate(playerId, message.what);
      case 'friend.add': {
        await this.#mayAsk(playerId, message.playerId);
        this.#friendsChanged(await this.friends.add(playerId, message.playerId));
        const from = this.people.cached(playerId)!;
        this.#notifyFrom(playerId, message.playerId, { tone: 'info', title: `Friend request from ${this.people.card(from).name}` });
        return;
      }
      case 'friend.accept':
        return this.#friendsChanged(await this.friends.accept(playerId, message.playerId));
      case 'friend.remove':
        return this.#friendsChanged(await this.friends.remove(playerId, message.playerId));
      case 'player.block':
        return this.#block(playerId, message.playerId, message.on);
    }
  }

  async #block(playerId: string, target: string, on: boolean): Promise<void> {
    await this.people.block(playerId, target, on);
    // A friend can see when somebody is online, so this ends that too. A waiting request goes with it.
    if (on) this.#friendsChanged(await this.friends.remove(playerId, target));
    else this.#friendsChanged([playerId]);
    this.#sendChallenges(playerId);
    this.#sendParty(playerId);
    this.#sendPrivate(playerId);
    this.#updateVoice();
  }
  async #mayInvite(playerId: string, target: string): Promise<void> {
    await this.#mayAsk(playerId, target);
    if (!this.sockets.online(target)) throw new UserError('offline', 'They are not online.');
    if (!this.people.cached(target)?.roblox) throw new UserError('no_roblox', 'They have not linked Roblox yet.');
  }
  async #mayAsk(playerId: string, target: string): Promise<void> {
    if (!this.people.blocks(playerId, target)) return;
    const { name } = this.people.card(await this.people.must(target));
    throw new UserError('blocked', `You blocked ${name}. Unblock them first.`);
  }
  /** Something one Player asks another. Somebody who blocked them hears nothing. */
  #notifyFrom(from: string, to: string, notice: Omit<Notice, 'id'>): void {
    if (!this.people.blocks(to, from)) this.notify(to, notice);
  }

  // ------------------------------------------------------------ queue and party

  /** Somebody who can be put in a Match right now. `askerId` is who reads the message if not. */
  #ready(id: string, askerId: string | null): PlayerDoc {
    const doc = this.people.cached(id);
    const you = id === askerId;
    const who = (doc && this.people.card(doc).name) || 'Someone';
    // Someone whose app is closed is not in memory, which is not the same as not having linked.
    if (doc && !doc.roblox) throw new UserError('no_roblox', you ? 'You still need to link Roblox.' : `${who} still needs to link Roblox.`);
    if (doc && this.people.isBanned(doc)) throw new UserError('banned', you ? 'You are banned.' : `${who} is banned.`);
    if (this.director.busyWith(id) || this.director.awaits(id)) throw new UserError('in_match', you ? 'You are still in a match.' : `${who} is still in a match.`);
    if (!doc || !this.sockets.hasOverlay(id) || !this.inGame(doc)) {
      throw new UserError('not_in_server', you ? 'You are not in the HARDPVP server.' : `${who} is not in the HARDPVP server.`);
    }
    if (this.fightRules.due(doc)) {
      throw new UserError('rules_due', you ? 'Read and accept the fight rules on the Play page first.' : `${who} still has to accept the fight rules.`);
    }
    if (this.settings.antiCheat && this.people.legalDue(doc)) {
      throw new UserError('legal_due', you ? 'Accept the terms and the privacy policy in the HARDPVP window first.' : `${who} still has to accept the terms.`);
    }
    return doc;
  }
  #playable(modes: readonly Mode[]): Mode[] {
    const playable = modes.filter((mode) => this.arenas.some((a) => a.enabled && a.modes.includes(mode)));
    if (playable.length === 0) throw new UserError('no_arena', 'There is no map ready for that mode yet.');
    return playable;
  }
  #arrangeFriendly(mode: Mode, teams: [string[], string[]], more: Omit<Partial<Arranged>, 'mode' | 'teams' | 'friendly'> = {}): Arranged {
    const match: Arranged = {
      ...more,
      mode,
      friendly: true,
      teams,
      onDropped: (declined) => {
        more.onDropped?.(declined);
        const names = declined.flatMap((id) => {
          const doc = this.people.cached(id);
          return doc ? [this.people.card(doc).name] : [];
        });
        const asked = new Set([...teams.flat(), ...(more.hostId ? [more.hostId] : [])]);
        for (const id of asked) this.notify(id, { tone: 'info', title: 'The match did not start', body: whyDropped(names) });
      },
    };
    this.director.arrange(match);
    return match;
  }

  #mayEnter(playerId: string): void {
    if (!this.settings.privateOpen) throw new UserError('private_closed', 'Private matches are closed right now.');
    const doc = this.people.cached(playerId);
    if (!doc?.roblox) throw new UserError('no_roblox', 'You still need to link Roblox.');
    if (this.people.isBanned(doc)) throw new UserError('banned', 'You are banned.');
    if (this.director.busyWith(playerId)) throw new UserError('in_match', 'You are still in a match.');
  }
  #startPrivate(playerId: string): void {
    if (!this.settings.queueOpen) throw new UserError('queue_closed', 'Matchmaking is closed right now.');
    if (!this.settings.privateOpen) throw new UserError('private_closed', 'Private matches are closed right now.');
    const { room, arena, teams } = this.privates.ready(playerId);
    for (const id of teams.flat()) this.#ready(id, playerId);
    const match = this.#arrangeFriendly(room.mode, teams, {
      arenaId: arena.id,
      roundsToWin: room.roundsToWin,
      hostId: playerId,
      onStart: (started) => this.privates.started(room, started),
      onDropped: () => this.privates.dropped(room),
    });
    this.privates.starting(room, match);
  }
  #runPrivate(playerId: string, what: Extract<ClientMessage, { t: 'private.run' }>['what']): void {
    // Not through the room, which is gone after a restart while the Match goes on.
    const match = this.director.liveMatches.find((m) => m.hostId === playerId);
    if (!match) throw new UserError('private_none', 'You are not running a private match.');
    if (what === 'replay') match.replayRound();
    else if (what === 'team1') match.awardRound(0);
    else if (what === 'team2') match.awardRound(1);
    else if (what === 'pause') match.pause();
    else if (what === 'resume') match.resume();
    else match.void();
  }
  #sendPrivate(playerId: string): void {
    this.sockets.send(playerId, { t: 'private', room: this.privates.view(playerId), invites: this.privates.invitesFor(playerId) });
  }
  #sendChallenges(playerId: string): void {
    this.sockets.send(playerId, { t: 'challenges', ...this.challenges.view(playerId) });
  }

  async #joinQueue(playerId: string, modes: Parameters<Director['queue']['join']>[0]['modes'], ranked: boolean): Promise<void> {
    const met = await this.people.metLately(this.parties.of(playerId)?.members ?? [playerId]);
    const party = this.parties.of(playerId);
    const ids = party ? party.members : [playerId];
    if (party && party.leaderId !== playerId) throw new UserError('party_leader', 'Only the party leader can start a search.');
    if (!this.settings.queueOpen) throw new UserError('queue_closed', 'Matchmaking is closed right now.');
    if (ranked && !this.settings.rankedOpen) throw new UserError('ranked_closed', 'Ranked matches are closed right now.');
    const fitting = modes.filter((mode) => Number(mode[0]) >= ids.length);
    if (fitting.length === 0) throw new UserError('party_big', `Your party of ${ids.length} does not fit in ${modes.join(' or ')}.`);
    const docs = ids.map((id) => {
      const doc = this.#ready(id, playerId);
      if (doc.penalty.until > this.now()) {
        const minutes = Math.ceil((doc.penalty.until - this.now()) / 60_000);
        const who = this.people.card(doc).name;
        throw new UserError(
          'cooldown',
          id === playerId
            ? `You can search again in ${minutes} minute${minutes === 1 ? '' : 's'}.`
            : `${who} can search again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
        );
      }
      return doc;
    });
    const hidden = docs.find((d) => this.privates.of(d._id));
    if (hidden) {
      const { name } = this.people.card(hidden);
      throw new UserError('in_private', hidden._id === playerId ? 'Leave the private match first.' : `${name} is in a private match.`);
    }
    const playable = this.#playable(fitting);
    for (const id of ids) this.director.queue.leave(id);
    const ratings = (ladder: Ladder) => docs.map((d) => (d.ladders[ladder].skill ?? NEW_SKILL).rating);
    this.director.queue.join({
      id: randomUUID(),
      playerIds: [...ids],
      ratings: { solo: ratings('solo'), team: ratings('team') },
      met,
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

  /** What everybody may see of the running Matches: no positions, and nothing before all have accepted. */
  live(): LiveMatch[] {
    return this.director.liveMatches
      .filter((m) => m.phase !== 'accept')
      .sort((a, b) => a.startedAt - b.startedAt)
      .map((m) => ({
        id: m.id,
        mode: m.mode,
        kind: this.#kindOf(m),
        phase: m.phase,
        round: m.round,
        score: [...m.score],
        roundsToWin: m.roundsToWin,
        liveSince: m.liveSince,
        arenaName: m.arena?.name ?? null,
        startedAt: m.startedAt,
        players: m.fighters.map(({ card, team, alive, forfeited, kills, deaths }) => ({ ...card, team, alive, forfeited, kills, deaths })),
      }));
  }
  #kindOf(match: Match): MatchKind {
    if (match.ranked) return 'ranked';
    if (match.practice) return 'practice';
    if (match.hostId !== null) return 'private';
    if (match.friendly) return 'friendly';
    // The services forget a Match as soon as it has a winner, but its result is still on the screen.
    const known = this.#arranged.get(match) ?? (this.events.holds(match.id) ? 'event' : this.clanWars.holds(match.id) ? 'war' : null);
    if (known) this.#arranged.set(match, known);
    return known ?? 'casual';
  }

  #arrangeAs(kind: 'event' | 'war', match: Arranged): void {
    this.director.arrange({
      ...match,
      onStart: (started) => {
        this.#arranged.set(started, kind);
        match.onStart?.(started);
      },
    });
  }

  #matchView(match: Match, team: TeamIndex): MatchView {
    return { ...match.view(team), kind: this.#kindOf(match) };
  }

  #sendMatch(match: Match): void {
    for (const fighter of match.fighters) {
      if (this.director.matchOf(fighter.playerId) === match) {
        this.sockets.send(fighter.playerId, { t: 'match', match: this.#matchView(match, fighter.team) });
      } else if (match.phase === 'cancelled' || fighter.forfeited) {
        this.sockets.send(fighter.playerId, { t: 'match', match: null });
      }
    }
  }

  #finished(match: Match, winner: 0 | 1 | null, reason: 'score' | 'forfeit' | 'admin' | 'void'): void {
    match.result = this.results.settle(match, winner, reason);
    if (winner !== null) this.#later(Promise.all([this.events.finished(match.id, winner, [...match.score]), this.clanWars.finished(match.id, winner)]));
    this.#later(
      this.results.save(match, match.result).then(async (doc) => {
        match.fighters.forEach((f) => this.sendMe(f.playerId));
        await this.liveMatches.drop(match.id);
        if (doc) await Promise.all([this.clans.matchSaved(doc), this.watch.match(doc)]);
      }),
    );
  }

  #matchGone(match: Match): void {
    this.events.gone(match.id);
    this.clanWars.gone(match.id);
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
    // It is against the rules there, so it is nothing to be proud of.
    if (this.safeZones.onKill(kill)) return;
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
    for (const [id, everyone] of this.#planner.plan(listeners, this.settings)) {
      const plan = { ...everyone, peers: everyone.peers.filter((p) => !this.people.blocks(id, p.id)) };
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
    this.arenas = docs.map(({ _id, ...rest }) => ({ id: _id, ...rest, boundary: rest.boundary ?? null, apart: rest.apart ?? false }));
    this.#later(this.pictures.tidy());
  }
  /** Everything Players have is worth a quarter from now on, and prices and earnings start from the new ones. */
  async startNewStars(): Promise<number> {
    if (!this.store.oldStars) throw new UserError('old_stars_done', 'That was done already.', 409);
    if (this.director.matches.size > 0) throw new UserError('matches_running', 'Wait until no match is running.', 409);
    const players = await this.store.convertStars(this.now());
    await this.people.reread();
    const fresh = defaultSettings();
    await this.changeSettings(Object.fromEntries(STAR_RESET.map((key) => [key, fresh[key]])));
    await this.store.newStarsDone(this.now());
    return players;
  }
  async acceptFightRules(playerId: string, version: number): Promise<void> {
    this.fightRules.check(version);
    await this.people.update(playerId, { $set: { rulesAccepted: version } });
  }
  /** A Match that is running or being searched for goes on. The new rules are asked for before the next one. */
  async saveFightRules(input: Parameters<FightRulesBook['save']>[0]): Promise<void> {
    await this.fightRules.save(input);
    this.sockets.players.forEach((id) => this.sendMe(id));
  }

  async acceptLegal(playerId: string, version: number): Promise<void> {
    if (version !== LEGAL_VERSION) throw new UserError('legal_changed', 'The terms changed just now. Update the app and read them again.', 409);
    await this.people.update(playerId, { $set: { legalAccepted: version } });
  }

  /** What the app looks for on this Player's computer. null means it does not look, which is so until they accepted the privacy policy. */
  programsFor(doc: PlayerDoc): Program[] | null {
    return this.settings.antiCheat && !this.people.legalDue(doc) ? this.settings.programs : null;
  }
  /** The same for the app itself, which has to keep asking. */
  programsAsked(doc: PlayerDoc): Program[] | null {
    this.#asked.set(doc._id, this.now());
    return this.programsFor(doc);
  }
  /** Clicks no hand can make. What the app calls so was never tried on many mice, so only owners decide whether it bans. */
  async clicksFound(doc: PlayerDoc, { clicks, perSecond, software }: Clicking): Promise<void> {
    if (!this.programsFor(doc)) return;
    const text = software
      ? `A program clicked for them: ${clicks} clicks, up to ${perSecond} a second.`
      : `Their mouse clicked like a machine: ${clicks} clicks, up to ${perSecond} a second.`;
    // One ban at most. After staff lifted it there are only Reports, one a day.
    const once = `clicks:${doc._id}`;
    if (this.settings.clickBan && !(await this.files.known(once))) await this.#caught(doc._id, once, text, false);
    else await this.#caught(doc._id, `${once}:${Math.floor(this.now() / DAY_MS)}`, text, true);
  }
  async programsFound(doc: PlayerDoc, found: Found[]): Promise<void> {
    if (!this.programsFor(doc)) return;
    // What runs is the stronger proof, and only the first Report about a program is kept.
    for (const { program, file, running, before, hash } of [...found].sort((a, b) => Number(b.running) - Number(a.running) || Number(a.before) - Number(b.before))) {
      const known = this.settings.programs.find((p) => p.name === program);
      if (!known && program !== INJECTOR) continue;
      const proof = hash ? `${file} (SHA-256 ${hash})` : file;
      const text = running
        ? `${program} was running on their computer: ${proof}`
        : before
          ? `${program} was opened on their computer before, and may be gone: ${proof}`
          : `${program} is on their computer: ${proof}`;
      // The trace of a program is no reason for a ban, and must not keep the program itself from being one.
      await this.#caught(doc._id, `program:${doc._id}:${program}${before ? ':before' : ''}`, text, before || (known?.reportOnly ?? false));
    }
  }
  async #movedImpossibly(player: PlayerRef, times: number, minutes: number): Promise<void> {
    const text = `${times} moves faster than any car in ${minutes} minutes.`;
    const doc = await this.#byRoblox(player.id);
    if (doc) await this.#caught(doc._id, `moves:${doc._id}:${Math.floor(this.now() / DAY_MS)}`, text, false);
    else this.alert(`${player.name}: ${text}`, null);
  }
  /** A Game Ban for good, and a Report so that staff look at it. Once they lifted it, the same finding never bans again. */
  async #caught(playerId: string, key: string, text: string, reportOnly: boolean): Promise<void> {
    const doc = await this.people.must(playerId);
    if (this.people.isBanned(doc) || (await this.files.known(key))) return;
    // Staff are punished only by owners.
    if (!reportOnly && !this.people.isStaff(doc)) await this.ban(doc, { hours: null, reason: 'Cheating', by: 'HARDPVP', byId: null, evidence: [] });
    await this.files.suspect(key, 'cheating', text, [this.files.name(doc)], null);
  }

  /** The app says which computer it runs on. A Game Ban on the same one is worth a look, and never more than that. */
  async deviceSeen(doc: PlayerDoc, code: string): Promise<void> {
    await this.#devices.seen(doc._id, code);
    if (this.people.isBanned(doc)) return;
    for (const banned of await this.#devices.bannedOn(code, doc._id)) {
      await this.files.suspect(
        `second:${banned._id}:${banned.ban!.at}:${doc._id}`,
        'rules',
        'This player uses a computer that a banned player used. It can be a second account, or somebody from the same home.',
        [this.files.name(doc), this.files.name(banned)],
        null,
      );
    }
  }

  async changeSettings(patch: Partial<Settings>): Promise<Settings> {
    const next = settingsSchema.parse({ ...this.settings, ...patch });
    if (next.voiceLeaveDistance < next.voiceEnterDistance) {
      throw new UserError('voice_distance', 'Voice has to end farther away than it starts.');
    }
    checkStarSettings(next);
    if (this.store.oldStars && next.shopOpen) throw new UserError('old_stars', 'Start the new Hard Stars first.');
    await this.store.saveSettings(next);
    this.settings = next;
    setRules(next);
    await this.people.rulesChanged();
    this.sockets.broadcast({ t: 'rules', links: this.links, rules: publicRules(next) });
    this.sockets.players.forEach((id) => this.sendMe(id));
    if (!next.queueOpen) {
      for (const entry of [...this.director.queue.entries]) this.#leaveQueue(entry.playerIds[0]!);
    }
    return next;
  }
}

/** The names of the fields, never what is in them. */
function shapeOf(value: unknown, depth = 0): string {
  if (Array.isArray(value)) return `[${value.length > 0 ? shapeOf(value[0], depth + 1) : ''}]`;
  if (typeof value !== 'object' || value === null) return typeof value;
  if (depth > 3) return '{}';
  return `{${Object.entries(value).slice(0, 20).map(([k, v]) => `${k.slice(0, 30)}: ${shapeOf(v, depth + 1)}`).join(', ')}}`;
}

/**
 * A stand-in for an ER:LC private server: players that move, fight, die and respawn, a kill log,
 * and the same command limit. It copies what the API documents and guesses the rest on purpose
 * in the unhelpful direction, such as late positions and no log entry for a fall.
 */
export interface SimPlayer {
  id: string;
  name: string;
  team: string;
  x: number;
  y: number;
  z: number;
  health: number;
  deadUntil: number | null;
}

export interface SimOptions {
  now?: () => number;
  /** Shortest time between two commands. */
  commandEveryMs?: number;
  respawnMs?: number;
  /** How stale reported positions are. */
  positionLagMs?: number;
  /** Whether one command may name several players. */
  multiTarget?: boolean;
  mapSize?: number;
  readsPerWindow?: number;
  readWindowMs?: number;
}

export interface SimCommand {
  at: number;
  command: string;
  ok: boolean;
}

const HOSPITAL = { x: 2711, z: 3322 };
const SPAWN = { x: 1560, z: 3847 };

export class SimWorld {
  readonly players = new Map<string, SimPlayer>();
  readonly commands: SimCommand[] = [];
  /** Private messages, by the name of the player who got them. */
  readonly messages = new Map<string, string[]>();
  readonly options: Required<SimOptions>;
  owner = { id: '1', name: 'HardOwner' };
  admins: Record<string, string> = {};
  mods: Record<string, string> = {};
  helpers: Record<string, string> = {};
  /** An empty server that ER:LC has shut down. */
  offline = false;
  joinLogs: { Join: boolean; Timestamp: number; Player: string }[] = [];
  commandLogs: { Player: string; Timestamp: number; Command: string }[] = [];
  /** What is driven, by the username of the owner. */
  vehicles: { Name: string; Owner: string }[] = [];
  modCalls: { Caller: string; Moderator: string | null; Timestamp: number }[] = [];
  #kills: { Killed: string; Killer: string; Timestamp: number }[] = [];
  #positions: { at: number; places: Map<string, { x: number; z: number }> }[] = [];
  #lastCommandAt = Number.NEGATIVE_INFINITY;
  #reads: number[] = [];

  constructor(options: SimOptions = {}) {
    this.options = {
      now: Date.now,
      commandEveryMs: 5_000,
      respawnMs: 6_000,
      positionLagMs: 1_500,
      multiTarget: true,
      mapSize: 5355,
      readsPerWindow: 35,
      readWindowMs: 10_000,
      ...options,
    };
  }

  join(id: string, name: string): SimPlayer {
    const player: SimPlayer = {
      id,
      name,
      team: 'Civilian',
      x: SPAWN.x + this.players.size * 3,
      y: 5,
      z: SPAWN.z,
      health: 100,
      deadUntil: null,
    };
    this.players.set(id, player);
    this.#logJoin(player, true);
    return player;
  }

  leave(id: string): void {
    const player = this.players.get(id);
    if (player) this.#logJoin(player, false);
    this.players.delete(id);
  }
  #logJoin(player: SimPlayer, joined: boolean): void {
    this.joinLogs.unshift({ Join: joined, Timestamp: this.#seconds(), Player: `${player.name}:${player.id}` });
    this.joinLogs.length = Math.min(this.joinLogs.length, 100);
  }
  #seconds(): number {
    return Math.floor(this.options.now() / 1000);
  }

  /** A command somebody typed in the game. */
  type(id: string, command: string): void {
    const player = this.players.get(id)!;
    this.commandLogs.unshift({ Player: `${player.name}:${id}`, Timestamp: this.#seconds(), Command: command });
  }
  callMod(id: string): void {
    this.modCalls.unshift({ Caller: `${this.players.get(id)!.name}:${id}`, Moderator: null, Timestamp: this.#seconds() });
  }
  answerCall(id: string): void {
    this.modCalls[0]!.Moderator = `${this.players.get(id)!.name}:${id}`;
  }

  isAlive(id: string): boolean {
    this.advance();
    const player = this.players.get(id);
    return !!player && player.deadUntil === null;
  }

  move(id: string, x: number, z: number): void {
    const player = this.players.get(id);
    if (player && player.deadUntil === null) Object.assign(player, { x, z });
  }

  hurt(id: string, amount: number): void {
    const player = this.players.get(id);
    if (player && player.deadUntil === null) player.health = Math.max(1, player.health - amount);
  }

  /** Returns false when either player is not alive in the server. */
  kill(killerId: string, victimId: string): boolean {
    this.advance();
    const killer = this.players.get(killerId);
    const victim = this.players.get(victimId);
    if (!killer || !victim || victim.deadUntil !== null || killer.deadUntil !== null) return false;
    this.#logKill(killer, victim);
    this.#die(victim);
    return true;
  }

  /** Both shots land in the same second. */
  trade(a: string, b: string): void {
    const first = this.players.get(a)!;
    const second = this.players.get(b)!;
    this.#logKill(first, second);
    this.#logKill(second, first);
    this.#die(first);
    this.#die(second);
  }

  /** A death ER:LC does not write down. */
  fall(id: string): void {
    const player = this.players.get(id);
    if (player && player.deadUntil === null) this.#die(player);
  }

  #logKill(killer: SimPlayer, victim: SimPlayer): void {
    this.#kills.unshift({
      Killer: `${killer.name}:${killer.id}`,
      Killed: `${victim.name}:${victim.id}`,
      Timestamp: Math.floor(this.options.now() / 1000),
    });
    this.#kills.length = Math.min(this.#kills.length, 100);
  }

  #die(player: SimPlayer): void {
    player.health = 0;
    player.deadUntil = this.options.now() + this.options.respawnMs;
  }

  advance(): void {
    const now = this.options.now();
    for (const player of this.players.values()) {
      if (player.deadUntil !== null && now >= player.deadUntil) {
        player.deadUntil = null;
        player.health = 100;
        player.x = HOSPITAL.x;
        player.z = HOSPITAL.z;
      }
    }
    const last = this.#positions.at(-1);
    if (!last || now - last.at >= 250) {
      const places = new Map([...this.players.values()].map((p) => [p.id, { x: p.x, z: p.z }]));
      this.#positions.push({ at: now, places });
      while (this.#positions.length > 200) this.#positions.shift();
    }
  }

  #reported(player: SimPlayer): { x: number; z: number } {
    const wanted = this.options.now() - this.options.positionLagMs;
    for (let i = this.#positions.length - 1; i >= 0; i--) {
      const entry = this.#positions[i]!;
      const place = entry.places.get(player.id);
      if (entry.at <= wanted && place) return place;
    }
    return { x: player.x, z: player.z };
  }

  handle(method: string, path: string, body: string): { status: number; headers: Record<string, string>; body: unknown } {
    this.advance();
    const now = this.options.now();
    const url = new URL(path, 'http://sim');
    if (method === 'GET' && url.pathname === '/v2/server') {
      const { readsPerWindow, readWindowMs } = this.options;
      const windowStart = Math.floor(now / readWindowMs) * readWindowMs;
      this.#reads = this.#reads.filter((at) => at >= windowStart);
      const resetAt = Math.ceil((windowStart + readWindowMs) / 1000);
      const rate = (remaining: number) => ({
        'x-ratelimit-bucket': 'unauthenticated-server',
        'x-ratelimit-limit': String(readsPerWindow),
        'x-ratelimit-remaining': String(remaining),
        'x-ratelimit-reset': String(resetAt),
      });
      if (this.#reads.length >= readsPerWindow) {
        const wait = Math.max(1, resetAt - Math.floor(now / 1000));
        return {
          status: 429,
          headers: { ...rate(0), 'retry-after': String(wait) },
          body: { code: 4001, message: 'You are being rate limited', retry_after: wait },
        };
      }
      this.#reads.push(now);
      if (this.offline) {
        return { status: 422, headers: rate(readsPerWindow - this.#reads.length), body: { code: 3002, message: 'The private server is currently offline.' } };
      }
      return { status: 200, headers: rate(readsPerWindow - this.#reads.length), body: this.#describe(url) };
    }
    if (method === 'POST' && url.pathname === '/v2/server/command') {
      let command = '';
      try {
        command = String(JSON.parse(body).command ?? '');
      } catch {
        return { status: 400, headers: {}, body: { code: 3001, message: 'Missing command in request body' } };
      }
      return this.#command(command);
    }
    return { status: 404, headers: {}, body: { message: 'Not found' } };
  }

  #describe(url: URL): unknown {
    const wants = (name: string) => url.searchParams.get(name) === 'true';
    const { owner } = this;
    const body: Record<string, unknown> = {
      Name: 'HARDPVP',
      OwnerId: Number(owner.id),
      CoOwnerIds: [],
      CurrentPlayers: this.players.size,
      MaxPlayers: 60,
      JoinKey: 'HARDPVP',
      AccVerifiedReq: 'Disabled',
      TeamBalance: false,
    };
    if (wants('Players')) {
      body.Players = [...this.players.values()].map((p) => {
        const place = this.#reported(p);
        const permission =
          p.id === owner.id ? 'Server Owner' : this.admins[p.id] ? 'Server Administrator' : 'Normal';
        return {
          Player: `${p.name}:${p.id}`,
          Team: p.team,
          Callsign: null,
          Permission: permission,
          WantedStars: 0,
          Location: {
            LocationX: place.x,
            LocationZ: place.z,
            PostalCode: '218',
            StreetName: 'Park Street',
            BuildingNumber: '2083',
          },
        };
      });
    }
    if (wants('KillLogs')) body.KillLogs = [...this.#kills];
    if (wants('JoinLogs')) body.JoinLogs = [...this.joinLogs];
    if (wants('CommandLogs')) body.CommandLogs = [...this.commandLogs];
    if (wants('ModCalls')) body.ModCalls = this.modCalls.map((c) => ({ ...c }));
    if (wants('Vehicles')) body.Vehicles = this.vehicles.map((v) => ({ ...v }));
    if (wants('Queue')) body.Queue = [];
    if (wants('Staff')) body.Staff = { Admins: this.admins, Mods: this.mods, Helpers: this.helpers };
    return body;
  }

  #command(command: string): { status: number; headers: Record<string, string>; body: unknown } {
    const now = this.options.now();
    const since = now - this.#lastCommandAt;
    if (since < this.options.commandEveryMs) {
      this.commands.push({ at: now, command, ok: false });
      const wait = Math.ceil((this.options.commandEveryMs - since) / 1000);
      return {
        status: 429,
        headers: { 'retry-after': String(wait), 'x-ratelimit-bucket': 'command' },
        body: { code: 4001, message: 'You are being rate limited', retry_after: wait },
      };
    }
    if (this.offline || this.players.size === 0) {
      return { status: 422, headers: {}, body: { message: 'The private server is currently offline.' } };
    }
    this.#lastCommandAt = now;
    this.commands.push({ at: now, command, ok: true });
    this.#run(command);
    return { status: 200, headers: {}, body: { message: 'Success' } };
  }

  #targets(list: string): SimPlayer[] {
    const wanted = list.split(',').map((name) => name.trim().toLowerCase());
    // Without multi-target support ER:LC would look for one player whose name contains commas.
    if (wanted.length > 1 && !this.options.multiTarget) return [];
    return [...this.players.values()].filter((p) => wanted.includes(p.name.toLowerCase()));
  }

  #run(command: string): void {
    const [verb, who = '', where = ''] = command.split(' ');
    const targets = this.#targets(who);
    if (verb === ':pm') {
      const text = command.slice(`${verb} ${who} `.length);
      for (const p of targets) this.messages.set(p.name, [...(this.messages.get(p.name) ?? []), text]);
    }
    if (verb === ':refresh') for (const p of targets) if (p.deadUntil === null) p.health = 100;
    if (verb === ':kick') for (const p of targets) this.leave(p.id);
    if (verb === ':tpc') {
      const n = where.split(',').map(Number);
      const { mapSize } = this.options;
      for (const p of targets) {
        if (p.deadUntil !== null) continue;
        if (n.length === 2) Object.assign(p, { x: n[0]! * mapSize, y: 5, z: n[1]! * mapSize });
        if (n.length === 3) Object.assign(p, { x: (n[2]! + 5426.232) / 2, y: n[1], z: (4641.842 - n[0]!) / 2 });
      }
    }
  }

  /** Lets the real client talk to this world without a network. */
  readonly fetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const result = this.handle(init?.method ?? 'GET', url.pathname + url.search, String(init?.body ?? ''));
    return new Response(JSON.stringify(result.body), { status: result.status, headers: result.headers });
  };
}

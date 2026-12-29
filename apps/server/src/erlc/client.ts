import { z } from 'zod';

const playerSchema = z.object({
  Player: z.string(),
  Team: z.string().default(''),
  Permission: z.string().default('Normal'),
  Location: z
    .object({
      LocationX: z.number(),
      LocationZ: z.number(),
      PostalCode: z.string().nullish(),
      StreetName: z.string().nullish(),
    })
    .nullish(),
});

const staffList = z.record(z.string(), z.string()).or(z.array(z.unknown()).transform(() => ({}))).default({});

const serverSchema = z.object({
  Name: z.string(),
  OwnerId: z.number(),
  CoOwnerIds: z.array(z.number()).default([]),
  CurrentPlayers: z.number(),
  MaxPlayers: z.number(),
  JoinKey: z.string().default(''),
  Players: z.array(playerSchema).default([]),
  Queue: z.array(z.number()).default([]),
  KillLogs: z
    .array(z.object({ Killed: z.string(), Killer: z.string(), Timestamp: z.number() }))
    .default([]),
  JoinLogs: z.array(z.object({ Join: z.boolean(), Timestamp: z.number(), Player: z.string() })).default([]),
  CommandLogs: z.array(z.object({ Player: z.string(), Timestamp: z.number(), Command: z.string() })).default([]),
  ModCalls: z.array(z.object({ Caller: z.string(), Moderator: z.string().nullish(), Timestamp: z.number() })).default([]),
  Vehicles: z.array(z.object({ Name: z.string(), Owner: z.string() })).default([]),
  Staff: z.object({ Admins: staffList, Mods: staffList, Helpers: staffList }).partial().default({}),
});

export interface PlayerRef {
  id: string;
  name: string;
}
export interface SnapshotPlayer extends PlayerRef {
  team: string;
  permission: string;
  location: { x: number; z: number; label: string } | null;
}
export interface KillLog {
  /** Epoch seconds, as ER:LC reports it. */
  timestamp: number;
  killer: PlayerRef;
  victim: PlayerRef;
}
/** Someone came or went. All three logs carry epoch seconds. */
export interface JoinLog {
  timestamp: number;
  player: PlayerRef;
  joined: boolean;
}
export interface CommandLog {
  timestamp: number;
  player: PlayerRef;
  command: string;
}
export interface CallLog {
  timestamp: number;
  caller: PlayerRef;
  /** Who answered it. */
  moderator: PlayerRef | null;
}
export interface Snapshot {
  /** When the request was sent. Positions are at best this fresh. */
  requestedAt: number;
  receivedAt: number;
  name: string;
  joinKey: string;
  ownerId: string;
  coOwnerIds: string[];
  admins: string[];
  mods: string[];
  helpers: string[];
  maxPlayers: number;
  currentPlayers: number;
  waiting: number;
  players: SnapshotPlayer[];
  kills: KillLog[];
  joins: JoinLog[];
  commands: CommandLog[];
  calls: CallLog[];
  /** Every vehicle that is out, by the username of its owner. */
  vehicles: { name: string; owner: string }[];
}

export type ErlcErrorKind =
  | 'rate'
  | 'auth'
  | 'empty'
  | 'refused'
  | 'outdated'
  | 'upstream'
  | 'network';

export class ErlcError extends Error {
  readonly kind: ErlcErrorKind;
  readonly retryAfterMs: number;
  constructor(kind: ErlcErrorKind, message: string, retryAfterMs = 0) {
    super(message);
    this.name = 'ErlcError';
    this.kind = kind;
    this.retryAfterMs = retryAfterMs;
  }
}

export interface RateWindow {
  limit: number;
  remaining: number;
  resetAt: number;
}

export interface ErlcClientOptions {
  baseUrl: string;
  serverKey: string;
  /** Key of a registered public application. Gives this backend its own request allowance. */
  appKey?: string | undefined;
  fetch?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

/** ER:LC writes players as "Name:123456". */
export function parsePlayer(value: string): PlayerRef | null {
  const split = value.lastIndexOf(':');
  if (split < 1) return null;
  const id = value.slice(split + 1);
  return /^\d+$/.test(id) ? { id, name: value.slice(0, split) } : null;
}

export class ErlcClient {
  readonly rates = new Map<string, RateWindow>();
  readonly #options: Required<Omit<ErlcClientOptions, 'appKey'>> & { appKey: string | undefined };

  constructor(options: ErlcClientOptions) {
    this.#options = {
      baseUrl: options.baseUrl.replace(/\/$/, ''),
      serverKey: options.serverKey,
      appKey: options.appKey,
      fetch: options.fetch ?? fetch,
      now: options.now ?? Date.now,
      timeoutMs: options.timeoutMs ?? 10_000,
    };
  }

  async snapshot(): Promise<Snapshot> {
    const requestedAt = this.#options.now();
    const query = 'Players=true&KillLogs=true&Queue=true&Staff=true&JoinLogs=true&CommandLogs=true&ModCalls=true&Vehicles=true';
    const body = await this.#request('GET', `/v2/server?${query}`);
    const parsed = serverSchema.safeParse(body);
    if (!parsed.success) {
      throw new ErlcError('upstream', `Unexpected answer from ER:LC: ${z.prettifyError(parsed.error)}`);
    }
    const data = parsed.data;
    const players: SnapshotPlayer[] = [];
    for (const row of data.Players) {
      const ref = parsePlayer(row.Player);
      if (!ref) continue;
      const at = row.Location;
      players.push({
        ...ref,
        team: row.Team,
        permission: row.Permission,
        location: at
          ? {
              x: at.LocationX,
              z: at.LocationZ,
              label: [at.StreetName, at.PostalCode].filter(Boolean).join(', '),
            }
          : null,
      });
    }
    const kills: KillLog[] = [];
    for (const row of data.KillLogs) {
      const killer = parsePlayer(row.Killer);
      const victim = parsePlayer(row.Killed);
      if (killer && victim) kills.push({ timestamp: row.Timestamp, killer, victim });
    }
    const joins: JoinLog[] = data.JoinLogs.flatMap((row) => {
      const player = parsePlayer(row.Player);
      return player ? [{ timestamp: row.Timestamp, player, joined: row.Join }] : [];
    });
    const commands: CommandLog[] = data.CommandLogs.flatMap((row) => {
      const player = parsePlayer(row.Player);
      return player ? [{ timestamp: row.Timestamp, player, command: row.Command }] : [];
    });
    const calls: CallLog[] = data.ModCalls.flatMap((row) => {
      const caller = parsePlayer(row.Caller);
      return caller ? [{ timestamp: row.Timestamp, caller, moderator: row.Moderator ? parsePlayer(row.Moderator) : null }] : [];
    });
    return {
      requestedAt,
      receivedAt: this.#options.now(),
      name: data.Name,
      joinKey: data.JoinKey,
      ownerId: String(data.OwnerId),
      coOwnerIds: data.CoOwnerIds.map(String),
      admins: Object.keys(data.Staff.Admins ?? {}),
      mods: Object.keys(data.Staff.Mods ?? {}),
      helpers: Object.keys(data.Staff.Helpers ?? {}),
      maxPlayers: data.MaxPlayers,
      currentPlayers: data.CurrentPlayers,
      waiting: data.Queue.length,
      players,
      kills,
      joins,
      commands,
      calls,
      vehicles: data.Vehicles.map(({ Name, Owner }) => ({ name: Name, owner: Owner })),
    };
  }

  async command(command: string): Promise<string> {
    const body = await this.#request('POST', '/v2/server/command', { command });
    const message = (body as { message?: unknown } | null)?.message;
    return typeof message === 'string' ? message : 'Sent';
  }

  async #request(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> {
    const { baseUrl, serverKey, appKey, timeoutMs } = this.#options;
    const headers: Record<string, string> = { 'server-key': serverKey, accept: 'application/json' };
    if (appKey) headers.authorization = appKey;
    if (body !== undefined) headers['content-type'] = 'application/json';

    let response: Response;
    let text: string;
    try {
      response = await this.#options.fetch(baseUrl + path, {
        method,
        headers,
        body: body === undefined ? null : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      text = await response.text();
    } catch (error) {
      throw new ErlcError('network', `Could not reach ER:LC: ${(error as Error).message}`);
    }
    this.#readRate(response.headers);

    let data: { code?: unknown; message?: unknown; error?: unknown; retry_after?: unknown } | null = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // A proxy error page. The status code below says enough.
    }
    if (response.ok) return data;

    const code = typeof data?.code === 'number' ? data.code : null;
    const detail = String(data?.message ?? data?.error ?? `HTTP ${response.status}`);
    if (response.status === 429 || code === 4001) {
      const seconds = Number(response.headers.get('retry-after') ?? data?.retry_after ?? 5);
      throw new ErlcError('rate', detail, Math.max(1, Number.isFinite(seconds) ? seconds : 5) * 1000);
    }
    if (response.status === 422 || code === 3002) throw new ErlcError('empty', detail);
    if (code === 9999) throw new ErlcError('outdated', detail);
    if (code === 4002 || code === 4003 || code === 3001 || response.status === 400) {
      throw new ErlcError('refused', detail);
    }
    if (response.status === 401 || response.status === 403) throw new ErlcError('auth', detail);
    throw new ErlcError('upstream', detail);
  }

  #readRate(headers: Headers): void {
    const bucket = headers.get('x-ratelimit-bucket');
    const limit = Number(headers.get('x-ratelimit-limit'));
    const remaining = Number(headers.get('x-ratelimit-remaining'));
    const reset = Number(headers.get('x-ratelimit-reset'));
    if (!bucket || !Number.isFinite(limit) || !Number.isFinite(remaining) || !Number.isFinite(reset)) return;
    this.rates.set(bucket.startsWith('command') ? 'command' : 'read', { limit, remaining, resetAt: reset * 1000 });
  }
}

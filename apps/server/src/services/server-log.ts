import { rules, type LogKind, type ModCall } from '@hardpvp/shared';
import type { ServerLogDoc, Store } from '../db/store.ts';
import type { PlayerRef, Snapshot } from '../erlc/client.ts';

export interface ServerLogDeps {
  now: () => number;
  store: Store;
  playerId: (robloxId: string) => string | null;
  onCall: (call: ModCall) => void;
  /** A line nobody has seen before. */
  onLine: (line: Omit<ServerLogDoc, '_id'>) => void;
  /** Someone typed something after a semicolon, seen in the command log. */
  onChat: (player: PlayerRef, text: string) => void;
}

/** What the API itself sends is written down as coming from nobody, and the command line shows it already. */
const NOBODY = '0';

/** Keeps what ER:LC writes down about the Game Server, which it forgets after a while and when it restarts. */
export class ServerLog {
  readonly #d: ServerLogDeps;
  #seen = new Map<string, string>();
  #first = true;
  #calls = new Map<string, ModCall>();

  constructor(deps: ServerLogDeps) {
    this.#d = deps;
  }

  /** Calls of the last half hour, newest first. */
  get calls(): ModCall[] {
    const since = this.#d.now() - rules.callMinutes * 60_000;
    for (const [id, call] of this.#calls) if (call.at < since) this.#calls.delete(id);
    return [...this.#calls.values()].sort((a, b) => b.at - a.at);
  }

  /** Resolves once the new lines are stored. */
  async onSnapshot({ joins, commands, calls, kills }: Snapshot): Promise<void> {
    const fresh: ServerLogDoc[] = [];
    const seen = new Map<string, string>();
    /** Returns whether the line is new. A call changes when somebody answers it, so its text counts too. */
    const line = (kind: LogKind, timestamp: number, { id, name }: PlayerRef, text: string, key = text): boolean => {
      if (id === NOBODY) return false;
      const _id = `${kind}:${timestamp}:${id}:${key}`.slice(0, 200);
      const isNew = !this.#seen.has(_id) && !seen.has(_id);
      const doc = { at: new Date(timestamp * 1000), kind, robloxId: id, name, text };
      if (isNew || this.#seen.get(_id) !== text) fresh.push({ _id, ...doc });
      if (isNew && !this.#first) this.#d.onLine(doc);
      seen.set(_id, text);
      return isNew;
    };
    for (const { timestamp, player, joined } of joins) line(joined ? 'join' : 'leave', timestamp, player, '');
    for (const { timestamp, killer, victim } of kills) line('kill', timestamp, killer, victim.name);
    for (const { timestamp, player, command } of commands) {
      const isNew = line('command', timestamp, player, command);
      if (isNew && !this.#first && command.startsWith(';')) this.#d.onChat(player, command);
    }
    for (const { timestamp, caller, moderator } of calls) {
      const isNew = line('call', timestamp, caller, moderator?.name ?? '', '');
      const id = `${timestamp}:${caller.id}`;
      const call: ModCall = {
        id,
        at: timestamp * 1000,
        caller: { robloxId: caller.id, name: caller.name, playerId: this.#d.playerId(caller.id) },
        answeredBy: moderator?.name ?? null,
      };
      this.#calls.set(id, call);
      if (isNew && !this.#first && !moderator) this.#d.onCall(call);
    }
    // ER:LC sends whole lists every time, so only what it still sends has to be remembered.
    this.#seen = seen;
    this.#first = false;
    if (fresh.length === 0) return;
    await this.#d.store.serverLog.bulkWrite(
      fresh.map(({ _id, ...doc }) => ({ updateOne: { filter: { _id }, update: { $set: doc }, upsert: true } })),
      { ordered: false },
    );
  }
}

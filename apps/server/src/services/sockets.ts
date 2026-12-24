import type { ServerMessage } from '@hardpvp/shared';

export interface Connection {
  playerId: string;
  surface: 'launcher' | 'overlay';
  send: (message: ServerMessage) => void;
  close: () => void;
}

/** Who is connected right now. A player can have the launcher and the overlay open at once. */
export class Sockets {
  readonly #byPlayer = new Map<string, Set<Connection>>();

  add(connection: Connection): void {
    const set = this.#byPlayer.get(connection.playerId) ?? new Set();
    set.add(connection);
    this.#byPlayer.set(connection.playerId, set);
  }
  remove(connection: Connection): void {
    const set = this.#byPlayer.get(connection.playerId);
    set?.delete(connection);
    if (set?.size === 0) this.#byPlayer.delete(connection.playerId);
  }
  online(playerId: string): boolean {
    return this.#byPlayer.has(playerId);
  }
  hasOverlay(playerId: string): boolean {
    return [...(this.#byPlayer.get(playerId) ?? [])].some((c) => c.surface === 'overlay');
  }
  get players(): string[] {
    return [...this.#byPlayer.keys()];
  }
  send(playerId: string, message: ServerMessage, surface?: Connection['surface']): void {
    for (const c of this.#byPlayer.get(playerId) ?? []) if (!surface || c.surface === surface) c.send(message);
  }
  broadcast(message: ServerMessage): void {
    for (const set of this.#byPlayer.values()) for (const c of set) c.send(message);
  }
  disconnect(playerId: string): void {
    for (const c of [...(this.#byPlayer.get(playerId) ?? [])]) c.close();
  }
}

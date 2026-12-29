import { randomUUID } from 'node:crypto';
import { createServer as createHttp, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ACCESS_PRESETS, type AccessPreset, type Right } from '@hardpvp/shared';
import type { FastifyInstance } from 'fastify';
import { expect } from 'vitest';
import { Backend } from '../src/backend.ts';
import { loadConfig, type Config } from '../src/config.ts';
import { createServer } from '../src/http/server.ts';
import { SimWorld } from '../src/sim/world.ts';
import { TestPlayer } from './player.ts';

interface StageOptions {
  /** Stands in for Discord and Roblox. */
  outside?: typeof fetch;
  config?: Record<string, string>;
}

/** The whole backend with its own database and a simulated Game Server. */
export class Stage {
  readonly world = new SimWorld({ commandEveryMs: 100, respawnMs: 300, positionLagMs: 300, readsPerWindow: 1_000 });
  readonly logged: string[] = [];
  readonly people = new Map<string, TestPlayer>();
  backend!: Backend;
  base = '';
  #sim!: Server;
  #app!: FastifyInstance;
  #config!: Config;
  readonly #options: StageOptions;

  constructor(options: StageOptions = {}) {
    this.#options = options;
  }

  readonly open = async (): Promise<void> => {
    this.#sim = createHttp(async (request, response) => {
      let body = '';
      for await (const chunk of request) body += chunk;
      const result = this.world.handle(request.method!, request.url!, body);
      response.writeHead(result.status, result.headers).end(JSON.stringify(result.body));
    }).listen(0);
    this.#config = loadConfig({
      MONGODB_URI: process.env.TEST_MONGODB_URI,
      MONGODB_DB: `test-${randomUUID().slice(0, 13)}`,
      ERLC_API_URL: `http://127.0.0.1:${(this.#sim.address() as AddressInfo).port}`,
      ERLC_SERVER_KEY: 'key',
      ERLC_COMMAND_INTERVAL_MS: '120',
      DEV_LOGIN: 'true',
      BOT_KEY: 'bot-key',
      // What the test sign-in calls the player with Roblox account 1.
      OWNER_DISCORD_IDS: 'dev-1',
      ...this.#options.config,
    });
    this.world.join('1', 'HardOwner');
    await this.#start();
  };

  readonly #start = async (): Promise<void> => {
    const nowhere: typeof fetch = async (input, init) =>
      new URL(String(input)).hostname === '127.0.0.1' ? fetch(input, init) : new Response('', { status: 404 });
    this.backend = new Backend(this.#config, {
      fetch: this.#options.outside ?? nowhere,
      pollEveryMs: 250,
      log: (message, detail) => this.logged.push(`${message} ${detail ?? ''}`),
    });
    await this.backend.open();
    this.#app = await createServer(this.backend);
    this.base = await this.#app.listen({ port: 0, host: '127.0.0.1' });
  };

  /** Stops the backend and starts it again on the same database. Everybody opens the app again. */
  readonly restart = async (meanwhile: () => Promise<unknown> = async () => {}): Promise<void> => {
    await this.#app.close();
    await meanwhile();
    await this.backend.close();
    await this.#start();
    for (const p of this.people.values()) p.base = this.base;
  };

  readonly close = async (): Promise<void> => {
    await this.#app.close();
    await this.backend.store.db.dropDatabase();
    await this.backend.close();
    this.#sim.close();
    expect(this.logged.filter((l) => /failed|rejection/i.test(l))).toEqual([]);
  };

  readonly player = async (name: string, robloxId: string, inGame = true): Promise<TestPlayer> => {
    const p = await new TestPlayer(this.base, name, robloxId).signIn();
    if (inGame && !this.world.players.has(robloxId)) this.world.join(robloxId, name);
    await p.open();
    this.people.set(name, p);
    return p;
  };
  readonly inServer = (p: TestPlayer): Promise<void> => p.until(() => this.backend.presence(p.id) !== 'app');

  /** Gives Discord accounts a role with one of the presets, as if RockHard Bot had just said so. */
  readonly giveAccess = async (staff: Record<string, AccessPreset | Right[]>): Promise<void> => {
    const people = Object.entries(staff).map(([discordId, access], i) => ({
      discordId,
      id: typeof access === 'string' ? `1000${Object.keys(ACCESS_PRESETS).indexOf(access)}` : `1001${i}`,
      rights: [...(typeof access === 'string' ? ACCESS_PRESETS[access] : access)],
    }));
    await this.backend.access.hear({
      roles: people.map(({ id }) => ({ id, name: `Role ${id}`, color: '#ffffff' })),
      members: Object.fromEntries(people.map(({ discordId, id }) => [discordId, [id]])),
    });
    await this.backend.access.save(Object.fromEntries(people.map(({ id, rights }) => [id, rights])));
  };

  /** Quick rules and three Arenas, set by the owner of the server. */
  readonly prepare = async (): Promise<TestPlayer> => {
    const owner = await this.player('HardOwner', '1');
    await owner.until(() => !!this.backend.poller!.latest);
    await owner.do('settings', { searchAnyoneSeconds: 5, acceptSeconds: 5, voteSeconds: 5, countdownSeconds: 3, settleSeconds: 0.2, returnSeconds: 15, roundsToWin: 1 });
    await owner.do('setHub', { robloxId: '1' });
    for (const [i, x] of [0.2, 0.5, 0.8].entries()) {
      const spawns = [[{ kind: 'map', x, y: 0.2 }], [{ kind: 'map', x: x + 0.01, y: 0.2 }]];
      await owner.do('saveArena', { id: null, arena: { name: `Map ${i + 1}`, modes: ['1v1', '2v2', '3v3'], radius: 150, spawns } });
    }
    return owner;
  };

  /** Plays until the match ends, with `winner` always getting the kill. */
  readonly fight = async (winner: TestPlayer, loser: TestPlayer): Promise<void> => {
    let round = 0;
    const phase = () => winner.match?.phase;
    for (;;) {
      await winner.until(() => phase() === 'finished' || (phase() === 'live' && winner.match!.round > round));
      if (phase() === 'finished') return;
      round = winner.match!.round;
      expect(this.world.kill(winner.robloxId, loser.robloxId)).toBe(true);
    }
  };
  /** From being asked to accept until someone won. */
  readonly play = async (winner: TestPlayer, loser: TestPlayer): Promise<void> => {
    const both = [winner, loser];
    await Promise.all(both.map((p) => p.until(() => p.match?.phase === 'accept')));
    for (const p of both) await p.ask({ t: 'match.accept' });
    await this.fight(winner, loser);
    await loser.until(() => loser.match?.phase === 'finished');
  };
}

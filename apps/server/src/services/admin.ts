import { randomUUID } from 'node:crypto';
import {
  LADDERS,
  LEVELS,
  PLACEMENT_MATCHES,
  arenaInputSchema,
  barsAt,
  eventInputSchema,
  roleAtLeast,
  settingsSchema,
  toMapPosition,
  type AdminOverview,
  type AdminPlayerRow,
  type AuditRow,
  type Position,
  type Role,
  type TeleportCheckResult,
} from '@hardpvp/shared';
import { z } from 'zod';
import type { Backend } from '../backend.ts';
import type { PlayerDoc } from '../db/store.ts';
import { PRIORITY } from '../erlc/command-queue.ts';
import * as commands from '../erlc/commands.ts';
import type { RobloxAccount } from './auth.ts';
import { UserError } from './errors.ts';
import { runTeleportCheck } from './teleport-check.ts';

const robloxId = z.string().regex(/^\d{1,20}$/);
const reason = z.string().trim().min(2).max(120);

/** Everything staff can do, who may do it and what it needs. */
export const adminActions = {
  heal: { role: 'moderator', input: z.object({ robloxId }) },
  teleport: {
    role: 'moderator',
    input: z.object({
      robloxId,
      to: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('hub') }),
        z.object({ kind: z.literal('arena'), arenaId: z.string(), team: z.union([z.literal(0), z.literal(1)]) }),
        z.object({ kind: z.literal('player'), robloxId }),
      ]),
    }),
  },
  kick: { role: 'moderator', input: z.object({ robloxId, reason }) },
  clearPenalty: { role: 'moderator', input: z.object({ playerId: z.string() }) },
  voidMatch: { role: 'moderator', input: z.object({ matchId: z.string() }) },
  replayRound: { role: 'moderator', input: z.object({ matchId: z.string() }) },
  awardRound: { role: 'admin', input: z.object({ matchId: z.string(), team: z.union([z.literal(0), z.literal(1)]) }) },
  decideMatch: { role: 'admin', input: z.object({ matchId: z.string(), team: z.union([z.literal(0), z.literal(1)]) }) },
  ban: { role: 'admin', input: z.object({ playerId: z.string(), hours: z.number().positive().max(24 * 365).nullable(), reason }) },
  unban: { role: 'admin', input: z.object({ playerId: z.string() }) },
  announce: { role: 'admin', input: z.object({ text: z.string().trim().min(2).max(160), inGame: z.boolean() }) },
  command: { role: 'admin', input: z.object({ command: z.string().trim().min(2).max(200).startsWith(':') }) },
  settings: { role: 'admin', input: settingsSchema.partial() },
  setHub: { role: 'admin', input: z.object({ robloxId }) },
  saveArena: { role: 'admin', input: z.object({ id: z.string().nullable(), arena: arenaInputSchema }) },
  deleteArena: { role: 'admin', input: z.object({ id: z.string() }) },
  saveEvent: { role: 'admin', input: z.object({ id: z.string().nullable(), event: eventInputSchema }) },
  deleteEvent: { role: 'admin', input: z.object({ id: z.string() }) },
  teleportCheck: { role: 'admin', input: z.object({ robloxIds: z.array(robloxId).min(1).max(2) }) },
  /** For when a code cannot be delivered and staff know who the player is. */
  linkRoblox: { role: 'admin', input: z.object({ robloxId, number: z.number().int().positive() }) },
  /** Links without any proof and without the player being in the server, so it is for owners alone. */
  linkByName: {
    role: 'owner',
    input: z.object({ username: z.string().trim().min(3).max(20), number: z.number().int().positive() }),
  },
  setRank: {
    role: 'owner',
    input: z.object({
      playerId: z.string(),
      ladder: z.enum(LADDERS),
      level: z.enum(LEVELS),
      tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    }),
  },
  unlinkRoblox: { role: 'owner', input: z.object({ playerId: z.string() }) },
} as const satisfies Record<string, { role: Role; input: z.ZodType }>;

export type AdminAction = keyof typeof adminActions;
type Input<A extends AdminAction> = z.output<(typeof adminActions)[A]['input']>;

export class Admin {
  readonly #b: Backend;
  #lastCheck: TeleportCheckResult | null = null;
  #checking = false;

  constructor(backend: Backend) {
    this.#b = backend;
  }

  require(doc: PlayerDoc, needed: Role): void {
    if (!roleAtLeast(this.#b.people.role(doc), needed)) {
      throw new UserError('not_allowed', 'Your staff role does not allow that.', 403);
    }
  }

  async run(actor: PlayerDoc, action: string, body: unknown): Promise<unknown> {
    const definition = Object.hasOwn(adminActions, action) ? adminActions[action as AdminAction] : null;
    if (!definition) throw new UserError('not_found', 'There is no such action.', 404);
    this.require(actor, definition.role);
    const input = definition.input.parse(body);
    const handler = this.#handlers[action as AdminAction] as (input: unknown, actor: PlayerDoc) => Promise<Outcome>;
    const { detail, result } = await handler(input, actor);
    await this.#b.store.audit.insertOne({
      _id: randomUUID(),
      at: new Date(this.#b.now()),
      actor: this.#b.people.card(actor).name,
      action,
      detail,
    });
    return result ?? { ok: true };
  }

  readonly #handlers: { [A in AdminAction]: (input: Input<A>, actor: PlayerDoc) => Promise<Outcome> } = {
    heal: async ({ robloxId: id }) => {
      const player = this.#inGame(id);
      this.#send(commands.heal([player.name]), `Heal ${player.name}`);
      return { detail: player.name };
    },
    teleport: async ({ robloxId: id, to }) => {
      const player = this.#inGame(id);
      const target = this.#destination(to);
      this.#send(commands.teleport([player.name], target.position), `Move ${player.name} to ${target.name}`);
      return { detail: `${player.name} to ${target.name}` };
    },
    kick: async ({ robloxId: id, reason: why }) => {
      const player = this.#inGame(id);
      this.#send(commands.kick(player.name, why), `Kick ${player.name}`);
      return { detail: `${player.name}: ${why}` };
    },
    clearPenalty: async ({ playerId }) => {
      const doc = await this.#b.people.update(playerId, { $set: { penalty: { level: 0, lastAt: 0, until: 0 } } });
      this.#b.sendMe(playerId);
      return { detail: this.#name(doc) };
    },
    voidMatch: async ({ matchId }) => {
      this.#match(matchId).void();
      return { detail: matchId };
    },
    replayRound: async ({ matchId }) => {
      const match = this.#match(matchId);
      match.replayRound();
      return { detail: `${matchId}, round ${match.round}` };
    },
    awardRound: async ({ matchId, team }) => {
      const match = this.#match(matchId);
      if (match.phase !== 'live') throw new UserError('not_live', 'The round is not being played right now.');
      match.awardRound(team);
      return { detail: `${matchId}, team ${team + 1}` };
    },
    decideMatch: async ({ matchId, team }) => {
      this.#match(matchId).decide(team);
      return { detail: `${matchId}, team ${team + 1}` };
    },
    ban: async ({ playerId, hours, reason: why }, actor) => {
      const target = await this.#b.people.must(playerId);
      if (this.#b.people.role(target) !== 'player') this.require(actor, 'owner');
      const until = hours === null ? null : this.#b.now() + hours * 3_600_000;
      const doc = await this.#b.people.update(playerId, {
        $set: { ban: { until, reason: why, by: this.#name(actor), at: this.#b.now() } },
      });
      if (doc.roblox) this.#b.gate.ban(doc.roblox.id);
      this.#b.sendMe(playerId);
      return { detail: `${this.#name(doc)}, ${hours === null ? 'for good' : `${hours} hours`}: ${why}` };
    },
    unban: async ({ playerId }) => {
      const doc = await this.#b.people.update(playerId, { $set: { ban: null } });
      if (doc.roblox) this.#b.gate.unban(doc.roblox.id);
      this.#b.sendMe(playerId);
      return { detail: this.#name(doc) };
    },
    announce: async ({ text, inGame }) => {
      for (const id of this.#b.sockets.players) this.#b.notify(id, { tone: 'info', title: text });
      if (inGame) {
        this.#b.commands.add({
          command: commands.message(text),
          label: 'Announcement',
          priority: PRIORITY.notice,
          retryable: false,
        });
      }
      return { detail: text };
    },
    command: async ({ command }) => {
      this.#b.commands.add({ command: command.replace(/\s+/g, ' '), label: 'Typed by staff', priority: PRIORITY.staff, retryable: false });
      return { detail: command };
    },
    settings: async (patch) => {
      const result = await this.#b.changeSettings(patch);
      return { detail: Object.entries(patch).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', '), result };
    },
    setHub: async ({ robloxId: id }) => {
      const hub = this.#capture(id);
      return { detail: JSON.stringify(hub), result: await this.#b.changeSettings({ hub }) };
    },
    saveArena: async ({ id, arena }) => {
      const _id = id ?? randomUUID();
      await this.#b.store.arenas.replaceOne({ _id }, arena, { upsert: true });
      await this.#b.reloadArenas();
      return { detail: arena.name, result: { id: _id } };
    },
    deleteArena: async ({ id }) => {
      const name = this.#b.arenas.find((a) => a.id === id)?.name ?? id;
      await this.#b.store.arenas.deleteOne({ _id: id });
      await this.#b.reloadArenas();
      return { detail: name };
    },
    saveEvent: async ({ id, event }) => {
      const _id = id ?? randomUUID();
      await this.#b.store.events.replaceOne({ _id }, event, { upsert: true });
      return { detail: event.title, result: { id: _id } };
    },
    deleteEvent: async ({ id }) => {
      await this.#b.store.events.deleteOne({ _id: id });
      return { detail: id };
    },
    teleportCheck: async ({ robloxIds }) => {
      if (this.#checking) throw new UserError('check_running', 'A check is already running.', 409);
      const poller = this.#b.poller;
      if (!poller) throw new UserError('not_configured', 'The ER:LC server key is not set.', 503);
      this.#checking = true;
      try {
        const { result, mapSize } = await runTeleportCheck(
          {
            now: this.#b.now,
            commands: this.#b.commands,
            settings: () => this.#b.settings,
            snapshot: () => poller.latest,
            hurry: () => poller.hurry(),
          },
          robloxIds.map((id) => this.#inGame(id)),
        );
        this.#lastCheck = result;
        await this.#b.changeSettings({
          ...(mapSize ? { mapSize } : {}),
          // A little more than what was measured, since the delay is not the same every time.
          ...(result.lagMs === null ? {} : { positionLagMs: Math.min(30_000, Math.max(3_000, result.lagMs * 1.4)) }),
          ...(result.multiTarget === 'skipped' ? {} : { multiTarget: result.multiTarget === 'works' }),
        });
        return { detail: `coordinates ${result.coordinates}, group ${result.multiTarget}`, result };
      } finally {
        this.#checking = false;
      }
    },
    setRank: async ({ playerId, ladder, level, tier }) => {
      const bars = barsAt(level, tier);
      const at = `ladders.${ladder}`;
      const doc = await this.#b.people.update(playerId, [
        {
          $set: {
            [`${at}.bars`]: bars,
            [`${at}.streak`]: 0,
            [`${at}.peak`]: { $max: [`$${at}.peak`, bars] },
            // Whoever is given a rank has no placement matches left to play.
            [`${at}.played`]: { $max: [`$${at}.played`, PLACEMENT_MATCHES] },
          },
        },
      ] as never);
      await this.#b.people.refreshBest();
      this.#b.sendMe(playerId);
      return { detail: `${this.#name(doc)} ${ladder === 'solo' ? '1v1' : 'teams'}: ${this.#b.people.rank(doc, ladder).label}` };
    },
    linkRoblox: async ({ robloxId: id, number }) => {
      const player = this.#inGame(id);
      // The name shown next to the username is a nicety, so linking works without it.
      const found = await this.#b.auth.findRoblox(player.name).catch(() => null);
      return this.#link(number, found?.id === player.id ? found : { id: player.id, username: player.name, displayName: player.name });
    },
    linkByName: async ({ username, number }) => this.#link(number, await this.#b.auth.findRoblox(username)),
    unlinkRoblox: async ({ playerId }) => {
      if (this.#b.director.busyWith(playerId)) throw new UserError('in_match', 'They are in a match.');
      const doc = await this.#b.people.must(playerId);
      this.#b.director.queue.leave(playerId);
      await this.#b.people.update(playerId, { $set: { roblox: null } });
      this.#b.sendMe(playerId);
      return { detail: this.#name(doc) };
    },
  };

  capture(actor: PlayerDoc, id: string): { position: Position; label: string } {
    this.require(actor, 'admin');
    return { position: this.#capture(robloxId.parse(id)), label: this.#inGame(id).location?.label ?? '' };
  }

  get lastCheck(): TeleportCheckResult | null {
    return this.#lastCheck;
  }

  overview(actor: PlayerDoc): AdminOverview {
    this.require(actor, 'helper');
    const b = this.#b;
    const rate = b.poller?.latest ? b.pollRate() : null;
    const players: AdminPlayerRow[] = (b.poller?.latest?.players ?? []).map((p) => {
      const doc = b.people.cachedByRoblox(p.id);
      return {
        robloxId: p.id,
        robloxName: p.name,
        playerId: doc?._id ?? null,
        number: doc?.number ?? null,
        avatarUrl: doc ? b.people.card(doc).avatarUrl : '',
        role: b.people.roleOfRoblox(p.id),
        team: p.team,
        hasApp: !!doc && b.sockets.hasOverlay(doc._id),
        inMatch: doc ? (b.director.busyWith(doc._id)?.id ?? null) : null,
        location: p.location,
        kickAt: b.gate.kickAt(p.id),
      };
    });
    return {
      status: b.status(),
      api: {
        healthy: b.poller?.healthy ?? false,
        lastPollAt: b.poller?.latest?.receivedAt ?? 0,
        pollMs: Math.round(b.poller?.intervalMs ?? 0),
        remaining: rate?.remaining ?? null,
        limit: rate?.limit ?? null,
        lastError: b.poller?.lastError?.message ?? null,
      },
      commands: {
        waiting: b.commands.length,
        perMinute: b.commands.sentInLast(60_000),
        recent: b.commands.recent.slice(0, 40).map((job) => ({
          id: job.id,
          command: job.command,
          label: job.label,
          state: job.state,
          at: job.updatedAt,
          detail: job.detail,
        })),
      },
      players,
      matches: [...b.director.matches.values()].filter((m) => !m.over).map((m) => m.view(0)),
      queues: b.director.queue.counts(),
      alerts: b.alerts,
      settings: b.settings,
    };
  }

  async auditLog(actor: PlayerDoc): Promise<AuditRow[]> {
    this.require(actor, 'admin');
    const rows = await this.#b.store.audit.find().sort({ at: -1 }).limit(100).toArray();
    return rows.map(({ _id, at, ...rest }) => ({ id: _id, at: at.getTime(), ...rest }));
  }

  async #link(number: number, roblox: RobloxAccount): Promise<Outcome> {
    const doc = await this.#b.store.players.findOne({ number });
    if (!doc) throw new UserError('no_player', `There is no HARDPVP player with ID ${number}.`, 404);
    if (doc.roblox) throw new UserError('already_linked', `ID ${number} is already linked to ${doc.roblox.username}.`, 409);
    this.#b.linked(await this.#b.auth.link(doc._id, roblox));
    return { detail: `${roblox.username} to ID ${number}` };
  }
  #name(doc: PlayerDoc): string {
    return this.#b.people.card(doc).name;
  }
  #inGame(id: string) {
    const player = this.#b.poller?.latest?.players.find((p) => p.id === id);
    if (!player) throw new UserError('not_in_server', 'That player is not in the server any more.', 404);
    return player;
  }
  #match(id: string) {
    const match = this.#b.director.matches.get(id);
    if (!match || match.over) throw new UserError('match_over', 'That match is already over.', 404);
    return match;
  }
  #capture(id: string): Position {
    const player = this.#inGame(id);
    if (!player.location) throw new UserError('no_location', 'ER:LC has not reported a position for that player yet.');
    return toMapPosition(player.location, this.#b.settings.mapSize);
  }
  #destination(to: Input<'teleport'>['to']): { name: string; position: Position } {
    if (to.kind === 'player') return { name: this.#inGame(to.robloxId).name, position: this.#capture(to.robloxId) };
    if (to.kind === 'hub') {
      if (!this.#b.settings.hub) throw new UserError('no_hub', 'The hub has no position yet. Set it in the settings.');
      return { name: 'the hub', position: this.#b.settings.hub };
    }
    const arena = this.#b.arenas.find((a) => a.id === to.arenaId);
    const position = arena?.spawns[to.team][0];
    if (!arena || !position) throw new UserError('no_arena', 'That map has no start position yet.');
    return { name: arena.name, position };
  }
  #send(command: string, label: string): void {
    this.#b.commands.add({ command, label, priority: PRIORITY.staff });
  }
}

interface Outcome {
  detail: string;
  result?: unknown;
}

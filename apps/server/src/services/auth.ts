import type { Desk } from './desk.ts';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { rules, type Me } from '@hardpvp/shared';
import { z } from 'zod';
import type { Config } from '../config.ts';
import { newPlayer, type PlayerDoc, type Store } from '../db/store.ts';
import { UserError } from './errors.ts';
import type { People } from './people.ts';

const ATTEMPT_MS = 10 * 60_000;
/** Open sign-ins of one address, so that nobody fills the list for everyone. Several players may share one. */
const ATTEMPTS_PER_ADDRESS = 30;
const SESSION_MS = 60 * 86_400_000;
const LOOKS_MS = 86_400_000;
const LOOKS_RETRY_MS = 5 * 60_000;

type Provider = 'discord' | 'roblox';
/** A Roblox account somebody was proven to own, or that is about to be. */
export interface RobloxAccount {
  id: string;
  username: string;
  displayName: string;
}
interface Attempt {
  id: string;
  provider: Provider;
  challenge: string;
  /** Where the app is listening on the player's own computer. */
  port: number;
  /** Set when an already signed-in player links Roblox. */
  playerId: string | null;
  /** The address it was asked from. */
  from: string;
  /** Roblox wants proof that the request and the answer belong together. */
  verifier: string;
  startedAt: number;
  /** Filled in once the provider has answered. Useless without the code sent to the player's computer. */
  outcome: { code: string; discord?: PlayerDoc['discord']; roblox?: RobloxAccount } | null;
}

const discordUser = z.object({
  id: z.string(),
  username: z.string(),
  global_name: z.string().nullish(),
  avatar: z.string().nullish(),
});
/** Players without a picture get the coloured one Discord gives them. */
const discordPicture = (id: string, avatar: string | null | undefined): string => {
  if (avatar) return `https://cdn.discordapp.com/avatars/${id}/${avatar}.png?size=128`;
  return /^\d+$/.test(id) ? `https://cdn.discordapp.com/embed/avatars/${(BigInt(id) >> 22n) % 6n}.png` : '';
};

const hash = (value: string): string => createHash('sha256').update(value).digest('base64url');
const secret = (): string => randomBytes(32).toString('base64url');
const same = (a: string, b: string): boolean => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
};

export class Auth {
  readonly #config: Config;
  readonly #store: Store;
  readonly #people: People;
  readonly #now: () => number;
  readonly #fetch: typeof fetch;
  readonly #attempts = new Map<string, Attempt>();
  /** When each player's pictures were last asked for, so a service that is down is not asked on every visit. */
  readonly #asked = new Map<string, number>();

  /** Where RockHard Bot is told what happens to accounts. */
  log: Desk['post'] = () => undefined;

  constructor(config: Config, store: Store, people: People, now: () => number, fetcher: typeof fetch = fetch) {
    this.#config = config;
    this.#store = store;
    this.#people = people;
    this.#now = now;
    this.#fetch = fetcher;
  }

  get providers(): Record<Provider | 'review', boolean> {
    const c = this.#config;
    return {
      discord: !!(c.DISCORD_CLIENT_ID && c.DISCORD_CLIENT_SECRET),
      roblox: !!(c.ROBLOX_CLIENT_ID && c.ROBLOX_CLIENT_SECRET),
      review: !!c.REVIEW_CODE,
    };
  }

  // ------------------------------------------------------------ sessions

  async session(token: string): Promise<PlayerDoc | null> {
    const now = this.#now();
    const id = hash(token);
    const session = await this.#store.sessions.findOne({ _id: id });
    if (!session || session.expiresAt.getTime() < now) return null;
    if (session.expiresAt.getTime() - now < SESSION_MS / 2) {
      await this.#store.sessions.updateOne({ _id: id }, { $set: { expiresAt: new Date(now + SESSION_MS) } });
    }
    return this.#people.get(session.playerId);
  }

  async signOut(token: string): Promise<void> {
    await this.#store.sessions.deleteOne({ _id: hash(token) });
  }

  async #newSession(playerId: string): Promise<string> {
    const token = secret();
    const now = this.#now();
    await this.#store.sessions.insertOne({
      _id: hash(token),
      playerId,
      createdAt: new Date(now),
      expiresAt: new Date(now + SESSION_MS),
    });
    return token;
  }

  // ------------------------------------------------------------ signing in with a browser

  /**
   * Starts a sign-in in the player's browser. The answer goes back to a port on their own computer,
   * so a sign-in link sent to somebody else is worth nothing to the sender.
   */
  begin(provider: Provider, input: { challenge: string; port: number }, playerId: string | null, from: string): { attemptId: string; url: string } {
    if (!this.providers[provider]) {
      const name = provider === 'discord' ? 'Discord' : 'Roblox';
      throw new UserError('provider_off', `Signing in with ${name} is not set up yet.`, 503);
    }
    const now = this.#now();
    for (const [id, attempt] of this.#attempts) if (now - attempt.startedAt > ATTEMPT_MS) this.#attempts.delete(id);
    const theirs = [...this.#attempts.values()].filter((attempt) => attempt.from === from);
    // The oldest makes room, so that players who share an address are not turned away.
    if (theirs.length >= ATTEMPTS_PER_ADDRESS) this.#attempts.delete(theirs[0]!.id);
    if (this.#attempts.size > 2_000) throw new UserError('busy', 'Too many people are signing in. Try again in a minute.', 503);
    const attempt: Attempt = { id: secret(), provider, ...input, playerId, from, verifier: secret(), startedAt: now, outcome: null };
    this.#attempts.set(attempt.id, attempt);
    const c = this.#config;
    const url =
      provider === 'discord'
        ? address('https://discord.com/oauth2/authorize', {
            client_id: c.DISCORD_CLIENT_ID!,
            response_type: 'code',
            scope: 'identify',
            redirect_uri: this.#callback(provider),
            state: attempt.id,
          })
        : address('https://apis.roblox.com/oauth/v1/authorize', {
            client_id: c.ROBLOX_CLIENT_ID!,
            response_type: 'code',
            scope: 'openid profile',
            redirect_uri: this.#callback(provider),
            state: attempt.id,
            code_challenge: hash(attempt.verifier),
            code_challenge_method: 'S256',
          });
    return { attemptId: attempt.id, url };
  }

  #callback(provider: Provider): string {
    return `${this.#config.PUBLIC_URL.replace(/\/$/, '')}/auth/${provider}/callback`;
  }

  /** Handles the provider's answer and returns the address to send the browser to. */
  async answer(provider: Provider, query: { code?: string | undefined; state?: string | undefined }): Promise<string> {
    const attempt = this.#attempts.get(query.state ?? '');
    if (!attempt || attempt.provider !== provider || this.#now() - attempt.startedAt > ATTEMPT_MS) {
      throw new UserError('attempt_gone', 'This sign-in has expired. Go back to the app and start again.');
    }
    const home = `http://127.0.0.1:${attempt.port}/done`;
    if (!query.code || attempt.outcome) {
      this.#attempts.delete(attempt.id);
      return address(home, { error: 'cancelled' });
    }
    const code = secret();
    attempt.outcome =
      provider === 'discord'
        ? { code, discord: await this.#discordIdentity(query.code) }
        : { code, roblox: await this.#robloxIdentity(query.code, attempt.verifier) };
    return address(home, { code });
  }

  /** The app trades the code it received for a session, or for the finished Roblox link. */
  async claim(input: { attemptId: string; code: string; verifier: string }): Promise<{ token: string | null; me: Me }> {
    const attempt = this.#attempts.get(input.attemptId);
    if (!attempt?.outcome) throw new UserError('attempt_gone', 'This sign-in has expired. Start again.');
    this.#attempts.delete(attempt.id);
    if (!same(hash(input.verifier), attempt.challenge) || !same(input.code, attempt.outcome.code)) {
      throw new UserError('attempt_wrong', 'This sign-in could not be confirmed. Start again.', 403);
    }
    const { discord, roblox } = attempt.outcome;
    if (discord) {
      const doc = await this.#signIn(discord);
      return { token: await this.#newSession(doc._id), me: this.#people.me(doc) };
    }
    const doc = await this.link(attempt.playerId!, roblox!);
    return { token: null, me: this.#people.me(doc) };
  }

  async #discordIdentity(code: string): Promise<PlayerDoc['discord']> {
    const c = this.#config;
    const access = await this.#exchange('https://discord.com/api/oauth2/token', {
      client_id: c.DISCORD_CLIENT_ID!,
      client_secret: c.DISCORD_CLIENT_SECRET!,
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.#callback('discord'),
    });
    return this.#discord('users/@me', `Bearer ${access}`);
  }

  async #discord(path: string, authorization: string): Promise<PlayerDoc['discord']> {
    const user = discordUser.parse(await this.#json(`https://discord.com/api/v10/${path}`, { headers: { authorization } }));
    return {
      id: user.id,
      username: user.username,
      name: user.global_name || user.username,
      avatarUrl: discordPicture(user.id, user.avatar),
      checkedAt: this.#now(),
    };
  }

  async #robloxIdentity(code: string, verifier: string): Promise<RobloxAccount> {
    const c = this.#config;
    const access = await this.#exchange('https://apis.roblox.com/oauth/v1/token', {
      client_id: c.ROBLOX_CLIENT_ID!,
      client_secret: c.ROBLOX_CLIENT_SECRET!,
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
    });
    const user = z
      .object({ sub: z.string(), preferred_username: z.string(), name: z.string().nullish() })
      .parse(await this.#json('https://apis.roblox.com/oauth/v1/userinfo', { headers: { authorization: `Bearer ${access}` } }));
    return {
      id: user.sub,
      username: user.preferred_username,
      displayName: user.name || user.preferred_username,
    };
  }

  async #exchange(url: string, form: Record<string, string>): Promise<string> {
    const body = await this.#json(url, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
    });
    return z.object({ access_token: z.string() }).parse(body).access_token;
  }

  async #json(url: string, init?: RequestInit): Promise<unknown> {
    const response = await this.#fetch(url, { ...init, signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (!response?.ok) {
      throw new UserError('provider_down', `${new URL(url).hostname} did not answer. Try again.`, 502);
    }
    return response.json();
  }

  // ------------------------------------------------------------ accounts

  async #signIn(discord: PlayerDoc['discord']): Promise<PlayerDoc> {
    const now = this.#now();
    for (let tries = 1; ; tries++) {
      const existing = await this.#store.players.findOne({ 'discord.id': discord.id });
      if (existing) {
        this.log('account', 'signedIn', { who: discord.name });
        return this.#people.update(existing._id, { $set: { discord, lastSeenAt: now } });
      }
      const doc = newPlayer(randomUUID(), await this.#store.newNumber(), discord, now);
      try {
        await this.#people.add(doc);
        this.log('account', 'newPlayer', { who: discord.name });
        return doc;
      } catch (error) {
        // Somebody else drew the same ID in the same moment, or this account signed in twice at once.
        if ((error as { code?: number }).code !== 11000 || tries === 5) throw error;
      }
    }
  }

  /** Brings the Discord name and picture and the Roblox avatar up to date, at most once a day. */
  async refreshLooks(doc: PlayerDoc): Promise<PlayerDoc> {
    const now = this.#now();
    const { discord, roblox } = doc;
    const bot = this.#config.DISCORD_BOT_TOKEN;
    const wantsDiscord = !!bot && /^\d+$/.test(discord.id) && now - discord.checkedAt >= LOOKS_MS;
    const wantsBody = !!roblox && (!roblox.bodyUrl || now - roblox.avatarAt >= LOOKS_MS);
    if (!wantsDiscord && !wantsBody) return doc;
    if (now - (this.#asked.get(doc._id) ?? -Infinity) < LOOKS_RETRY_MS) return doc;
    if (this.#asked.size > 5_000) this.#asked.clear();
    this.#asked.set(doc._id, now);
    const [fresh, bodyUrl] = await Promise.all([
      wantsDiscord ? this.#discord(`users/${discord.id}`, `Bot ${bot}`).catch(() => null) : null,
      wantsBody ? this.#body(roblox.id) : '',
    ]);
    // Only what failed has to wait before it is asked for again.
    if ((fresh || !wantsDiscord) && (bodyUrl || !wantsBody)) this.#asked.delete(doc._id);
    if (!fresh && !bodyUrl) return doc;
    // Someone may have unlinked or changed Roblox while we were waiting.
    const same = bodyUrl && (await this.#people.get(doc._id))?.roblox?.id === roblox?.id;
    if (!fresh && !same) return doc;
    return this.#people.update(doc._id, {
      $set: { ...(fresh ? { discord: fresh } : {}), ...(same ? { 'roblox.bodyUrl': bodyUrl, 'roblox.avatarAt': now } : {}) },
    });
  }

  /** The avatar is left for `refreshLooks`, so nobody waits for a picture to be linked. */
  /** `checked` is off when an owner links somebody by hand, who then vouches for them. */
  async link(playerId: string, identity: RobloxAccount, checked = true): Promise<PlayerDoc> {
    if (!/^[A-Za-z0-9_]{3,20}$/.test(identity.username)) {
      throw new UserError('roblox_name', 'ER:LC commands cannot reach that username, so this account cannot be used here.');
    }
    if (checked) await this.#allowed(identity.id);
    const now = this.#now();
    this.#asked.delete(playerId);
    try {
      const doc = await this.#people.update(playerId, { $set: { roblox: { ...identity, bodyUrl: '', linkedAt: now, avatarAt: now } } });
      this.log('account', 'linked', { who: this.#people.card(doc).name, roblox: identity.username });
      return doc;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        throw new UserError('roblox_taken', 'That Roblox account is already linked to another HARDPVP player.', 409);
      }
      throw error;
    }
  }

  /** What owners ask of a Roblox account before it can play here. */
  async #allowed(robloxId: string): Promise<void> {
    const { minAccountDays, robloxGroup } = rules;
    if (minAccountDays > 0) {
      const { created } = z.object({ created: z.string() }).parse(await this.#json(`https://users.roblox.com/v1/users/${robloxId}`));
      if (this.#now() - Date.parse(created) < minAccountDays * 86_400_000) {
        throw new UserError('young_account', `That Roblox account is too new. It has to be ${minAccountDays} days old.`, 403);
      }
    }
    if (robloxGroup) {
      const { data } = z
        .object({ data: z.array(z.object({ group: z.object({ id: z.number() }) })) })
        .parse(await this.#json(`https://groups.roblox.com/v1/users/${robloxId}/groups/roles`));
      if (!data.some(({ group }) => String(group.id) === robloxGroup)) {
        throw new UserError('not_in_group', 'Join our Roblox Group first, then link again.', 403);
      }
    }
  }

  async findRoblox(username: string): Promise<RobloxAccount> {
    const found = z
      .object({ data: z.array(z.object({ id: z.number(), name: z.string(), displayName: z.string().nullish() })) })
      .parse(
        await this.#json('https://users.roblox.com/v1/usernames/users', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ usernames: [username.trim()], excludeBannedUsers: true }),
        }),
      ).data[0];
    if (!found) throw new UserError('roblox_missing', 'There is no Roblox account with that username.', 404);
    return { id: String(found.id), username: found.name, displayName: found.displayName || found.name };
  }

  /** Adds the name shown next to the username. It is a nicety, so linking works without it. */
  async named(roblox: { id: string; username: string }): Promise<RobloxAccount> {
    const found = await this.findRoblox(roblox.username).catch(() => null);
    return found?.id === roblox.id ? found : { ...roblox, displayName: roblox.username };
  }

  async #body(robloxId: string): Promise<string> {
    const url = address('https://thumbnails.roblox.com/v1/users/avatar', {
      userIds: robloxId,
      size: '720x720',
      format: 'Png',
      isCircular: 'false',
    });
    const parsed = z
      .object({ data: z.array(z.object({ imageUrl: z.string().nullish() })) })
      .safeParse(await this.#json(url).catch(() => null));
    return parsed.success ? (parsed.data.data[0]?.imageUrl ?? '') : '';
  }

  // ------------------------------------------------------------ the Store's reviewers

  /** One account that is linked to no real Discord or Roblox account, so it can never be in the game server. */
  async reviewSignIn(code: string): Promise<{ token: string; me: Me }> {
    const wanted = this.#config.REVIEW_CODE;
    if (!wanted || !same(hash(code), hash(wanted))) throw new UserError('review_wrong', 'That code is not right.', 403);
    let doc = await this.#signIn({ id: 'store-review', username: 'store.reviewer', name: 'Store Reviewer', avatarUrl: '', checkedAt: this.#now() });
    // No Roblox account has the ID 0.
    if (!doc.roblox) doc = await this.link(doc._id, { id: '0', username: 'StoreReviewer', displayName: 'Store Reviewer' }, false);
    return { token: await this.#newSession(doc._id), me: this.#people.me(doc) };
  }

  // ------------------------------------------------------------ test players

  async devSignIn(input: { name: string; robloxId: string }): Promise<{ token: string; me: Me }> {
    if (!this.#config.DEV_LOGIN) throw new UserError('not_found', 'Not found', 404);
    let doc = await this.#signIn({ id: `dev-${input.robloxId}`, username: input.name, name: input.name, avatarUrl: '', checkedAt: this.#now() });
    if (!doc.roblox) {
      doc = await this.link(doc._id, { id: input.robloxId, username: input.name, displayName: input.name });
    }
    return { token: await this.#newSession(doc._id), me: this.#people.me(doc) };
  }
}

function address(base: string, query: Record<string, string>): string {
  return `${base}?${new URLSearchParams(query).toString()}`;
}

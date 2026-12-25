import { createRequire } from 'node:module';
import { expect, test } from 'vitest';

type Env = Record<string, string | undefined>;
const { plan } = createRequire(import.meta.url)('../../../deploy/index.js') as {
  plan(env: Env, key: string): { backend: Env; bot: Env | null; notes: string[] };
};

const base = { MONGODB_URI: 'mongodb://cluster', PUBLIC_URL: 'https://hardpvp.example', PORT: '20049' };
const one = { ...base, DISCORD_CLIENT_ID: 'rock', DISCORD_CLIENT_SECRET: 'rock-secret', DISCORD_BOT_TOKEN: 'rock-token' };

test('one Discord application signs players in and runs the bot', () => {
  const { backend, bot, notes } = plan({ ...one, DISCORD_GUILD_ID: '1', ERLC_SERVER_KEY: 'game', ROBLOX_CLIENT_SECRET: 'r' }, 'k');
  expect(backend).toMatchObject({ DISCORD_CLIENT_ID: 'rock', DISCORD_BOT_TOKEN: 'rock-token', BOT_PORT: '20127', BOT_KEY: 'k' });
  expect(bot).toMatchObject({
    DISCORD_CLIENT_ID: 'rock',
    DISCORD_CLIENT_SECRET: 'rock-secret',
    DISCORD_TOKEN: 'rock-token',
    DISCORD_GUILD_ID: '1',
    MONGODB_URI: 'mongodb://cluster',
    GAME_URL: 'http://127.0.0.1:20049',
    GAME_KEY: 'k',
    HOST: '127.0.0.1',
    PORT: '20127',
  });
  expect(bot!.SESSION_SECRET).toHaveLength(64);
  expect(notes).toEqual([]);
  // The bot has no business with the keys of the game.
  expect(Object.keys(bot!).filter((name) => /ERLC|ROBLOX|LIVEKIT/.test(name))).toEqual([]);
});

test('npm has a folder it can write to when the bot updates itself', () => {
  const settings = { ...one, DISCORD_GUILD_ID: '1', HOME: '/not/there' };
  expect(plan(settings, 'k').bot!.npm_config_cache).toMatch(/[\\/]deploy[\\/]\.npm$/);
  expect(plan({ ...settings, npm_config_cache: '/cache' }, 'k').bot!.npm_config_cache).toBe('/cache');
});

test('without a server to serve, only the backend runs', () => {
  const { backend, bot } = plan(one, 'k');
  expect(bot).toBeNull();
  expect(backend.BOT_PORT).toBeUndefined();
  expect(backend.BOT_KEY).toBeUndefined();
});

const old = {
  BOT_DISCORD_CLIENT_ID: 'rock',
  BOT_DISCORD_CLIENT_SECRET: 'rock-secret',
  BOT_DISCORD_TOKEN: 'rock-token',
  BOT_DISCORD_GUILD_ID: '1',
};

test('a host still set up with two applications keeps working, and is told', () => {
  const { backend, bot, notes } = plan(
    { ...base, DISCORD_CLIENT_ID: 'app', DISCORD_CLIENT_SECRET: 'app-secret', DISCORD_BOT_TOKEN: 'app-token', ...old },
    'k'
  );
  expect(backend).toMatchObject({ DISCORD_CLIENT_ID: 'app', DISCORD_CLIENT_SECRET: 'app-secret', DISCORD_BOT_TOKEN: 'app-token' });
  expect(bot).toMatchObject({ DISCORD_CLIENT_ID: 'rock', DISCORD_CLIENT_SECRET: 'rock-secret', DISCORD_TOKEN: 'rock-token' });
  expect(notes).toHaveLength(1);
});

test('the lines of the bot alone are enough for the app too', () => {
  const { backend, notes } = plan({ ...base, ...old }, 'k');
  expect(backend).toMatchObject({ DISCORD_CLIENT_ID: 'rock', DISCORD_CLIENT_SECRET: 'rock-secret', DISCORD_BOT_TOKEN: 'rock-token' });
  expect(notes).toEqual([]);
});

test('the bot always uses the cluster of the game, and its optional settings reach it', () => {
  const { bot, notes } = plan({ ...one, DISCORD_GUILD_ID: '1', BOT_MONGODB_URI: 'mongodb://other', BOT_TWITCH_CLIENT_ID: 't' }, 'k');
  expect(bot).toMatchObject({ MONGODB_URI: 'mongodb://cluster', TWITCH_CLIENT_ID: 't' });
  expect(notes).toHaveLength(1);
});

// Runs on the host. Downloads the newest backend from the project's GitHub release, checks it and starts it.
// Restarting the server is all an update takes. If GitHub cannot be reached, the last copy is used.
// With DISCORD_GUILD_ID in .env it also runs RockHard Bot, as a process of its own in the folder "bot".
// This file does not update itself: a new version is uploaded to the host by hand. Its tests are in apps/server/test.
'use strict';
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');

const RELEASE = 'https://github.com/ABDUALLAH-1/HARDPVP_APP/releases/latest/download';
const FILE = path.join(__dirname, 'server.mjs');
const REPO = 'ABDUALLAH-1/HARDPVP_APP';
const BOT = path.join(__dirname, 'bot');
const BOT_MEMORY_MB = 200;

function readEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match && match[2] && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
    }
  }
}

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

async function get(name) {
  const response = await fetch(`${RELEASE}/${name}`, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function refresh() {
  const wanted = (await get('server.mjs.sha256')).toString('utf8').trim().split(/\s+/)[0];
  if (fs.existsSync(FILE) && sha256(fs.readFileSync(FILE)) === wanted) return console.log('Backend is up to date');
  const data = await get('server.mjs');
  if (sha256(data) !== wanted) throw new Error('The download does not match its checksum');
  fs.writeFileSync(`${FILE}.new`, data);
  fs.renameSync(`${FILE}.new`, FILE);
  console.log('Backend updated');
}

/** Keeps the address answering while something still has to be set up, and says what in the console. */
function explain(error) {
  console.error('\nHARDPVP could not start.');
  console.error(error && error.message ? error.message : error);
  http
    .createServer((_, response) => {
      response.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('HARDPVP is being set up. The server console says what is missing.');
    })
    .listen(Number(process.env.PORT) || 20049, '0.0.0.0');
}

/**
 * Turns the settings of the host into what the backend and the bot each get. Both use one Discord application and one
 * database cluster. `bot` is null when there is no bot to run. `notes` is for the console.
 */
function plan(env, key) {
  const notes = [];
  // Before both used RockHard Bot, the bot had lines of its own in .env. They still work until they are removed.
  const shared = { id: env.DISCORD_CLIENT_ID, secret: env.DISCORD_CLIENT_SECRET };
  const old = { id: env.BOT_DISCORD_CLIENT_ID, secret: env.BOT_DISCORD_CLIENT_SECRET };
  const signIn = shared.id ? shared : old;
  const dashboard = old.id ? old : shared;
  const guild = env.BOT_DISCORD_GUILD_ID || env.DISCORD_GUILD_ID;
  const token = env.BOT_DISCORD_TOKEN || (guild && env.DISCORD_BOT_TOKEN);
  if (shared.id && old.id && shared.id !== old.id) {
    notes.push('The app and the bot use two Discord applications. docs/SETUP.md says how to use RockHard Bot for both.');
  }
  if (env.BOT_MONGODB_URI) notes.push('BOT_MONGODB_URI is not used. The bot has its own database in the cluster of MONGODB_URI.');

  const backend = {
    NODE_ENV: 'production',
    DISCORD_CLIENT_ID: signIn.id,
    DISCORD_CLIENT_SECRET: signIn.secret,
    DISCORD_BOT_TOKEN: env.DISCORD_BOT_TOKEN || env.BOT_DISCORD_TOKEN,
  };
  if (!token) return { backend: defined(backend), bot: null, notes };

  backend.BOT_PORT = env.BOT_PORT || '20127';
  backend.BOT_KEY = key;
  const bot = {};
  for (const name of ['PATH', 'HOME', 'TZ', 'LANG', 'TMPDIR', 'PUBLIC_URL']) bot[name] = env[name];
  // Optional settings such as BOT_TWITCH_CLIENT_ID. The game's own keys are not passed on.
  for (const [name, value] of Object.entries(env)) if (name.startsWith('BOT_')) bot[name.slice(4)] = value;
  Object.assign(bot, {
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: backend.BOT_PORT,
    MONGODB_URI: env.MONGODB_URI,
    DISCORD_TOKEN: token,
    DISCORD_CLIENT_ID: dashboard.id,
    DISCORD_CLIENT_SECRET: dashboard.secret,
    DISCORD_GUILD_ID: guild,
    // How the bot asks the backend about Players.
    GAME_URL: `http://127.0.0.1:${env.PORT || 20049}`,
    GAME_KEY: key,
    // The bot updates itself with npm, and the home folder that the host names does not exist.
    npm_config_cache: env.npm_config_cache || path.join(__dirname, '.npm'),
  });
  // The bot shares the 400 MB of the host with the game.
  bot.CARD_MEMORY_LIMIT_MB ||= '260';
  // Made from the token, so there is one thing less to set up. A new token signs everyone out of the dashboard.
  bot.SESSION_SECRET ||= crypto.createHmac('sha256', token).update('rockhard-session').digest('hex');
  delete bot.KEY;
  return { backend: defined(backend), bot: defined(bot), notes };
}

const defined = (env) => Object.fromEntries(Object.entries(env).filter(([, value]) => value));

/** The first install. After that, bot/deploy/start.mjs keeps the bot up to date. */
async function installBot() {
  if (fs.existsSync(path.join(BOT, 'deploy', 'start.mjs'))) return;
  const answer = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=50`, {
    headers: { 'user-agent': 'hardpvp', accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(30000),
  });
  if (!answer.ok) throw new Error(`GitHub answered HTTP ${answer.status}`);
  const assets = (await answer.json()).flatMap((release) => release.assets);
  const updater = assets.find((asset) => asset.name === 'rockhard-updater.mjs');
  if (!updater) throw new Error('RockHard Bot has no release yet');
  const code = Buffer.from(
    await (await fetch(updater.browser_download_url, { signal: AbortSignal.timeout(60000) })).arrayBuffer()
  );
  if (updater.digest !== `sha256:${sha256(code)}`) throw new Error('The download does not match its checksum');
  fs.mkdirSync(BOT, { recursive: true });
  const file = path.join(BOT, 'install.mjs');
  fs.writeFileSync(file, code);
  try {
    const { updateToLatest } = await import(pathToFileURL(file).href);
    await updateToLatest(BOT, { repo: REPO });
  } finally {
    fs.rmSync(file, { force: true });
  }
}

/** Keeps the bot running. Whatever happens to it, the game goes on. */
function runBot(env) {
  let wait = 5000;
  let child = null;
  process.on('exit', () => child && child.kill('SIGTERM'));
  const again = (why) => {
    console.error(`RockHard Bot ${why}. Trying again in ${wait / 1000} seconds.`);
    setTimeout(launch, wait);
    wait = Math.min(wait * 2, 300000);
  };
  const launch = () =>
    installBot().then(
      () => {
        const since = Date.now();
        child = spawn(process.execPath, [`--max-old-space-size=${BOT_MEMORY_MB}`, 'deploy/start.mjs'], {
          cwd: BOT,
          env,
          stdio: ['ignore', 'inherit', 'inherit'],
        });
        child.on('error', (error) => console.error(error.message));
        child.on('close', (code) => {
          child = null;
          if (Date.now() - since > 60000) wait = 5000;
          again(`stopped (${code})`);
        });
      },
      (error) => again(`could not be installed: ${error.message}`)
    );
  void launch();
}

async function start() {
  readEnv();
  // A new key every time: only these two processes ever know it.
  const { backend, bot, notes } = plan(process.env, crypto.randomBytes(32).toString('hex'));
  for (const note of notes) console.warn(note);
  Object.assign(process.env, backend);
  try {
    await refresh();
  } catch (error) {
    if (!fs.existsSync(FILE)) return explain(new Error(`The backend could not be downloaded: ${error.message}`));
    console.error(`Using the backend already here. ${error.message}`);
  }
  await import(pathToFileURL(FILE).href).catch(explain);
  if (bot) runBot(bot);
}

// Not `require.main`: a hosting panel may load this file from a script of its own.
if (process.env.VITEST) module.exports = { plan };
else void start();

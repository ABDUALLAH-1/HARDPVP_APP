// Runs on the host. Downloads the newest backend from the project's GitHub release, checks it and starts it.
// Restarting the server is all an update takes. If GitHub cannot be reached, the last copy is used.
// With BOT_DISCORD_TOKEN in .env it also runs RockHard Bot, as a process of its own in the folder "bot".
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

/** The settings of the bot. BOT_DISCORD_TOKEN is its DISCORD_TOKEN, and so on. The game's own keys are not passed on. */
function botEnv() {
  const env = {};
  for (const name of ['PATH', 'HOME', 'TZ', 'LANG', 'TMPDIR', 'MONGODB_URI', 'PUBLIC_URL']) {
    if (process.env[name]) env[name] = process.env[name];
  }
  for (const [name, value] of Object.entries(process.env)) {
    if (name.startsWith('BOT_')) env[name.slice(4)] = value;
  }
  env.NODE_ENV = 'production';
  env.HOST = '127.0.0.1';
  // The bot shares the 400 MB of the host with the game.
  env.CARD_MEMORY_LIMIT_MB ||= '260';
  // Made from the token, so there is one thing less to set up. A new token signs everyone out of the dashboard.
  env.SESSION_SECRET ||= crypto.createHmac('sha256', env.DISCORD_TOKEN).update('rockhard-session').digest('hex');
  return env;
}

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
function runBot() {
  let wait = 5000;
  let child = null;
  process.on('exit', () => child && child.kill('SIGTERM'));
  const again = (why) => {
    console.error(`RockHard Bot ${why}. Trying again in ${wait / 1000} seconds.`);
    setTimeout(start, wait);
    wait = Math.min(wait * 2, 300000);
  };
  const start = () =>
    installBot().then(
      () => {
        const since = Date.now();
        child = spawn(process.execPath, [`--max-old-space-size=${BOT_MEMORY_MB}`, 'deploy/start.mjs'], {
          cwd: BOT,
          env: botEnv(),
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
  void start();
}

(async () => {
  readEnv();
  const withBot = Boolean(process.env.BOT_DISCORD_TOKEN);
  if (withBot) process.env.BOT_PORT ||= '20127';
  process.env.NODE_ENV = 'production';
  try {
    await refresh();
  } catch (error) {
    if (!fs.existsSync(FILE)) return explain(new Error(`The backend could not be downloaded: ${error.message}`));
    console.error(`Using the backend already here. ${error.message}`);
  }
  await import(pathToFileURL(FILE).href).catch(explain);
  if (withBot) runBot();
})();

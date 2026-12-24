// Runs on the host. Downloads the newest backend from the project's GitHub release, checks it and starts it.
// Restarting the server is all an update takes. If GitHub cannot be reached, the last copy is used.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');

const RELEASE = 'https://github.com/ABDUALLAH-1/HARDPVP_APP/releases/latest/download';
const FILE = path.join(__dirname, 'server.mjs');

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

(async () => {
  readEnv();
  process.env.NODE_ENV = 'production';
  try {
    await refresh();
  } catch (error) {
    if (!fs.existsSync(FILE)) return explain(new Error(`The backend could not be downloaded: ${error.message}`));
    console.error(`Using the backend already here. ${error.message}`);
  }
  await import(pathToFileURL(FILE).href).catch(explain);
})();

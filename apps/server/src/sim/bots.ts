import { WebSocket } from 'ws';
import type { FightRules, MatchView, ServerMessage } from '@hardpvp/shared';

/**
 * Fills the simulated server with players who have the app, search for matches, vote and fight.
 * Needs the backend with DEV_LOGIN=true and the simulator. For trying the app without other people.
 */
const API = process.env.API_URL ?? 'http://localhost:20049';
const SIM = process.env.SIM_URL ?? 'http://localhost:20100';
const COUNT = Number(process.env.BOTS ?? 5);
const SKILL = Number(process.env.BOT_SKILL ?? 0.5);
const FIGHT_MS = Number(process.env.BOT_FIGHT_MS ?? 9_000);
const NAMES = ['Kareem_X', 'ShadowAce', 'NileViper', 'Zayn404', 'FrostByte', 'MidoKills', 'RexTheFox', 'LunaStrike', 'Omar_GG', 'BlitzKid', 'Venomous7', 'SandStorm'];

const post = async (base: string, path: string, body: unknown, token = ''): Promise<any> => {
  const response = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return response.json();
};
const sim = (body: unknown) => post(SIM, '/sim', body);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function bot(name: string, robloxId: string): Promise<void> {
  const { token, me } = await post(API, '/v1/dev/sign-in', { name, robloxId });
  const { rules } = (await (await fetch(`${API}/v1/fight-rules`, { headers: { authorization: `Bearer ${token}` } })).json()) as { rules: FightRules };
  await post(API, '/v1/fight-rules/accept', { version: rules.version }, token);
  await sim({ do: 'join', id: robloxId, name });
  const socket = new WebSocket(`${API.replace('http', 'ws')}/ws`);
  let id = 0;
  let match: MatchView | null = null;
  let queued = false;
  /** In somebody's Private Match, so they search for nothing. */
  let waiting = false;
  let inServer = false;
  let handled = '';
  const ask = (message: object) => socket.send(JSON.stringify({ ...message, id: ++id }));
  socket.on('open', () => socket.send(JSON.stringify({ t: 'auth', token, surface: 'overlay' })));
  socket.on('message', (data) => {
    const m = JSON.parse(String(data)) as ServerMessage;
    if (m.t === 'hello' || m.t === 'me') inServer = m.me.inServer;
    if (m.t === 'queue') queued = m.queue !== null;
    if (m.t === 'party') for (const i of m.invites) ask({ t: 'party.accept', partyId: i.partyId });
    if (m.t === 'private') {
      for (const i of m.invites) ask({ t: 'private.join', code: i.code });
      const seats = [0, 1].map((team) => m.room?.members.filter((p) => p.team === team).length ?? 0);
      waiting = m.room !== null;
      if (m.room?.members.find((p) => p.id === me.id)?.team === null) ask({ t: 'private.team', team: seats[1]! <= seats[0]! ? 1 : 0 });
    }
    if (m.t === 'friends') for (const f of m.friends.received) ask({ t: 'friend.accept', playerId: f.id });
    if (m.t === 'match') void play((match = m.match));
  });
  const play = async (m: MatchView | null) => {
    if (!m) return;
    const key = `${m.id}:${m.phase}:${m.round}:${m.liveSince}`;
    if (key === handled) return;
    handled = key;
    await wait(400 + Math.random() * 1_500);
    if (m.phase === 'accept') ask({ t: 'match.accept' });
    if (m.phase === 'vote') ask({ t: 'match.vote', arenaId: m.vote!.options[Math.floor(Math.random() * m.vote!.options.length)]!.id });
    if (m.phase === 'finished') ask({ t: 'match.close' });
    while (match?.id === m.id && match.phase === 'live' && match.round === m.round) {
      await wait(FIGHT_MS * (0.5 + Math.random()));
      const now = match as MatchView | null;
      if (now?.id !== m.id || now.phase !== 'live' || now.round !== m.round) return;
      const own = now.players.find((p) => p.id === me.id);
      const enemies = now.players.filter((p) => p.team !== now.yourTeam && p.alive && !p.forfeited);
      const target = enemies[Math.floor(Math.random() * enemies.length)];
      if (!own?.alive || !target || Math.random() > SKILL) continue;
      const { players } = await sim({ do: 'none' });
      const victim = players.find((p: { name: string }) => p.name === target.name);
      if (victim) await sim({ do: 'kill', killer: robloxId, victim: victim.id });
    }
  };
  setInterval(() => {
    if (!inServer || queued || waiting || match || Math.random() > 0.5) return;
    const modes = Math.random() < 0.6 ? ['1v1'] : ['1v1', '2v2'];
    ask({ t: 'queue.join', modes, ranked: true });
  }, 3_000);
}

for (let i = 0; i < COUNT; i++) await bot(NAMES[i % NAMES.length]!, String(5_000 + i));
console.log(`${COUNT} players are in the simulated server`);

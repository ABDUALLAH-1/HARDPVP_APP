// Prepares the simulated server for a try-out: an owner who accepted the Fight Rules, a hub, four maps and an event.
// Prints the owner's sign-in token. Needs the simulator and a backend with DEV_LOGIN=true.
const API = process.env.API_URL ?? 'http://localhost:20049';
const SIM = process.env.SIM_URL ?? 'http://localhost:20100';
const post = async (base, path, body, token) => {
  const response = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${path}: ${data.message}`);
  return data;
};
await post(SIM, '/sim', { do: 'join', id: '1', name: 'HardOwner' });
const { token } = await post(API, '/v1/dev/sign-in', { name: 'HardOwner', robloxId: '1' });
const act = (action, body) => post(API, `/v1/admin/do/${action}`, body, token);
// Otherwise the first page in the game asks for it, and not the menu.
const { rules } = await (await fetch(`${API}/v1/fight-rules`, { headers: { authorization: `Bearer ${token}` } })).json();
await post(API, '/v1/fight-rules/accept', { version: rules.version }, token);
// The game server is asked rarely while it is empty, so it takes a moment until the backend sees the owner.
for (let tries = 0; ; tries++) {
  try {
    await act('settings', { multiTarget: true });
    await act('setHub', { robloxId: '1' });
    break;
  } catch (error) {
    if (tries > 60) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
const picture = (back, front, shape) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 5'><rect width='8' height='5' fill='${back}'/><path d='${shape}' fill='${front}'/></svg>`)}`;
const maps = [
  ['Rooftops', '#26323f', '#54687c', 'M0 5V3h1V2h1v1h1V1h2v2h1V2h1v3z'],
  ['Junkyard', '#3a2c22', '#7c5a3e', 'M0 5l1-2 1 1 1-2 2 1 1-2 2 3v1z'],
  ['Harbour', '#17343d', '#3f7f8c', 'M0 5V4l3-1 1 1 2-2 2 1v2z'],
  ['Airfield', '#30343a', '#8b9099', 'M3 5l1-5h.4l1 5z'],
];
for (const [index, [name, back, front, shape]] of maps.entries()) {
  const x = 0.2 + 0.2 * index;
  const line = (offset) => [0, 1, 2].map((i) => ({ kind: 'map', x: x + offset, y: 0.3 + i * 0.002 }));
  await act('saveArena', {
    id: null,
    arena: { name, imageUrl: picture(back, front, shape), modes: ['1v1', '2v2', '3v3'], radius: 200, spawns: [line(0), line(0.02)] },
  });
}
await act('saveEvent', {
  id: null,
  event: {
    title: 'Friday night 1v1 cup',
    description: 'Sixteen players, best of 5, one evening.',
    mode: '1v1',
    startsAt: Date.now() + 3 * 86_400_000,
    published: true,
    signUp: true,
    maxTeams: 16,
    prize: 'A role on Discord',
  },
});
console.log(token);

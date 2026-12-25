# HARDPVP

Ranked 1v1, 2v2 and 3v3 fights in one ER:LC private server. A Windows app finds opponents, moves both sides to the map, keeps the score over a best of 5 and updates everyone's rank, as an overlay on top of Roblox.

![The menu that opens on F1](docs/images/menu.jpg)

![Every rank, from Bronze to HARDINET](docs/ranks/all.png)

- **Setting it up (Arabic):** [docs/SETUP.md](docs/SETUP.md)
- **How it works and the rules it follows:** [docs/PLAN.md](docs/PLAN.md)
- **The Discord bot:** [docs/BOT.md](docs/BOT.md)
- **What the words mean:** [CONTEXT.md](CONTEXT.md)
- **Why it is built this way:** [docs/adr](docs/adr)

## Try it without Roblox

You need Node.js 20 or newer and a MongoDB server. This runs the real backend and interface against a simulated ER:LC server with automated players.

```bash
npm install
```

```bash
npm run dev:sim
```

```bash
MONGODB_URI=mongodb://127.0.0.1:27017 DEV_LOGIN=true ERLC_SERVER_KEY=x ERLC_API_URL=http://127.0.0.1:20100 npm run dev:server
```

```bash
npm run dev:desktop
```

```bash
node tools/seed.mjs
```

```bash
npm run bots -w @hardpvp/server
```

`tools/seed.mjs` prints a sign-in token for the test owner. In the browser console at `http://localhost:5173/?as=owner`, run `localStorage.setItem('session:owner', '<token>')`, then open `http://localhost:5173/?as=owner&surface=overlay`.

## Tests

```bash
npm test
```

Tests that need a database run when `TEST_MONGODB_URI` is set, or when `MONGOD` points at a `mongod` program. Every push also runs the packaged app on a real Windows desktop, with a small window standing in for Roblox.

## Releasing

Raise `version` in `apps/desktop/src-tauri/tauri.conf.json` and merge to the default branch. When the checks pass, GitHub publishes the installer and the backend. Installed apps offer the update by themselves, and the host picks up the backend on its next restart.

The Discord bot in `bot/` has its own releases, published when that folder changes on the default branch.

HARDPVP is a community project. It is not made or endorsed by Roblox or Police Roleplay Community.

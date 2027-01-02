# HARDPVP

Ranked 1v1, 2v2 and 3v3 fights in one ER:LC private server. A Windows app finds opponents, moves both sides to the map, keeps the score over a best of 5 and updates everyone's rank, as an overlay on top of Roblox. RockHard Bot runs the Discord server that belongs to it.

![The menu that opens on F1](docs/images/menu.jpg)

![Every rank, from Bronze to HARDINET](docs/ranks/all.png)

## The parts

| Part | Folder | What it is |
|---|---|---|
| The app | `apps/desktop` | The Windows launcher and the overlay over Roblox (Tauri, React) |
| The backend and the website | `apps/server` | Accounts, Queues, Matches, Ranks, voice and staff tools. The only part that talks to ER:LC |
| RockHard Bot and its dashboard | `bot` | The Discord bot and its website for staff |
| The look | `packages/brand` | Logo, colors and typeface, used by all of the above |
| The staff panel | `packages/ui` | The staff pages, and the controls and texts the app and the dashboard share |
| The rules | `packages/shared` | Messages and rank maths, used by the app, the backend and the dashboard |
| The host | `deploy` | The one file that runs on the Awtad server, and its settings |
| Tools | `tools` | A try-out setup for your computer, the check on a real Windows desktop, and the [scripts that drew](tools/brand-kit/README.md) the Discord and social pictures |

Everything runs on **one Awtad server**, in **one MongoDB cluster**, with **one Discord application** (RockHard Bot), at `hardpvp.awtadlabs.com`. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) shows how the parts are linked.

## Where to read what

| You want to | Read |
|---|---|
| Set everything up, or update an older setup (Arabic) | [docs/SETUP.md](docs/SETUP.md) |
| Publish the app on the Microsoft Store (Arabic) | [docs/STORE.md](docs/STORE.md) |
| See how the parts are linked, and where a change belongs | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Know the rules, and what ER:LC forces on them | [docs/RULES.md](docs/RULES.md) |
| Know what was agreed about the Discord bot, and what comes next | [docs/BOT.md](docs/BOT.md) |
| Work on the bot | [bot/README.md](bot/README.md) |
| Know what a word means | [CONTEXT.md](CONTEXT.md) |
| Know why it is built this way | [docs/adr](docs/adr), and [bot/docs/adr](bot/docs/adr) for the bot alone |

## Try it without Roblox

You need Node.js 22 or newer and a MongoDB server on your computer. This runs the real backend and interface against a simulated ER:LC server with automated players.

1. Copy `apps/server/.env.example` to `apps/server/.env`. It is ready for this.
2. Install once:

   ```bash
   npm install
   ```
3. Start these three, each in a terminal of its own:

   ```bash
   npm run dev:sim
   ```

   ```bash
   npm run dev:server
   ```

   ```bash
   npm run dev:desktop
   ```
4. Prepare the maps and get a sign-in token for the test owner:

   ```bash
   node tools/seed.mjs
   ```
5. Add automated players:

   ```bash
   npm run bots -w @hardpvp/server
   ```
6. Open `http://localhost:5173/?as=owner`. In the browser console run `localStorage.setItem('session:owner', '<token>')`, then open `http://localhost:5173/?as=owner&surface=overlay`.

The website is at `http://localhost:20049`. The bot has its own steps in [bot/README.md](bot/README.md).

## Checks

```bash
npm run typecheck
```

```bash
npm test
```

Tests that need a database run when `TEST_MONGODB_URI` is set, or when `MONGOD` points at a `mongod` program. The bot is checked from its own folder, see [bot/README.md](bot/README.md#checks). Every push runs all of it on GitHub, and also the packaged app on a real Windows desktop, with a small window standing in for Roblox.

## Releasing

| What changed | What to do | What happens |
|---|---|---|
| The app, the backend, the website, the bot or the dashboard | Raise `version` in `apps/desktop/src-tauri/tauri.conf.json` and merge to the default branch | GitHub publishes the installer and the backend, and the bot when something of it changed. Installed apps offer the update, and the host takes the rest at its next restart |
| Anything, without a new `version` | Merge to the default branch | Nothing is published. It waits for the next version |
| `deploy/index.js` | Upload it to the host by hand and restart | It does not update itself |

HARDPVP is a community project. It is not made or endorsed by Roblox or Police Roleplay Community.

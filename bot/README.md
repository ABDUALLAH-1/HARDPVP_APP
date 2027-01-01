# RockHard Bot

The Discord bot of HARDPVP and its dashboard. It started as a copy of NightBot and serves one Discord server.
How it is linked to the app and the backend is in [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), and what was agreed about
it in [docs/BOT.md](../docs/BOT.md).

| Folder | What it is |
|---|---|
| `shared/` | Types, zod schemas, command & plugin catalogs used by both sides |
| `server/` | Discord bot (discord.js) + REST API (Fastify) + MongoDB (mongoose) + task scheduler |
| `web/` | React dashboard (Vite), served by the server from `web/dist` |

## Run it on your own computer

You need Node.js 22, a MongoDB database and a Discord application with a bot. [docs/SETUP.md](../docs/SETUP.md) shows how to
make the application. Copy `.env.example` to `.env`; every value is explained there.

On the HARDPVP host nothing here is filled in by hand: `../deploy/index.js` hands the bot what it needs. An optional setting
of the bot alone gets a line in the host's `.env` with `BOT_` in front: `BOT_LOG_LEVEL`, for example.

```powershell
npm install
npm run dev:server   # bot + API with reload
npm run dev:web      # dashboard on Vite
```

## Checks

```powershell
npm run typecheck      # builds shared/ first, so it also works on a fresh clone
npm test
npm run lint
npm run format:check   # npm run format fixes it
```

## Deploy

The bot is published together with a new version of the app, as a GitHub release of its own (`bot-<number>-<code>`), when
this folder or a package the dashboard reads changed. It must never be marked as the latest release: that is where the app,
the website and the host find the app and the backend. When the HARDPVP host restarts, `deploy/start.mjs` installs it and
starts the bot. **So a deploy is: merge with a new version, wait for both releases, restart the server.**
`../deploy/index.js` does the first install and starts the bot again if it stops.

**Going back**

- The replaced version is kept on the host in `bot/backups/<release>/` (the last 3 are kept).
- If a new version fails to start three times in a row, the previous one is restored automatically.
- To go back yourself, delete the bad release on GitHub and restart: the newest remaining release is installed.

Backups cover the app files only. The bot's data lives in MongoDB.

`npm run build && npm run package` makes the same archive locally in `release/`.

## Testing on a second bot

Test a release before it reaches your members:

1. Create a second application, such as "RockHard Bot Test", in the Discord Developer Portal and invite it to a private server.
2. Run it with its own `.env`: its own `DISCORD_*` values and **its own `MONGODB_DB_NAME`**, for example `rockhard_test`.
   Never point it at the live database.

## Data RockHard Bot keeps

- When the bot is removed from the server, everything stored for it is deleted after 30 days. Adding the bot back cancels that.
- For each Player in the server, which roles the bot gave them and their best Level. Kept when they leave, so their return is not announced as a
  new Level.
- The Members who signed up for broadcasts by DM, and what was sent.

## Who may use what

- **Bot commands:** each has a level in `shared/src/constants/commands.ts`. Moderators are members with Discord's Timeout or
  Ban permission, admins those with Administrator or Manage Server.
- **Dashboard:** `server/src/services/permissionService.ts` decides about the Plugin pages, by the role in ER:LC and by
  Discord. About the game pages the backend decides. The rule in words is in [docs/BOT.md](../docs/BOT.md#who-may-do-what).
- **Role safety:** nobody can hand out a role with Administrator or Manage Server through the bot, or one above their own.

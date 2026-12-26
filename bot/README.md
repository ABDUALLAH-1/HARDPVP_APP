# RockHard Bot

The Discord bot of HARDPVP and its dashboard. It started as a copy of NightBot and serves one Discord server.
How it is linked to the app and the backend is in [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).
What it does and why is in [docs/BOT.md](../docs/BOT.md). Setting it up is in [docs/SETUP.md](../docs/SETUP.md) (Arabic).

| Folder | What it is |
|---|---|
| `shared/` | Types, zod schemas, command & plugin catalogs used by both sides |
| `server/` | Discord bot (discord.js) + REST API (Fastify) + MongoDB (mongoose) + task scheduler |
| `web/` | React dashboard (Vite), served by the server from `web/dist` |

## Requirements

- Node.js 22+
- A MongoDB database (Atlas works; `MONGODB_DB_NAME` keeps RockHard Bot in its own database)
- A Discord application with a bot user

## Discord application setup

1. In the [Discord Developer Portal](https://discord.com/developers/applications), create an application and a bot.
2. Under **Bot → Privileged Gateway Intents**, enable **Server Members Intent** and **Message Content Intent**.
3. Under **OAuth2**, add the redirect `https://<your-domain>/api/auth/callback`.
4. Copy the bot token, client ID and client secret into `.env`.

The HARDPVP app signs players in with the same application, so the live one has a second redirect:
`https://<your-domain>/auth/discord/callback`.

## Configuration

On the HARDPVP host nothing here is filled in by hand. `../deploy/index.js` hands the bot the Discord keys, the database
cluster and the address of the backend, and makes `SESSION_SECRET` from the token. An optional setting of the bot alone
gets a line of its own in the host's `.env`, with `BOT_` in front: `BOT_LOG_LEVEL`, for example.

On your own computer, copy `.env.example` to `.env` and fill it in. The important values:

| Variable | Notes |
|---|---|
| `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | From the Developer Portal |
| `DISCORD_GUILD_ID` | The one Discord server the bot serves. It leaves any other |
| `PUBLIC_URL` | e.g. `https://hardpvp.awtadlabs.com`; also the only origin allowed by CORS |
| `MONGODB_URI`, `MONGODB_DB_NAME` | Database connection |
| `GAME_URL`, `GAME_KEY` | Optional. The HARDPVP backend and its `BOT_KEY`, for the plugins Players and Ranks |
| `SESSION_SECRET` | **Required in production**, 32+ random characters. Also encrypts the stored Discord tokens; changing it logs everyone out. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `LOG_LEVEL` | Optional, default `warn` in production |
| `CORS_ORIGINS` | Optional extra origins (comma separated) |

## Development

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

A merge to the default branch that changes this folder publishes a GitHub release (`bot-<number>-<code>`) once the checks
pass. When the HARDPVP host restarts, `deploy/start.mjs` installs it and starts the bot. **So a deploy is: merge, wait for
the release, restart the server.** `../deploy/index.js` does the first install and starts the bot again if it stops.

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

## Permissions model

- **Bot commands:** each built-in command has a level in `shared/src/constants/commands.ts`
  (`everyone`, `moderator`, `admin`). Moderators are members with Discord's Timeout or Ban permission. Admins have
  Administrator or Manage Server.
- **Dashboard:** owner and Discord admins see everything. Other members only get access through
  *Settings → Dashboard Permissions*, and only Discord admins can change those permissions.
- **Role safety:** Players, Ranks and Custom Commands never hand out roles with
  Administrator/Manage Server, and dashboard users can't configure roles above their own.

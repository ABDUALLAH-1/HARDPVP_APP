# How the parts are linked

Words are in [CONTEXT.md](../CONTEXT.md), and the reasons in [adr/](adr).

```mermaid
flowchart LR
  subgraph PC["A Player's computer"]
    App["HARDPVP app<br/>launcher and overlay"]
    Roblox
  end
  Browser["A browser"]
  subgraph Host["The Awtad server (one public port)"]
    Launcher["deploy/index.js"]
    Backend["Backend<br/>and website"]
    Bot["RockHard Bot<br/>and dashboard"]
  end
  subgraph Cluster["One MongoDB cluster"]
    Game[("hardpvp")]
    Rock[("rockhard")]
  end
  App <-->|"/v1 and /ws"| Backend
  Browser -->|"website, /dashboard"| Backend
  Backend -->|"passes on /dashboard and /api"| Bot
  Bot -->|"asks for the Players"| Backend
  Launcher -.->|starts| Backend
  Launcher -.->|starts| Bot
  Backend --- Game
  Bot --- Rock
  ERLC -->|"what players type"| Backend
  Backend <--> ERLC["ER:LC"]
  Bot <--> Discord
  App <--> LiveKit["LiveKit (voice)"]
```

## One of each

| | |
|---|---|
| **Host** | One Awtad server runs `deploy/index.js`. That file downloads the newest backend and bot from GitHub, starts both and gives each the settings it needs. |
| **Address** | `hardpvp.awtadlabs.com`, one public port. The backend answers it and passes the bot's addresses on. |
| **Database cluster** | One, from `MONGODB_URI`. The game is in the database `hardpvp` and the bot in `rockhard`, so each part changes only its own data. |
| **Discord application** | RockHard Bot. It signs Players in to the app, signs staff in to the dashboard, reads new Discord names and pictures, and is the bot in the Discord server. |
| **Look** | `packages/brand` holds the logo, colors and typeface. The app and the dashboard both build on HeroUI, Tailwind and Lucide icons, and share the staff pages and the texts in `packages/ui`. |

## Who owns what

Everything has one owner. Any other part asks the owner instead of keeping its own copy.

| | Owner | Who uses it |
|---|---|---|
| Accounts, and which Discord and Roblox accounts belong together | Backend | App, bot |
| Bars, Ranks, Matches, Clans, Events, Game Bans, Warnings, Reports, Staff Access | Backend | App, dashboard, bot |
| Everything sent to ER:LC | Backend, through one command queue | Nobody else |
| The roles it gave, saved messages, Custom Commands and settings of the Discord server | Bot | Dashboard |
| Logo, colors, typeface, the art of the Ranks | `packages/brand` | App, website, dashboard |

## The addresses

| Address | Answered by |
|---|---|
| `/`, `/legal`, `/privacy`, `/terms`, `/delete-data`, `/download`, `/site/...` | Backend: the website and its files |
| `/v1/...`, `/ws` | Backend: the app |
| `/map/...` | Backend: the pictures of the county, fetched once and kept ([ADR 0017](adr/0017-the-map-is-fetched-once-and-kept.md)) |
| `/banner/...` | Backend: Profile Banners that Players uploaded ([ADR 0019](adr/0019-uploaded-banners-are-files-of-the-backend.md)) |
| `/auth/discord/callback`, `/auth/roblox/callback` | Backend: signing in to the app |
| `/erlc/webhook` | Backend: ER:LC's Event Webhook, refused without ER:LC's signature |
| `/bot/players`, `/bot/staff`, `/bot/roles`, `/bot/desk`, `/bot/status` | Backend: only for RockHard Bot, with a key made new at each start |
| `/dashboard`, `/docs`, `/api/...`, `/assets/...` | Bot, through the backend |

The website leads to the Discord server and the dashboard. The app leads to the website and the Discord server, and to the dashboard for staff. The dashboard leads back to the website.

## How a Rank reaches Discord

1. A Ranked Match ends and the backend saves the new Bars.
2. The bot asks `/bot/players` every 15 seconds. When nothing changed, the answer is only "nothing new".
3. The Players plugin gives the Linked role and the Roblox name, and the Ranks plugin the role of the higher Level of the two Ladders.
4. A Level someone reaches for the first time is announced. Going down is silent.

The bot takes away only roles it gave. When one side is down, the other keeps working, and the bot catches up afterwards.

## How something reaches a Discord channel

The backend decides what is worth a line, and the bot has the words for it. Every 15 seconds the bot asks `/bot/desk`, writes what waits there, changes Staff Ranks, and gives or takes the roles for being in the Game Server, on Shift, on a break or on Leave. Owners pick the channels and roles in the server settings of the staff pages. See [ADR 0024](adr/0024-the-bot-fetches-what-to-do-in-discord.md).

## How staff work from two places

The staff pages exist once, in `packages/ui/src/staff`. In the app they ask the backend directly. On the dashboard they ask the bot, which passes the question to `/bot/staff` with the Discord account of whoever is signed in. The backend decides by their Staff Access in both cases, so nothing about the game is allowed or refused by the bot. See [ADR 0011](adr/0011-one-staff-panel-for-the-app-and-the-dashboard.md).

Which Discord role opens what is kept by the backend. Who has those roles is only known to the bot, which tells it through `/bot/roles` every 15 seconds. When the bot falls silent, only owners get in until it is back, while who counts as staff stays as last heard. See [ADR 0012](adr/0012-staff-access-from-discord-roles.md) and [ADR 0023](adr/0023-nothing-comes-from-er-lc-roles.md).

## Where a change belongs

| Change | Place |
|---|---|
| A rule of a Match | `apps/server/src/engine` |
| Something a running Match has to remember | Also `save` and `restore` in `apps/server/src/engine/match.ts`, or a restart loses it |
| A number or switch of the game | `packages/shared/src/settings.ts`, and its label in `packages/ui/src/staff/Rules.tsx`. If the app explains it to Players, also `PUBLIC` in the first |
| How Skill, Bars and Ranks are worked out | `packages/shared/src/skill.ts` and `ranks.ts`. Try a change with `apps/server/src/sim/ranks.ts` first |
| A live message between the app and the backend | `packages/shared/src/protocol.ts` |
| A request of the app to the backend | One entry in `packages/shared/src/app-api.ts`, answered in `apps/server/src/http/server.ts` |
| Something written about a Player | Through `apps/server/src/services/people.ts`, which tells whoever keeps a copy. The store gives others only reads |
| Game Bans and Bolos | `apps/server/src/services/sanctions.ts` |
| Who may search or play now | `apps/server/src/services/eligibility.ts` |
| Searching for a Match | `apps/server/src/services/search.ts` |
| What counts as a cheat finding | `apps/server/src/services/cheat-findings.ts` |
| Which app version the backend offers | `apps/server/src/services/app-updates.ts` |
| A page of the app, or the overlay | `apps/desktop/src/pages`, `overlay` |
| What the overlay shows or lets open, in which situation | `apps/desktop/src/screen.ts`, with its test |
| A staff page, or a control both the app and the dashboard use | `packages/ui`. Its name, what it is sent with and what it answers are in `packages/shared/src/staff-api.ts`. Who may use it, and what it does, is in `apps/server/src/services/admin.ts` |
| The Arabic of a text | `apps/desktop/src/ar.ts` for the app, `packages/ui/src/ar.ts` for the shared pages, `apps/server/src/texts/ar.ts` for what the backend says, `bot/web/src/i18n/ar-ui.ts` for the rest of the dashboard |
| A command players type in the game | `apps/server/src/services/chat.ts` |
| Something only Windows can do | `apps/desktop/src-tauri` |
| The Loading film | `apps/desktop/src/overlay/film`: `times.ts` for the moments in the music, `film.ts` for the shots, `gun.ts` for the model and its licence, `files.ts` for what is fetched meanwhile |
| What the Store sells and in which tabs | Owners change it in the Store settings. `packages/shared/src/store.ts` holds what it starts with and how a price is worked out |
| What a Discord profile shows | `apps/desktop/src/overlay/activity.ts` for the texts, `apps/desktop/src-tauri/src/discord.rs` for talking to Discord. After a change to the drawing of a Rank, run `tools/rank-pictures.mjs` |
| The website | `apps/server/src/http/website`: `home.ts` for the texts and questions, `status.ts` for the state of the server, `legal.ts` for the privacy policy and the terms, `assets` for pictures, styles and the script. The build puts them inside the backend's one file |
| What any part collects, keeps or shares about people | The same change goes in `apps/server/src/http/website/legal.ts`, with its date |
| What the bot knows about Players | `apps/server/src/services/roster.ts` gives it, `bot/server/src/services/game.ts` reads it. `apps/server/test/roster.json` is the example both are tested against |
| A plugin of the bot | `bot/shared/src/constants/plugins.ts`, then the section in `bot/server/src/db/models/GuildConfig.ts` and the page in `bot/web/src/pages/plugins` |
| A color, the logo or the art of the Ranks | `packages/brand` |
| A setting of the host | `deploy/index.js` and `deploy/.env.example` |

`bot/` has its own `package.json` and lock file, and is installed and tested on its own.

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
| **Look** | `packages/brand` holds the logo, colors and typeface. The app and the dashboard both build on HeroUI, Tailwind and Lucide icons. |

## Who owns what

Everything has one owner. Any other part asks the owner instead of keeping its own copy.

| | Owner | Who uses it |
|---|---|---|
| Accounts, and which Discord and Roblox accounts belong together | Backend | App, bot |
| Bars, Ranks, Matches, Game Bans, staff roles | Backend | App, bot |
| Everything sent to ER:LC | Backend, through one command queue | Nobody else |
| The roles it gave, saved messages, Custom Commands and settings of the Discord server | Bot | Dashboard |
| Logo, colors, typeface, the art of the Ranks | `packages/brand` | App, website, dashboard |

## The addresses

| Address | Answered by |
|---|---|
| `/`, `/legal`, `/privacy`, `/terms`, `/delete-data`, `/download`, `/site/...` | Backend: the website and its files |
| `/v1/...`, `/ws` | Backend: the app |
| `/auth/discord/callback`, `/auth/roblox/callback` | Backend: signing in to the app |
| `/bot/players` | Backend: only for RockHard Bot, with a key made new at each start |
| `/dashboard`, `/docs`, `/api/...`, `/assets/...` | Bot, through the backend |

The website leads to the Discord server and the dashboard. The app leads to the website and the Discord server, and to the dashboard for staff. The dashboard leads back to the website.

## How a Rank reaches Discord

1. A Ranked Match ends and the backend saves the new Bars.
2. The bot asks `/bot/players` every 15 seconds. When nothing changed, the answer is only "nothing new".
3. The Players plugin gives the Linked role and the Roblox name, and the Ranks plugin the role of the higher Level of the two Ladders.
4. A Level someone reaches for the first time is announced. Going down is silent.

The bot takes away only roles it gave. When one side is down, the other keeps working, and the bot catches up afterwards.

## Where a change belongs

| Change | Place |
|---|---|
| A rule of a Match | `apps/server/src/engine` |
| How Bars and Ranks are worked out | `packages/shared/src/ranks.ts` |
| A message between the app and the backend | `packages/shared/src/protocol.ts` |
| A page of the app, the overlay, the staff pages | `apps/desktop/src/pages`, `overlay`, `staff` |
| Something only Windows can do | `apps/desktop/src-tauri` |
| The website | `apps/server/src/http/website`: `home.ts` for the texts and questions, `status.ts` for the state of the server, `legal.ts` for the privacy policy and the terms, `assets` for pictures, styles and the script. The build puts them inside the backend's one file |
| What any part collects, keeps or shares about people | The same change goes in `apps/server/src/http/website/legal.ts`, with its date |
| What the bot knows about Players | `apps/server/src/services/roster.ts` gives it, `bot/server/src/services/game.ts` reads it. `apps/server/test/roster.json` is the example both are tested against |
| A plugin of the bot | `bot/shared/src/constants/plugins.ts`, then the section in `bot/server/src/db/models/GuildConfig.ts` and the page in `bot/web/src/pages/plugins` |
| A color, the logo or the art of the Ranks | `packages/brand` |
| A setting of the host | `deploy/index.js` and `deploy/.env.example` |

`bot/` has its own `package.json` and lock file, and is installed and tested on its own.

# RockHard Bot

What the Discord bot is, what it does and the order it is built in, as agreed on 25 December 2026. Vocabulary is in [CONTEXT.md](../CONTEXT.md).

## What it is

- It started as a copy of NightBot and now belongs to HARDPVP alone. Changes to one never reach the other.
- It is also how HARDPVP is known on Discord: the same application signs Players in to the app, see [ADR 0007](adr/0007-one-discord-application.md).
- It serves one Discord server, set by id. The dashboard opens straight on it, at `hardpvp.awtadlabs.com/dashboard`, in Arabic and English.
- Its Discord messages are in formal Arabic. Game words stay in English: Queue, Ranked, Match, Gold II. There is no translate button.
- It arrives configured. Every default can be edited, and put back to the original.

## Plugins

| | |
|---|---|
| On from the start | Settings, Moderation, Automod, Auto Punish, Security, Logging, Join Verification, Report, Ban Appeal, Server Backup, Welcome, Tickets, Suggestions, Giveaways, Voice, Reaction Roles, Message Builder, Custom Commands, Forms |
| There, but off | Auto Reply, Auto Slowmode, Recurring Reminders, Social Alerts, Invite Tracker |
| Left out of the copy | Levels, Economy, Roblox, Birthdays, Starboard, and the fun commands |

New ones. Players and Ranks are built and on from the start:

| Plugin | What it does |
|---|---|
| Players | Gives Players the Linked role, sets their Discord name to their Roblox name (can be turned off), and answers `/profile` with both ranks. Accounts are matched by the Discord account used in the app, so there is no `/verify`. |
| Ranks | One role per Level, from the higher of the two Ladders. None during Placement Matches. A new Level is announced; going down is silent. |
| Matches | A result for each Match, and one live message with the state of the Game Server and its Matches. |
| Leaderboards | Lists that update themselves. |
| Queue Alerts | One role per Mode for those who want it. Sent once someone has waited a minute, at most every 10 minutes per Mode. |
| Events | Announcement, sign-up for Players, a limit on places, and reminders an hour and 10 minutes before. In 2v2 and 3v3 the captain picks teammates and they confirm. Brackets come later. |
| Game Staff | Staff actions and alerts in Discord. |
| App Updates | Announces each new version of the app. |

## Rules

- **Members without linked accounts** can see and talk once they pass Join Verification. Linking opens rank roles, Event sign-up and `/profile`.
- **Bans** are separate. Whoever bans may choose both, if they are allowed to give a Game Ban.
- **Staff** come from ER:LC, and the bot keeps their Discord roles in step. It takes away only roles it gave itself, so staff who have not linked yet lose nothing. It never gives a role with Administrator.

| ER:LC | Discord | Dashboard |
|---|---|---|
| Owner, co-owner | Owner role | Everything |
| Admin | Ban, kick, timeout | The game and the Plugins, not the security settings |
| Moderator | Kick, timeout | Matches, players, Tickets and reports |
| Helper | Tickets | Read only, and replies to Tickets |

- The owner of the Discord server and its Administrators can always reach the Plugin pages. The game pages need an ER:LC role, or a place in `OWNER_DISCORD_IDS`.
- **Arenas** are recorded in the app, since staff have to stand in them. Everything else staff do in the app is on the dashboard too.

## Setup

An admin sees which existing channels and roles will be used and what is missing before anything is created. Setup only fills in settings that are empty, never changes the permissions of an existing channel, and can run again. A channel is offered once its Plugin exists, so `app-updates`, `game-alerts` and the rest of the HARDPVP group come with the later stages. `promotions` and the roles of the Levels are there now.

- **Start:** `welcome`, `rules`, `link-account`, `announcements`, `app-updates`
- **HARDPVP:** `live`, `results`, `promotions`, `leaderboards`, `events`, `queue-alerts`
- **Community:** `chat`, `clips`, `suggestions`, `giveaways`, and a voice channel that makes a room for whoever joins it
- **Help:** `support`, with four Ticket types: help, report a player, account problem, Game Ban appeal
- **Staff:** `staff-chat`, `game-alerts`, `reports`, `appeals`, `applications`, `mod-log`, `transcripts`

Protection from the start:

- **Automod** removes spam, scam links, server invites, mass mentions and dangerous files. The caps and sticker filters are off.
- **Auto Punish** gives a 1 hour timeout at 3 points and a day at 5. Automod warnings count, the timeouts it gives do not. It never bans.
- **Security** watches for raids and nukes, and the server is backed up daily.

## Dashboard

It looks and works like the HARDPVP app and website: black, white and ice, the Saira typeface, a title bar with plain words, sections held apart by lines instead of cards, and the slanted action. There is no light version.

## How it runs

- The bot and the backend share the HARDPVP host as two processes, see [ADR 0005](adr/0005-the-bot-is-its-own-process.md). The host needs plan 2 (400 MB).
- The bot asks the backend for the Players every 15 seconds, see [ADR 0008](adr/0008-the-bot-asks-for-the-list-of-players.md).
- Bot releases must never be marked as the latest release on GitHub. The app, the download page and the host all read the latest release to find the app and the backend.
- `deploy/index.js` starts the bot when `DISCORD_BOT_TOKEN` and `DISCORD_GUILD_ID` are set, installs it the first time and starts it again if it stops. It does not update itself, so the new one is uploaded to the host by hand once.
- The Discord keys and the database are the same lines in the host's `.env` that the backend uses. Optional settings of the bot alone have `BOT_` in front of their names.
- A merge to the default branch that changes `bot/` publishes a release of the bot. The host installs it at its next restart.

## Order

Each stage is tried on a private Discord server before the real one.

1. The bot with the HARDPVP brand, the 24 Plugins and Setup (built, waiting for its trial)
2. Players and Ranks (built), Game Staff
3. Matches, Leaderboards, Queue Alerts, Events, App Updates
4. Running the game from the dashboard

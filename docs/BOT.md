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
| On from the start | Settings, Security (only the Honeypot Channel), Message Builder, Custom Commands |
| Removed on 26 December 2026 | Setup, Welcome, Suggestions, Giveaways, Voice, Reaction Roles, Forms, Recurring Reminders, Social Alerts, Invite Tracker, Moderation, Automod, Auto Punish, Anti-Raid, Anti-Nuke, Quarantine, Join Verification, Server Backup, Report, Ban Appeal, Auto Slowmode, Logging, Tickets, Auto Reply, and the commands that belonged to no Plugin except `/dashboard`, `/poll` and the information ones, see [ADR 0004](../bot/docs/adr/0004-fewer-plugins-and-no-setup.md) |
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

- **Members without linked accounts** see the channels that are open to `@everyone`. The bot gives new Members no role. Linking opens rank roles, Event sign-up and `/profile`.
- **Bans** are separate. Whoever bans may choose both, if they are allowed to give a Game Ban.
- **Staff** come from ER:LC, and the bot keeps their Discord roles in step. It takes away only roles it gave itself, so staff who have not linked yet lose nothing. It never gives a role with Administrator.

| ER:LC | Discord (planned) |
|---|---|
| Owner, co-owner | Owner role |
| Admin | Ban, kick, timeout |
| Moderator | Kick, timeout |
| Helper | None |

- **The dashboard** opens for anyone with a Staff Role in ER:LC or a place in `OWNER_DISCORD_IDS`, and the game pages show what that role may do in the app. The Plugin pages open for ER:LC admins too, except Security and who may use the dashboard, which are for owners. The owner of the Discord server and its Administrators reach every Plugin page whatever they are in ER:LC.
- **Arenas** are recorded in the app, since staff have to stand in them. Everything else staff do in the app is on the dashboard too.

## Channels and roles

The bot makes no channels or roles by itself. An admin picks the ones each Plugin uses on its dashboard page, and until then that Plugin has nowhere to post.

## Protection

The bot has one protection: the **Honeypot Channel** in Security. Whoever writes in it is removed. Spam, scam links, raids, timeouts and bans are left to Discord itself: AutoMod, Raid Protection and the Staff's own permissions.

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

1. The bot with the HARDPVP brand, its Plugins (built)
2. Players and Ranks (built), Game Staff
3. Matches, Leaderboards, Queue Alerts, Events, App Updates
4. Running the game from the dashboard (built)

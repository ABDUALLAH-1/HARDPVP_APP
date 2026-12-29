# RockHard Bot

What was agreed about the Discord bot on 25 and 26 December 2026, and what is still to be built. Working on its code: [bot/README.md](../bot/README.md).

- It serves one Discord server and arrives configured. Every default can be edited and put back.
- Its Discord messages are in formal Arabic. Game words stay in English: Queue, Ranked, Match, Gold II.
- It makes no channels or roles by itself. An admin picks the ones each Plugin uses on its dashboard page, and until then that Plugin has nowhere to post.
- Protection is Discord's own: AutoMod, Raid Protection and the staff's permissions. The bot adds only the Honeypot Channel. Why so little: [ADR 0004](../bot/docs/adr/0004-fewer-plugins-and-no-setup.md).

## Who may do what

- **The dashboard** opens for anyone with Staff Access, as long as they are in the Discord server. The game pages allow exactly what that access allows in the app. The Plugin pages, Security and the settings are for owners, and for the roles owners add under Settings, Dashboard Permissions. The owner of the Discord server and its Administrators get nothing by themselves.
- **Members without linked accounts** see the channels that are open to `@everyone`. The bot gives new Members no role.
- **Roles:** the bot takes away only roles it gave itself, and never gives one with Administrator. The one exception is a Staff Rank: when staff promote or demote somebody, the old one goes, whoever gave it.
- **Arenas** are recorded in the app, since staff have to stand in them. Everything else staff do there is on the dashboard too.

## Still to be built

Each one is tried on a private Discord server before the real one.

| Plugin | What it does |
|---|---|
| Matches | A result for each Match, and one live message with the state of the Game Server and its Matches. |
| Leaderboards | Lists that update themselves. |
| Queue Alerts | One role per Mode for those who want it. Sent once someone has waited a minute, at most every 10 minutes per Mode. |
| Events | Announcement, sign-up and reminders in Discord for the Events of the app. |
| Game Staff | Answering Reports and Mod Calls and acting from Discord. What happens is written there already ([ADR 0021](adr/0021-the-bot-fetches-what-to-do-in-discord.md)). Whoever bans may choose a Discord Ban, a Game Ban or both. |
| App Updates | Announces each new version of the app. |

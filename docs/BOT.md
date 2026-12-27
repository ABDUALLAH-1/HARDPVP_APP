# RockHard Bot

What was agreed about the Discord bot on 25 and 26 December 2026, and what is still to be built. Working on its code: [bot/README.md](../bot/README.md).

- It serves one Discord server and arrives configured. Every default can be edited and put back.
- Its Discord messages are in formal Arabic. Game words stay in English: Queue, Ranked, Match, Gold II.
- It makes no channels or roles by itself. An admin picks the ones each Plugin uses on its dashboard page, and until then that Plugin has nowhere to post.
- Protection is Discord's own: AutoMod, Raid Protection and the staff's permissions. The bot adds only the Honeypot Channel. Why so little: [ADR 0004](../bot/docs/adr/0004-fewer-plugins-and-no-setup.md).

## Who may do what

- **The dashboard** opens for anyone with a Staff Role in ER:LC or a place in `OWNER_DISCORD_IDS`, as long as they are in the Discord server. The game pages allow what that role allows in the app. The Plugin pages are for ER:LC admins, and Security and the settings for owners. The owner of the Discord server and its Administrators reach every Plugin page whatever they are in ER:LC.
- **Members without linked accounts** see the channels that are open to `@everyone`. The bot gives new Members no role.
- **Roles:** the bot takes away only roles it gave itself, and never gives one with Administrator.
- **Arenas** are recorded in the app, since staff have to stand in them. Everything else staff do there is on the dashboard too.

## Still to be built

Each one is tried on a private Discord server before the real one.

| Plugin | What it does |
|---|---|
| Matches | A result for each Match, and one live message with the state of the Game Server and its Matches. |
| Leaderboards | Lists that update themselves. |
| Queue Alerts | One role per Mode for those who want it. Sent once someone has waited a minute, at most every 10 minutes per Mode. |
| Events | Announcement, sign-up and reminders in Discord for the Events of the app. |
| Game Staff | Reports, Mod Calls and staff actions in Discord. Whoever bans may choose a Discord Ban, a Game Ban or both. |
| App Updates | Announces each new version of the app. |

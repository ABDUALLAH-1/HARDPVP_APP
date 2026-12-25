# One Discord application: RockHard Bot

Signing in to the app used one Discord application and the bot another, with two sets of keys to create and keep. A Discord user id is the same in every application, so nothing needed the second one. RockHard Bot's application now does all of it: signing in to the app and to the dashboard, reading names and pictures, and the bot itself.

## Consequences

- The application has two redirects: `/auth/discord/callback` for the app and `/api/auth/callback` for the dashboard.
- A new token or a removed application stops both. A new token also signs everyone out of the dashboard, and players stay signed in to the app.
- `deploy/index.js` still accepts the older `BOT_DISCORD_...` lines, so a host keeps working until its `.env` is changed.

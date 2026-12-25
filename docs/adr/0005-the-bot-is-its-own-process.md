# The bot is its own process, behind the backend

RockHard Bot and the backend share one host with one public port, 400 MB of memory and little CPU. One process would save roughly 40 MB, but then a crash or a slow image card in the bot could stop live Matches, whose timing the backend checks ten times a second. So the bot runs as a separate process, and the backend keeps the public port and passes the dashboard's addresses on to it.

## Consequences

- The bot never opens the game's database or talks to ER:LC. It asks the backend over the host's own network ([ADR 0008](0008-the-bot-asks-for-the-list-of-players.md)), so ranks, bans and the command queue keep a single owner.
- The backend must run normally with the bot down, and the bot with the backend down.
- Ranks, results and staff changes missed while the bot was down are caught up when it returns.

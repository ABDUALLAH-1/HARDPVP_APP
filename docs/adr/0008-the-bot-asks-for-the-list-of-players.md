# The bot asks for the whole list of Players

The bot needs each Player's Discord id, Roblox name and Ranks. The backend could tell it about every change, but then every message missed while the bot was down would have to be stored and sent again. Instead the bot asks for the whole list every 15 seconds and works out the difference itself. The list has a version, and when nothing changed the answer holds nothing else.

## Consequences

- There is nothing to catch up on: the next answer is always complete.
- A change reaches Discord within about 15 seconds.
- `deploy/index.js` makes a new key at each start and gives it to both. The backend refuses `/bot/players` without it.
- `apps/server/test/roster.json` is an answer that both sides are tested against, since the bot does not share code with the backend.

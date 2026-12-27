# Build plan

What HARDPVP is made of, the rules it plays by, and the order it is built in. Vocabulary is in [CONTEXT.md](../CONTEXT.md); the reasons behind the big choices are in [adr/](./adr). How the parts are linked is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Parts

| Part | Where | What it does |
|---|---|---|
| Desktop app | `apps/desktop` | Tauri 2. A launcher window (F11 for full screen) and an overlay window that sits over Roblox. React and HeroUI for the interface. |
| Backend | `apps/server` | One Node.js process on Awtad. Accounts, matchmaking, matches, ranks, voice access, admin. The only thing that talks to ER:LC. |
| Shared | `packages/shared` | Message types, settings and rank maths used by both. |
| Brand | `packages/brand` | Logo, colors, typeface and the art of the Ranks, for the app, the website and the dashboard. |
| RockHard Bot | `bot` | The Discord bot and its dashboard, see [BOT.md](BOT.md). |
| Host | `deploy` | Downloads, starts and updates the backend and the bot on Awtad. |
| Simulator | `apps/server/src/sim` | A stand-in ER:LC server with players that move, fight and die, and the same command limit. Every match rule is tested against it. |

## Rules

- **Modes:** 1v1, 2v2, 3v3. Two Teams, ranked or unranked.
- **Match:** best of 5, so the first Team to win 3 Rounds. No time limit. One Arena for the whole Match.
- **Arena vote:** three Arenas are offered, each Team picks one, and one of the two picks is drawn at random.
- **Round:** ends when every member of a Team is dead. If both Teams die in the same second the Round is replayed.
- **Leaving:** leaving the Game Server costs the current Round, and not returning within 60 seconds forfeits the Match. Queue bans go 5 minutes, 15 minutes, 1 hour. In 2v2 and 3v3 the rest of the Team plays on.
- **Ranks:** one ladder for 1v1 and one for teams. Five placement Matches, then Bronze, Silver, Gold, Platinum, Diamond and Master with three tiers each. The ten best players past Master III hold HARDINET. No seasons.
- **Bars:** a win fills one bar and a loss empties one. A tier has 3 bars in Bronze and one more in every level, up to 8 in Master. From the third win in a row on, a win fills two. Beating a side a whole level above fills one more, and losing to them costs nothing. Nothing is lost in Bronze.
- **Search:** the closest rank first, at most 8 bars apart, growing while waiting. After a minute anyone will do.
- **Friendly Matches:** a Challenge or a Rematch starts a Match without a Queue. It is kept in the history and counts for nothing else: not for Ranks, statistics, Missions or Clans.
- **Clans:** a Ranked win is worth one point, or three when somebody from another Clan was beaten.
- **Missions:** three a week, the same for everyone, from Monday at midnight UTC. Which ones and how the Badges are earned is in `packages/shared/src/missions.ts`.
- **Events:** the leader signs up a full Party. Staff start the Event, and the strongest Teams are kept apart until late. Each place in the Bracket is called to its Match by staff, and a Match without a winner is played again.
- **Warnings:** they carry points and stop counting after a while. Reaching the limit gives a Game Ban and uses those Warnings up. Staff set all three numbers under Rules.
- **Odd results:** HARDPVP opens a Report by itself for two Players who keep trading one-sided wins and for more kills than shooting allows. It never punishes; staff decide.
- **No app, no entry:** a player without the app open is kicked after two minutes. Staff are exempt, and Match commands always go first. This stays off until an admin turns it on.

## Linking Roblox

A Player signs in with Discord and then links one Roblox Account, in one of two ways:

- **Sign in with Roblox** (OAuth). The main way, shown once `ROBLOX_CLIENT_ID` and `ROBLOX_CLIENT_SECRET` are set.
- **A code inside the game**, under "Try another way", or the only way until OAuth is set up. The Player joins the Game Server, gets the private message `YOUR CODE : 1234` and types the numbers in the app. A code is good for ten minutes and three tries. Once ER:LC is known to pass on messages that start with `;`, the app also shows `;link` with another code, which the Player can type in the game instead.

Staff can link a Player who is in the Game Server, and owners anyone by username. Why the message says so little: [ADR 0010](adr/0010-linking-roblox.md).

## Working around ER:LC

- One command every 5 seconds. A Round Transition needs a heal and a teleport per Team, so about 10 seconds. The countdown starts from the reserved slots.
- Heals of different Matches go out as one command when group commands work. Two Matches always fit. More start only while the command line has room, up to the limit staff set, so rounds stay 12 to 20 seconds apart.
- The kill log has no record of falling or drowning. A Player who was in the Arena and then turns up far outside it counts as dead.
- Positions arrive seconds late and without height. The setup check measures how late, and nobody is judged by a position older than that. Voice opens at one distance and closes at a larger one, and volume moves gradually.
- What players type after a `;` reaches the backend through ER:LC's Event Webhook, and through the command log when the webhook is not set. ER:LC does not document what the webhook sends, so the backend looks for a text and a player near each other and leaves everything else.
- Whether `:tpc a,b X,Y` moves both players is unknown until it is tried. An admin runs a check once and the backend adapts to the answer.

## Order

1. Foundation, ER:LC client, command queue, simulator
2. Match engine
3. Accounts, ranks, leaderboards, profiles, friends, parties, voice, admin
4. Desktop interface
5. Windows shell and installer
6. Full run against the simulator, then deployment
7. RockHard Bot, in the stages of [BOT.md](BOT.md#order)

# The rules, and what ER:LC forces on them

What was decided about how HARDPVP plays, and what the code cannot say about ER:LC. Numbers are in the code, because they change: the ones staff can set in `packages/shared/src/settings.ts`, Bars and Placement Matches in `ranks.ts` next to it, Missions, Badges and Clan points in `missions.ts` and `clans.ts`.

## Playing

- **Arena vote:** each Team picks one of the offered Arenas, and one of the two picks is drawn at random, so neither side can force its favourite.
- **Round:** if both Teams die in the same second the Round is replayed. A Match has no time limit.
- **Leaving:** leaving the Game Server costs the current Round, and staying away forfeits the Match and bans from the Queue for a while, longer each time. In 2v2 and 3v3 the rest of the Team plays on.
- **Search:** the closest Rank first, wider while waiting. After a minute anyone will do, because a small community has to find somebody.
- **Friendly Matches:** a Challenge or a Rematch is kept in the history and counts for nothing else: not for Ranks, statistics, Missions or Clans. Otherwise two friends could farm all of them.

## Ranks

- There are no seasons.
- Bars go up faster on a winning streak and for beating a side a whole Level above. Losing to such a side costs nothing, and nothing is lost in Bronze. The reasons are in [ADR 0004](adr/0004-bars-instead-of-rating.md).

## Community

- **Clans** get more for beating another Clan than for any other Ranked win.
- **Missions** are the same for everyone and change on Monday at midnight UTC.
- **Events:** the leader signs up a full Party. The strongest Teams are kept apart until late in the Bracket. Staff call each Match, and a Match without a winner is played again.

## Staff

- **Warnings** stop counting after a while, and a Game Ban that comes from them uses them up.
- **Odd results** open a Report by themselves: two Players who keep trading one-sided wins, and more kills than shooting allows. HARDPVP never punishes for them; staff decide.
- **No app, no entry** kicks players without the app. Staff are exempt. It stays off until an admin turns it on, once everyone has the app.

## Linking Roblox

Sign in with Roblox (OAuth) is the main way, and a code inside the game the other one. Without the OAuth keys the code is the only way. Staff can link a Player who is in the Game Server, and owners anyone by username. Why not the profile text, and why the message says so little: [ADR 0010](adr/0010-linking-roblox.md).

## What ER:LC forces

- One command every 5 seconds for the whole server. A Round Transition needs a heal and a teleport per Team, so only a few Matches fit at once.
- The kill log has no record of falling or drowning. A Player who was in the Arena and then turns up far outside it counts as dead.
- Positions arrive seconds late and without height. The setup check measures how late, and nobody is judged by a position older than that. Voice opens at one distance and closes at a larger one.
- Whether `:tpc a,b X,Y` moves both players is unknown until it is tried. An admin runs the setup check once and the backend adapts to the answer.
- What players type after a `;` comes through ER:LC's Event Webhook, or late through the command log when no webhook is set. ER:LC does not document what the webhook sends, so the backend looks for a text and a player near each other and ignores everything else. `;link` is offered only after the first such message has arrived.
- Roblox hides some words and numbers in messages as `####`.

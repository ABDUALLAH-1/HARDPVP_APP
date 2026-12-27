# The rules, and what ER:LC forces on them

What was decided about how HARDPVP plays, and what the code cannot say about ER:LC. Numbers are not written here, because owners change them on the Rules page. What each one is without a change stands in `packages/shared/src/settings.ts`.

**Every number, switch and text an owner may want to change is a setting, not a constant.** Constants are only what would break something: the pace of ER:LC's command line, how sign-in and Roblox codes are kept safe, that a win is one Bar and a loss is one Bar ([ADR 0004](adr/0004-bars-instead-of-rating.md)), and that Coins never buy results ([ADR 0013](adr/0013-coins-never-buy-results.md)).

## Playing

- **Arena vote:** each Team picks one of the offered Arenas, and one of the two picks is drawn at random, so neither side can force its favourite.
- **Round:** if both Teams die in the same second the Round is replayed. A Match has no time limit.
- **Leaving:** leaving the Game Server costs the current Round, and staying away forfeits the Match and bans from the Queue for a while, longer each time. In 2v2 and 3v3 the rest of the Team plays on.
- **Search:** the closest Rank first, wider while waiting. After a while anyone will do, because a small community has to find somebody.
- **Friendly Matches:** a Challenge or a Rematch is kept in the history and counts for nothing else: not for Ranks, statistics, Missions or Clans. Otherwise two friends could farm all of them.

## Ranks

- There are no seasons.
- Bars go up faster on a winning streak and for beating a side a whole Level above. Losing to such a side costs nothing. In Bronze nothing is lost unless owners change that. The reasons are in [ADR 0004](adr/0004-bars-instead-of-rating.md).

## Community

- **Clans** get more for beating another Clan than for any other Ranked win.
- **Missions** are the same for everyone and change on Monday at midnight UTC. A week that is finished stays finished when owners change the Missions.
- **Events:** the leader signs up a full Party. The strongest Teams are kept apart until late in the Bracket. Staff call each Match, and a Match without a winner is played again.

## Staff

- **Staff Access** comes from Discord roles, by page and by action. Several roles add up. Discord Administrators get nothing by themselves: [ADR 0012](adr/0012-staff-access-from-discord-roles.md).
- **The staff page in the game** opens with its own key, apart from the menu, so nothing in the menu shows Players that it exists. Without Staff Access the key does nothing and stays with the game. In the app outside the game it is a tab that only staff see.
- **Other staff** can be punished or changed only by owners.
- **Kills and deaths** are corrected by an amount with a reason, in Matches and outside them. K/D is always worked out from them.
- **IDs** can be changed. The old one stays reserved and still finds the Player.
- **Warnings** stop counting after a while, and a Game Ban that comes from them uses them up.
- **Odd results** open a Report by themselves: two Players who keep trading one-sided wins, and more kills than shooting allows. HARDPVP never punishes for them; staff decide.
- **No app, no entry** kicks players without the app. Staff are exempt. It stays off until an admin turns it on, once everyone has the app.

## Agreed on 27 December 2026, not built yet

Take a line out once the code does it.

- **Coins** are sold, and earned slowly. They buy Cosmetics, short IDs and Clans, never results: [ADR 0013](adr/0013-coins-never-buy-results.md). An active Player should reach a Clan in three to four weeks without paying. Friendly Matches earn nothing.
- **Giving Coins** is for owners and one chosen Discord role, with a reason or order number, a daily limit per person and a line in the log.
- **Selling Coins** happens in an outside store. At first staff check the order and add the Coins by hand. The terms, which now say that HARDPVP is free, change in the same release.
- **Clans** that exist when the price arrives stay, without paying.
- **Nobody but owners** can give Coins or Cosmetics to themselves.
- **The shop** starts with moving Profile Banners, name fonts, name colors, profile frames, short IDs and Clans. Owners set prices, hide items and put them on sale. What is bought stays forever; some items are sold only for a while.
- **Fonts and colors** show on profiles, leaderboards, Clan lists and the intro of a Match. The overlay keeps the normal font in a fight, so names stay readable. Every font supports Arabic and English.
- **Giving a Cosmetic** without Coins, or taking one back, has its own right and a line in the log.
- **Refunds** take the Coins back even below zero, and nothing can be bought until the balance is above zero. Coins spent on a Clan are not returned when it closes.
- **Events** get an importance (Low, Normal, High, or Featured, which is pinned), a picture, a color, a lowest and highest Rank, and a prize in Coins.
- **Profile Banners:** every Player may upload a still picture, and a moving one is paid. It shows at once; Players can report it, and staff can remove it and stop that Player from uploading.
- **Weak computers** get a low-performance mode for the overlay in the settings of the app.

## Linking Roblox

Sign in with Roblox (OAuth) is the main way, and a code inside the game the other one. Without the OAuth keys the code is the only way. Staff can link a Player who is in the Game Server, and owners anyone by username. Why not the profile text, and why the message says so little: [ADR 0010](adr/0010-linking-roblox.md).

## What ER:LC forces

- One command every 5 seconds for the whole server. A Round Transition needs a heal and a teleport per Team, so only a few Matches fit at once.
- The kill log has no record of falling or drowning. A Player who was in the Arena and then turns up far outside it counts as dead.
- Positions arrive seconds late and without height. The setup check measures how late, and nobody is judged by a position older than that. Voice opens at one distance and closes at a larger one.
- Whether `:tpc a,b X,Y` moves both players is unknown until it is tried. An admin runs the setup check once and the backend adapts to the answer.
- What players type after a `;` comes through ER:LC's Event Webhook, or late through the command log when no webhook is set. ER:LC does not document what the webhook sends, so the backend looks for a text and a player near each other and ignores everything else. `;link` is offered only after the first such message has arrived.
- Roblox hides some words and numbers in messages as `####`.

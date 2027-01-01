# The rules, and what ER:LC forces on them

What was decided about how HARDPVP plays, and what the code cannot say about ER:LC. Numbers are not written here, because owners change them in the server settings. What each one is without a change stands in `packages/shared/src/settings.ts`.

**Every number, switch and text an owner may want to change is a setting, not a constant.** Constants are only what would break something: the pace of ER:LC's command line, how sign-in and Roblox codes are kept safe, that a win is one Bar and a loss is one Bar ([ADR 0004](adr/0004-bars-instead-of-rating.md)), and that Hard Stars never buy results ([ADR 0013](adr/0013-hard-stars-never-buy-results.md)).

## Playing

- **Arena vote:** each Team picks one of the offered Arenas, and one of the two picks is drawn at random, so neither side can force its favourite.
- **Round:** if both Teams die in the same second the Round is replayed. A Match has no time limit.
- **Leaving:** leaving the Game Server costs the current Round, and staying away forfeits the Match and bans from the Queue for a while, longer each time. In 2v2 and 3v3 the rest of the Team plays on.
- **Search:** the closest Skill first, wider while waiting, and somebody new rather than somebody just met. After a while anyone will do, because a small community has to find somebody.
- **Alone in 2v2 and 3v3:** whoever searches without a full Party gets teammates from the Queue. Nobody needs a friend online to play.
- **Fight Rules:** weapons are banned in the settings of the private server itself, because ER:LC never says which weapon was used. The page only tells Players, and staff act on Reports. They are accepted inside the game, before anything else.
- **A restart** of the backend does not end a Match. The Round that was running is played again once everybody is back. If they are not back in time, the Match counts for nobody and nobody is punished, because it was not their fault.
- **Friendly Matches:** a Challenge or a Rematch is kept in the history and counts for nothing else: not for Ranks, statistics, Missions or Gangs. Otherwise two friends could farm all of them.
- **The Boundary** warns first and costs the Round only after some seconds, because positions arrive late. Without a drawn one it is a circle around the middle.
- **Sides:** the Teams trade their Spawn Slots between Rounds, so neither keeps the better side of an Arena. Owners set for each Arena after how many Rounds, or never.
- **A place for each Player** in an Arena is off until owners turn it on for that Arena. ER:LC moves a whole Team with one command and separate places with one each, so every Round starts later.
- **The Loading film** always runs to its end, also when everything is there earlier, and repeats a part when it is not. It stops for a Match, so nobody loses a Round to it.
- **Practice** never keeps anybody waiting: every other Match goes first, and a Practice ends when a Match needs its Arena, because ER:LC takes only one command every few seconds. Nothing of it is kept.
- **Private Matches** are Friendly Matches with a Host, because a Host who gives away Rounds could otherwise give away Ranks. They wait for their Arena like any other Friendly Match.
- **A pause** by the Host begins after the Round, because nothing in ER:LC can stop a fight. It ends by itself, so that nobody holds an Arena, and leaving during it costs nothing.
- **The room** of a Private Match is only in memory. A restart ends the room, while the Match itself goes on and keeps its Host.

- **Open and closed:** staff open and close the Queue, Private Matches with Challenges, and the Game Server itself, each on its own, so closing Ranked play does not stop friends from playing each other. ER:LC cannot lock a private server, so a closed one kicks everybody but staff, and lets a running Match finish first.

## Ranks

- There are no seasons.
- Whoever plays far above their Rank climbs faster and loses nothing, and whoever plays far below it falls faster. In Bronze nothing is lost unless owners change that. The reasons are in [ADR 0015](adr/0015-a-hidden-skill-guides-the-bars.md).

## Community

- **Blocking** never keeps two Players apart in the Queue. Otherwise people would block whoever beats them. The blocked Player is not told.
- **Gangs** get more for beating another Gang than for any other Ranked win.
- **Gang wars** give Gang points and never change a Rank, as the leaders choose who meets whom. A Gang that wins because nobody came gets no points, and neither does one that beats the same Gang again within some days. Otherwise two Gangs could farm points.
- **Player of the Week:** the most Bars won minus lost from Monday to Monday, with a smallest number of Ranked Matches, so that one lucky win is not enough.
- **Live Matches** show scores to everybody and never a position, which would tell a Player where the other Team is.
- **Missions** are the same for everyone and change on Monday at midnight UTC. A week that is finished stays finished when owners change the Missions.
- **Events:** the leader signs up a full Party. The strongest Teams are kept apart until late in the Bracket. Staff call each Match, and a Match without a winner is played again. A lowest and highest Rank count for every Player of the Team, when it signs up and not later.

## Hard Stars

What they buy and never buy is in [ADR 0013](adr/0013-hard-stars-never-buy-results.md).

- **The goal** is that somebody who plays most days without paying reaches a Gang in three to five weeks. Shorter, and nobody buys; longer, and they stop trying. The Store settings work the time out from the numbers while they are changed. Check it before saving.
- **Coming back** pays more than playing long: Ranked wins and losses have a limit for each day, the first Ranked Match of a day and the Missions do not count toward it. A missed day takes one day off the row, because losing all of it is when people quit.
- **Friendly Matches** give nothing, apart from Missions and the first Match. Friends would farm them.
- **The icon** follows everything ever collected, so buying something never feels like losing.
- **Nothing in the app says how to buy Hard Stars**. The Microsoft Store has its own rules for paying inside an app, and owners want to publish there.
- **IDs**: everybody gets a random one with 4 digits, and the Store draws shorter ones. They are drawn and not chosen. Owners can keep special numbers out of every draw. What happened to the IDs from before is in [ADR 0022](adr/0022-ids-became-random-once.md).
- **Memberships** give looks and a discount. What came with one goes when it ends; what was bought stays. They never renew themselves, so nobody pays without meaning to.
- **Cosmetics** are bought once and stay forever. An owner can change every price and set a last day of sale; whoever has one keeps it. A Player tries one on their own profile before buying it.
- **Where they show:** profiles, leaderboards, Gang lists and the intro of a Match. The overlay keeps the normal font in a fight, so names stay readable. Every font supports Arabic and English and has a free license.
- **Profile Banners:** a Player with a Membership may upload a still picture, and whoever bought Moving Picture a moving one. It shows at once and can be reported. Staff can remove it and stop that Player from uploading ([ADR 0019](adr/0019-uploaded-banners-are-files-of-the-backend.md)).
- **Selling for money** happens in an outside store. Staff check the order and add the Hard Stars by hand.
- **Refunds** take them back even below zero, and nothing can be bought until the balance is above zero. What was spent on a Gang does not come back when it closes. Gangs from before the price stay without paying.

## Staff

- **Staff Access** comes from Discord roles, by page and by action. Several roles add up. Discord Administrators get nothing by themselves: [ADR 0012](adr/0012-staff-access-from-discord-roles.md). The highest of those roles is shown on their profile, and nothing is read from the staff list of ER:LC: [ADR 0023](adr/0023-nothing-comes-from-er-lc-roles.md).
- **Changing a balance** of Hard Stars needs its own right, a reason or order number, and stays under a daily limit for each staff member. Only owners have no limit and can change their own.
- **Giving a Cosmetic** without Hard Stars, or taking one back, has its own right, a reason and a line in the log. Only owners can give one to themselves.
- **The staff page in the game** opens with its own key, apart from the menu, so nothing in the menu shows Players that it exists. Without Staff Access the key does nothing and stays with the game. In the app outside the game it is a tab that only staff see.
- **Two menus:** the daily work, and the server settings that change the game for everybody. Nobody should pass a dangerous switch on the way to a Report.
- **The live map** is only for staff, because in a fight it would be a wallhack. Players get the Arenas on the page of the Fight Rules, with nobody on them and without the zones of the staff.
- **A click on the map has no height.** On the ground that is enough. A Spawn Slot on a roof or a bridge has to be recorded by standing on it.
- **Other staff** can be punished or changed only by owners.
- **Kills and deaths** are corrected by an amount with a reason, in Matches and outside them. K/D is always worked out from them.
- **IDs** can be changed. The old one stays reserved and still finds the Player.
- **Warnings** stop counting after a while, and a Game Ban that comes from them uses them up.
- **Odd results** open a Report by themselves: two Players who keep trading one-sided wins, more kills than shooting allows, and outside Matches many kills without dying once or from very far away. HARDPVP never punishes for them; staff decide.
- **Cheats** are the exception: a cheat, a script injector or an auto clicker on the computer, running or not, and moves nobody can make, are a Game Ban for good at once. Staff look at the Report afterwards (ADR 0021). Clicks no hand can make ban only when an owner switched that on, and a cheat that was only opened once, or an app that stops asking what to look for, never bans (ADR 0025).
- **Second accounts:** the app sends a code for the computer it runs on, never the Windows ID behind it. A Player on the computer of a banned one opens a Report and nothing more, because brothers share computers. IP addresses are not used: a whole school can have one.
- **Taking back a punishment** keeps it in the file of the Player, with who took it back and why.
- **Several Players at once** are at most five, and each of them is checked on their own. One who cannot be punished does not stop the others.
- **A Bolo** goes by the Roblox account and not by the username, which can be changed.
- **Raid Rollback** never runs by itself. Staff pick from a list what to take back. Commands for `all` or `others` are not in it, because ER:LC does not say who was in the server then, and a kick cannot be taken back.
- **No app, no entry** kicks players without the app. Whoever has Staff Access is exempt, whether or not they have the app. A moderator of ER:LC without a Discord role that opens something is not. It stays off until an admin turns it on, once everyone has the app.

## The Game Server itself

- **Safe Zones** hold outside Matches; during one the Arena decides. The first kills in a day are only warned about, then follows what owners picked. Staff are told like everybody else, but nothing happens to them by itself.
- **Limits** on ER:LC teams and vehicles tell a Player to leave first and kick them only if they stay. While RockHard Bot is silent nobody is kicked for a role, because nobody knows who has it.
- **Usernames like `all` or `others`** are kicked, because every staff command for a crowd would mean them as well.
- **Reminders, time and weather** use the same few commands as the Matches, so they wait behind them and are sent only while somebody is there.

## The Staff Team

- **A Shift** counts time in the Game Server, and ends by itself at the moment somebody was last seen there. Owners can also let it count outside.
- **AFK** only tells the staff member and the channel. Nobody is punished for it, and a break is never AFK.
- **Quota** that is not reached only shows. Whether an Infraction follows is for people to decide.
- **Staff Ranks:** nobody promotes to their own Staff Rank or a higher one, or gives an Infraction to somebody who is not below them. Owners can do both.
- **A Leave** is never decided by whoever asked for it, unless they are an owner.
- **Staff Feedback:** one a day for each staff member. Who wrote it shows only to those who may delete it, so nobody has to fear an honest answer.

## Linking Roblox

Sign in with Roblox (OAuth) is the main way, and a code inside the game the other one. Without the OAuth keys the code is the only way. Staff can link a Player who is in the Game Server, and owners anyone by username. Why not the profile text, and why the message says so little: [ADR 0010](adr/0010-linking-roblox.md).

Owners can ask for a lowest age of the Roblox account and for a Roblox Group. Both are looked at once, when linking. An owner who links somebody by hand vouches for them, so neither is asked then.

## What ER:LC forces

- One command every 5 seconds for the whole server. A Round Transition needs a refresh and a teleport per Team, so only a few Matches fit at once.
- The kill log has no record of falling or drowning. A Player who was in the Arena and then turns up far outside it counts as dead.
- ER:LC reports kills, but no shots and no damage. A shot in a Safe Zone that kills nobody cannot be seen.
- It has no log of arrests, so nothing can protect staff or Players from being arrested over and over.
- It does not say which livery a vehicle has.
- Two kills of the same two players in the same second look like one.
- Positions arrive seconds late and without height. The setup check measures how late, and nobody is judged by a position older than that. Voice opens at one distance and closes at a larger one.
- Whether `:tpc a,b X,Y` moves both players is unknown until it is tried. An admin runs the setup check once and the backend adapts to the answer.
- What players type after a `;` comes through ER:LC's Event Webhook, or late through the command log when no webhook is set. ER:LC does not document what the webhook sends, so the backend looks for a text and a player near each other and ignores everything else. `;link` is offered only after the first such message has arrived.
- Roblox hides some words and numbers in messages as `####`.

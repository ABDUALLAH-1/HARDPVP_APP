# The next updates: design

Status: waiting for approval. Nothing here is built yet.

## Why

Players should believe that a fight is fair and that a Rank means something. Staff should run everything from one simple place. After that come more reasons to play, to show off, and to spend Hard Stars.

**Not in this plan:** Hard Stars still never buy results ([ADR 0013](../../adr/0013-hard-stars-never-buy-results.md)), there are no seasons, and the bot's own list in [BOT.md](../../BOT.md) stays separate. The match found alert and the HARDINET activity rule were suggested and not picked.

**It fails if** Players see a Rank jump they cannot explain, if a live position reaches a Player who could use it in a fight, or if the staff panel gets more pages instead of fewer.

## The releases

| Version | Name | What is in it |
|---|---|---|
| 0.1.13 | Fair fights | Matchmaking, Ranks, alone in 2v2, fight rules, Matches that survive a restart, blocking, Match page with proof, second accounts, low-performance mode |
| 0.1.14 | Staff | New staff panel, search for any Player, Server settings, live map, map editor |
| 0.1.15 | Community | Discord activity, Live Matches, Events, Clan wars, Practice, Player of the Week, share card |
| 0.1.16 | Shop | Moving banners, name fonts and colors, frames, limited items, banner uploads, giving and taking back |

Each release is tested and published alone. The Shop is last because its items are seen in the places the earlier releases build.

---

## 0.1.13 Fair fights

### What other games do

- **Valorant** keeps a hidden skill number (MMR) next to the Rank people see. When the skill is above the Rank, wins give more and losses cost less, so the Rank moves toward the skill. [Riot](https://support.riotgames.com/en-us/valorant/gameplay/how-rank-rating-rr-is-calculated)
- **Rocket League** counts a Party as a weighted average that leans to its best player, so a strong player cannot hide behind a weak friend. [Epic](https://www.epicgames.com/help/en-US/rocket-league-c-202300000001622/a202300000010567)
- **Street Fighter 6** gives players at the top their own rating on top of the Rank. [Sports Illustrated](https://www.si.com/esports/sf6/master-league-ranked-system-sf6)

None of them publishes the exact formula, so the numbers below are ours.

### What is wrong today

Simulated with 40 Players in 1v1, 12 runs each:

| | Today | New |
|---|---|---|
| In Master or higher after 100 Matches each | 7% | 7% |
| In Master or higher after 300 Matches each | **55%** | **12%** |
| Left in Bronze after 300 Matches each | 0% | 11% |
| Fights against somebody from the last three Matches | 18 to 20% | 8% |
| Even fights (neither side is rated above a 70% chance) | 67 to 71% | 71 to 74% |
| Ranks in the order of real strength (1 is perfect), after 300 Matches | 0.96 | 0.93 |

Winning streaks pay out more Bars than losses take, so everybody drifts up. In a year most active Players would be Master. The new rules give up a little order for Ranks that stay spread out.

How hard it is with the new rules, in Ranked Matches: an average Player reaches Gold after about 10, a good one Platinum after about 17, a very good one Diamond after about 29, and the best of 40 Master after about 37.

The simulation has 1v1 only and invented Players. 2v2 and 3v3 get the same test before release, and every number is a setting.

### Skill

- Every Player gets a hidden **Skill** on each Ladder: a number, and how sure we are of it (Glicko). New Players start at 1500 and very unsure, so the first Matches move it far.
- Beating a stronger side raises it more. A 3:0 counts slightly more than a 3:2. Kills do not count, or Players would hunt kills instead of winning.
- In 2v2 and 3v3 each Player is measured against the average of the other Team.
- Only Ranked Matches change it. Friendly, Practice and Event Matches do not.
- Players never see it. Staff see it in the Player's file.
- **Existing Players:** the Skill is worked out from the Matches already saved. Nobody's Rank changes on the day of the update; it moves from the next Match on.

### Bars

`target` is the number of Bars that fits a Skill: `27 + 24 × (Skill − 1500) / 200`. `gap` is target minus the Player's Bars.

| | Bars |
|---|---|
| Win | +1, and +1 more when the gap is above 14 |
| Loss | −1. Nothing when the gap is above 15 or in Bronze. −2 when the gap is below −10 |
| After five Placement Matches | Half of the target plus 5, at most Silver III |

- A win is still at least one Bar, so "how many wins to the next Rank" stays true.
- The bonuses for streaks and for beating a higher Level go away. The Skill already does their work, and they caused the drift.
- The result says why, in words: "+2 Bars: you play above your Rank."
- HARDINET stays the ten Players with the most Bars, once Master III is full.
- [ADR 0004](../../adr/0004-bars-instead-of-rating.md) gets a new ADR that replaces part of it.

### Finding a Match

Every possible pairing gets a cost, and the lowest one is played:

1. **Difference in Skill** between the two sides.
2. **Met recently:** +120 when they fought in the last three Matches, +60 in the last eight.
3. **Party:** a Party counts as its average plus a quarter of the way to its best Player, and +40 for playing together, against Players who came alone.
4. **Inside a Team:** a wide gap between partners costs a little, so nobody has to carry a stranger.

The allowed difference starts at 100 and grows every second. After a minute anyone will do, as today, because a small community has to find somebody. Whoever waits longest is served first.

### Alone in 2v2 and 3v3

The backend already puts a single Player together with another single Player. The Play page does not say so. It gets a line under the mode, "We find you a teammate", an empty place marked "Teammate", and the number of Players searching in that mode.

### Fight rules

- One page with the rules, in Arabic and English, which owners edit. Players accept it once before their first Match, and again when owners mark a change as important.
- Weapons are banned in the settings of the private server itself. The page only lists them, so Players know before they join.

### Matches survive a restart

- The state of a Match is saved at every change: score, Rounds, who is in it, the Arena.
- After a restart the Match comes back with its score. The Round that was running is played again after a countdown.
- If the restart took longer than 10 minutes, the Match is cancelled and no Rank changes.
- Nobody is punished for leaving while the backend was away.

### Blocking a Player

- Stops their Challenges, Party invites and friend requests, ends a friendship, and mutes them in voice for the one who blocked.
- The other one is not told. Their requests look unanswered.
- They can still meet in the Queue, or strong Players would be blocked to avoid them.
- Managed under Friends.

### Match page

- Opens from any Match in the history: Arena, Teams, every Round with its winner, time and kills, and the change in Bars.
- "Report" on each Player there, already filled in with the Match. It takes one video link (YouTube, Medal, Streamable or Discord). HARDPVP stores no video.
- Staff see the Match and the link inside the Report.

### Second accounts

- At sign-in the app sends a scrambled code made from the ID of the Windows installation. The ID itself never leaves the computer.
- When a banned Player's code appears on another account, a Report opens for staff. It never bans, because brothers share computers.
- The code is deleted a year after the last sign-in. IP addresses are not used: a whole school or mobile network can share one.
- The privacy policy says all of this from the same release on.

### Low-performance mode

A switch in Settings, Overlay: no blur, no moving backgrounds, no shadows, fewer updates per second, still banners. The app suggests it once when the overlay runs slowly, and never turns it on alone.

---

## 0.1.14 Staff

### The panel

Eleven pages become five, and everything that changes the game moves away from daily work.

```
STAFF                                      [ Search any player...      ]
 Live       Matches, live map, Mod Calls, alerts, who is in the server
 Players    Everyone, with filters
 Reports    Reports and Appeals
 Community  Events and Clans
 Log        Everything that happened
 ─────────
 SERVER SETTINGS  (its own menu, only with the right for it)
 Game · Matchmaking and Ranks · Fight rules · Maps · Shop · Setup check · Access
```

- Rights from Discord roles stay as they are. Whoever has no right for something does not see it.
- **Live** is for staff who watch: each Match is a card with score, Round, Players and the buttons for it.
- **Search** is on every page and finds anyone by name, ID, Roblox or Discord. Each result says where they are: in a Match, in the server, in the app, or last seen when.
- **Filters** in Players: in a Match, in the server, app open, without the app, banned, staff.
- **Server settings** show what changed before saving, who changed it last, and a button for the normal value.
- The app and the dashboard keep sharing the same pages ([ADR 0011](../../adr/0011-one-staff-panel-for-the-app-and-the-dashboard.md)).

### The live map

- The county as a map to drag and zoom, with streets, postal codes and places as layers.
- Players in the server as dots with their picture. In a Match they have the color of their Team. Arenas are circles, and the ones in use show the score.
- Clicking a Player opens their file and the actions; clicking a Match opens its card. "Follow" keeps a Player in the middle.
- It moves as often as ER:LC reports, which is every few seconds, and says how old the positions are.
- **Only staff see it.** In a fight, live positions would be a wallhack. Players get the Arenas on a map, without anybody on it.

### The map editor

- Click the map to set a Spawn Slot, the Hub or the size of an Arena, and drag to move it. Standing there and recording it stays possible.
- Any click shows the numbers to copy: the reported position, the `:tpc` form and the postal code.
- Clicking gives no height. A place on a roof or a bridge still has to be recorded by standing on it.
- Owners can draw named zones and points for staff, each in its own color.

### Where the map comes from

- The tiles, places and roads come from the map of ER:LC Tools. Its formula for positions is the one the app already uses ([ADR 0014](../../adr/0014-positions-start-at-the-top-left.md)).
- The backend fetches a tile the first time somebody looks at it and keeps it, so what staff have seen stays when their site is down. It never downloads the whole map at once: their terms forbid bulk downloads.
- The app shows no credit line, as decided. It also never says HARDPVP made the map: they ask for that, and the map belongs to Police Roleplay Community.
- [Their terms](https://erlc-tools.com/legal/terms), read on 27 December 2026, allow using the tiles, places and roads in other projects. Credit is appreciated, not required. They may stop the service at any time.

---

## 0.1.15 Community

### Discord activity

- While a Player is in the Game Server, their Discord profile shows HARDPVP: what they do ("Ranked 2v2, Round 3, 2:1", "Searching for a Match", "In the Hub"), their Rank as the picture, and the time since they joined.
- Two buttons, which is Discord's limit: **Join server** and **Website**.
- It ends when they leave the server. A switch in Settings turns it off.
- Discord shows the name of the Discord application, which is RockHard Bot. To show HARDPVP, a second application with that name is needed, for this and nothing else. The owner creates it. This is an exception to [ADR 0007](../../adr/0007-one-discord-application.md).

### The rest

- **Live Matches:** every running Match with score and Round, for everyone. No positions.
- **Events:** importance (Low, Normal, High, Featured, which is pinned), picture, color, lowest and highest Rank. The Rank is checked at sign-up for every Player of the Team.
- **Clan wars:** a leader challenges another Clan for a date, a mode and three or five Matches. The other leader accepts. More wins take the war and Clan points. It never changes a Rank.
- **Practice:** a 1v1 without score or limit that either Player ends. Ranked Matches go first, and it ends when they need the Arena, because ER:LC takes only one command every 5 seconds.
- **Player of the Week:** the most Bars won from Monday to Monday, with at least five Ranked Matches. Shown in the app, with a Badge.
- **Share card:** a picture of a Match with score, Rank and Teams, to copy or save.

---

## 0.1.16 Shop

- **Items:** moving Profile Banners, name fonts, name colors, profile frames. What is bought stays forever. An item can have a last day of sale, and shows it.
- **Where they show:** profiles, leaderboards, Clan lists and the intro of a Match. Never during a fight. Every font has Arabic and English and a license that allows it.
- **Trying on:** a Player sees an item on their own profile before buying it.
- **Banner uploads:** a still picture for everyone, a moving one after buying it once. Up to 2 MB still and 8 MB moving. It shows at once, can be reported, and staff can remove it and stop that Player from uploading.
- **Giving and taking back** without Hard Stars is its own right, with a reason and a line in the log. Only owners can give to themselves.
- Prices are settings, checked against the goal in [RULES.md](../../RULES.md).

---

## Ways considered

**Ranks**

- **Hidden Skill that pulls the Bars (picked).** Fair Matches, stable Ranks, and still "one win, one Bar".
- **Only change the numbers of today's rules.** Smaller, but any streak bonus brings the drift back, and Matches are still picked by a Rank that is wrong for new Players.
- **Show the rating itself.** Most exact, but a win would be worth 11 or 23 points, and nobody could say how far the next Rank is.

**The live map**

- **Keep each tile once it was looked at (picked).** Fast, gentle on their site, and mostly works without it.
- **Load tiles from their site.** Less to store, but the map disappears when they do.
- **ER:LC's official picture.** No question of terms, but one flat picture without layers, and blurry when zoomed. It is the way back if their service stops.

**The order**

- **Fair fights first (picked).** The Shop sells better when a Rank is worth showing.
- **Shop first.** Earns sooner, while Ranks keep drifting.

## Left to the builder

The exact look within the existing design, names in the database, and how the work is split, as long as every number above is a setting and every text exists in Arabic and English.

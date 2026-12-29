# The app looks for cheats on the computer, and the ban comes by itself

ER:LC tells us kills and late positions, never how somebody plays. The owner wants cheats, script injectors and auto clickers banned for good at once, running or not, with staff looking at it afterwards.

We considered:

- **Watching Roblox itself** (its memory, its modules, who has a handle to it): Roblox can take that for a cheat and ban our Players, and antivirus programs and overlays do the same things (ADR 0002).
- **A driver**: it can break computers, and the Microsoft Store does not take it.
- **Names of files only**: renaming is enough to get past it.
- **Names, the maker's details inside the file, SHA-256, and the folders `autoexec` and `workspace` side by side** (chosen): those two folders are what tools that run scripts in Roblox have in common, so a tool nobody listed is found too.

Consequences:

- The backend holds the list and decides. The app gets the list, and sends only what matched.
- A name that other programs may have too only opens a Report (`reportOnly`) until staff have seen it is right. The names to begin with come from general knowledge and were not checked against real files.
- Each finding bans once. If staff lift the ban, the same program does not ban that Player again.
- Staff accounts get a Report and no ban, because only owners punish staff.
- Impossible moves ban only after several of them to different places, never around a Match, a death, a new team or a command that can move somebody.
- The window of the app does not mention any of this to Players. The terms and the privacy policy say all of it, every Player accepts them first, and nothing is looked at before that. Without that the search would be secret, which the law and the Store forbid.
- It is off until an owner turns it on, because the privacy policy promises to announce such a change first.
- A changed app, or a cheat on a second computer, is not found. Without "No app, no entry" a cheater simply closes the app.

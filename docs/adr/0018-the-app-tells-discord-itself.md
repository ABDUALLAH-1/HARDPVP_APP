# The app itself tells Discord what a Player does

A Player's Discord profile shows HARDPVP while they are in the Game Server: what they play, their Rank, since when, and two buttons.

We considered:

- **The bot or the backend sets it**: Discord lets nobody set the activity of another account from a server.
- **Discord's Social SDK**: friends, chat and voice as well, but a closed library of many megabytes and a sign-in with more permissions, for one line on a profile.
- **The local connection of the Discord app** (chosen): `discord.rs` writes a few messages to the pipe that Discord opens on every computer it runs on. It needs no permission, no key and no library.

Consequences:

- It works only with the Discord app on the same computer, not with Discord in a browser.
- Discord shows the name of the application (ADR 0007), so its name is what everybody reads.
- Discord fetches the picture itself and does not take SVG. The Ranks are PNG files on the website, and their names must not change while older apps ask for them.
- Discord does not show a Player the buttons on their own profile. Only others see them.
- The app cannot know which Discord account is signed in there. Whoever uses that computer shows the activity.

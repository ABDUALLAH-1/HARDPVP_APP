# RockHard Bot fetches what to do in Discord

Mod Calls, punishments, Shifts and Safe Zone kills should be written in Discord, and Staff Ranks and a few roles changed there. All of it is known to the backend, and only the bot is connected to Discord.

We considered:

- **Discord webhooks sent by the backend**: every channel would need a secret address that somebody has to make and paste, and a webhook cannot give roles.
- **The bot token in the backend as well**: two programs would share one token and its limits, and the backend would need the bot's rules about which roles are safe to give.
- **The backend calling the bot**: the bot would need an open address of its own, and calls during its restart would be lost.
- **The bot asks, like it does for Players** (chosen, as in ADR 0008): the backend keeps a list, called the Desk, and the bot fetches it every 15 seconds and says how far it got.

Consequences:

- A line can be up to 15 seconds late. Nothing that needs a fast answer may depend on it.
- The list is only in memory. Lines and Staff Rank changes that the bot had not fetched yet are lost when the backend restarts. The Staff Promotion or Infraction itself is saved, and the role can be given by hand.
- While the bot is away the newest 500 lines are kept, so a channel is not flooded with old ones afterwards.
- The bot says it got something before it does it. If Discord fails just then, a line is lost instead of being written twice.
- The backend sends names of sentences and not text, so the bot keeps all its words, in Arabic, in one place. A test compares both lists.
- While the Game Server does not answer, the backend does not say who should have which role, and the bot changes none.

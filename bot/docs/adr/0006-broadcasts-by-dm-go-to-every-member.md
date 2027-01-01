# Broadcasts by DM go to every Member, who can stop them

The owner asked on 1 January 2027 for DMs to all, online or offline members, and chose this over DMs only to Members who signed up.

**The accepted risk:** [Discord's Developer Policy](https://support-dev.discord.com/hc/en-us/articles/8563934450327-Discord-Developer-Policy) forbids contacting users without their explicit permission. Discord may quarantine or ban the bot, and the one Discord application also signs Players in to the app and the website.

- Every DM has a button to stop, and whoever stopped or has closed DMs is not sent one again.
- A few go out with each round, and sending stops when Discord says the bot sends too much.
- "Online" needs the privileged Presence Intent. The bot asks for it only when it is on in the Developer Portal, because Discord refuses the whole sign-in otherwise.
- Considered and not taken: a copy of [wickstudio/discord-broadcast-bot](https://github.com/wickstudio/discord-broadcast-bot) as a second bot. Only what it does was wanted.

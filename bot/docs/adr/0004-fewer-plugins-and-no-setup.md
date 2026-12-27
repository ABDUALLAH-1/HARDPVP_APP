# Fewer Plugins, and no Setup

RockHard Bot arrived with every Plugin of the bot it was copied from. The owner went through the whole list twice on 26 December 2026 and kept what HARDPVP needs: Players, Ranks, the Honeypot Channel, Message Builder, Custom Commands, and a few commands. Everything else is gone from the code, not only switched off, so there is less to run on a small host and less to keep working. Gone are Setup, Welcome, Suggestions, Giveaways, Voice, Reaction Roles, Forms, Recurring Reminders, Social Alerts, Invite Tracker, Moderation, Automod, Auto Punish, Anti-Raid, Anti-Nuke, Quarantine, Join Verification, Server Backup, Report, Ban Appeal, Auto Slowmode, Logging, Tickets, Auto Reply, Levels, Economy, Roblox, Birthdays, Starboard and the fun commands.

This replaces three earlier decisions, on card backgrounds, ticket transcripts (0001) and quarantine (0003), since nothing they were about is left.

**Consequences:** channels and roles are picked by hand on the page of each Plugin. Nothing gives new Members a role, so what they should see has to be open to `@everyone`. Moderation, protection against spam and raids, and logs are Discord's own. The removed code is in the git history before this change; bringing a Plugin back also means its texts, settings and tests.

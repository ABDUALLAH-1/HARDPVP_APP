# Fewer Plugins, and no Setup

RockHard Bot arrived with every Plugin of the bot it was copied from. The owner went through the whole list on 26 December 2026 and kept what HARDPVP needs. Setup, Welcome, Suggestions, Giveaways, Voice, Reaction Roles, Forms, Invite Tracker, Recurring Reminders, Social Alerts, `/remindme` and `/highlight` are gone from the code, not only switched off, so there is less to run on a small host and less to keep working. This replaces the earlier decision about uploaded card backgrounds, since nothing draws image cards any more.

**Consequences:** channels and roles are picked by hand on the page of each Plugin. Join Verification is the only thing that lets new members in, so it needs its role before anyone new can see the server. The removed code is in the git history before this change; bringing a Plugin back also means its texts, settings and tests.

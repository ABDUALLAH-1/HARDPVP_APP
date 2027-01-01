# Server Status, Suggestions and more logs are added, and new Members get a role

The owner asked for these on 1 January 2027, which reverses parts of [ADR 0004](0004-fewer-plugins-and-no-setup.md): Suggestions is a Plugin again, and new Members are given a role the owner picks. Logs are not Discord's audit log but what happens in the game and the app, written through the Desk ([ADR 0024](../../../docs/adr/0024-the-bot-fetches-what-to-do-in-discord.md)).

- A session is only an announcement. The Game Server and the Queue work the same with or without one.
- Nobody gets a DM without asking for it, which Discord's Developer Policy requires. A few are sent with each round, because a bot that sends many at once can be quarantined.
- The Queue Alerts that were planned are the "somebody is waiting" notification, so they are not built twice.

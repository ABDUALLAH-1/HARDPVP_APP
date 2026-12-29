# Staff Access comes from Discord roles

> [ADR 0023](0023-nothing-comes-from-er-lc-roles.md) takes the last uses of the ER:LC roles away.

What someone may do on the staff pages, in the app and on the dashboard, comes from their roles in the HARDPVP Discord server. Owners choose the pages and actions each role opens, starting from presets. The accounts in `OWNER_DISCORD_IDS` always have everything. The backend still decides, for both places.

This turns around part of [ADR 0011](0011-one-staff-panel-for-the-app-and-the-dashboard.md), which took access from ER:LC. ER:LC knows only four roles, so it cannot say "may change Profile Banners but not ban", and every high manager got in.

## Considered

- **ER:LC roles, limited further by Discord roles**: two places to set up for each person, and nobody could be given the shop's work without power in the game.
- **A fixed level for each Discord role**: simple, but has the same problem as the four roles of ER:LC.
- **Letting Discord Administrators in by themselves**: that is what made every high manager staff here.

## Consequences

- Being staff in ER:LC gives nothing on the staff pages, and Staff Access gives nothing inside the Game Server.
- Whoever can hand out a Discord role can hand out its Staff Access. That role has to be guarded in Discord.
- When the Discord roles cannot be read, only owners get in.

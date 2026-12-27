# One staff panel for the app and the dashboard

> Where access comes from is replaced by [ADR 0012](0012-staff-access-from-discord-roles.md). The single panel stays.

Staff work from the app and from a browser with the same tools. The staff pages exist once, in `packages/ui`, and take from their surroundings only how to ask the backend. The dashboard reads that package by path, as it reads `packages/brand`, although the bot is installed on its own.

The backend alone decides what a Staff Role may do. The bot passes on each question with the Discord account of whoever is signed in and never judges it. Staff Roles come from the ER:LC server, so making someone a moderator there opens the dashboard for them within half a minute, and taking it away closes it.

## Considered

- **A second set of pages in the dashboard's own style**: every new staff tool would be built, translated and tested twice.
- **Signing in to the backend from the browser**: a second session for the same person, and the bot would still have to know who may open its own pages.
- **Dashboard access from Discord roles**: how it was. It gave people access to the game who were not staff in it.

## Consequences

- `packages/ui` and `packages/shared` are part of the dashboard, so a change there makes a new version publish the bot too.
- Texts inside `packages/ui` go through its own `t`, not through the dashboard's. Its Arabic is in `packages/ui/src/ar.ts`.
- The package may only use libraries that both installs have: React, HeroUI, Lucide and zod.
- When the backend is down nobody has a Staff Role, and only the owner and Administrators of the Discord server reach the dashboard.

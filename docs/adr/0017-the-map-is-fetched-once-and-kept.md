# The map is fetched once and kept by the backend

The live map and the map editor need pictures of the county and its places. ER:LC Tools publishes both as free files, in a layout that fits the positions ER:LC reports. Their list of places and their pictures are theirs, so we never call the map ours.

We considered:

- **Linking to their files from the app and the dashboard**: nothing to keep, but every staff member's address goes to them, and a slow day there is a slow day here.
- **Shipping the files with the app or in the repository**: some 25 MB that nearly nobody opens, copied into every release.
- **Fetching on first look and keeping the file** (chosen): `apps/server/src/services/county.ts` asks them once for each picture and answers everybody else from `MAP_FOLDER`.

Consequences:

- The folder can be deleted at any time. It fills again as people look.
- Only pictures in their own list are ever fetched, so nobody can fill the disk with made-up addresses.
- When they publish a new county, its address in `county.ts` changes and the folder has to be emptied.
- Where players stand is never on a public address. The pictures are public because a browser cannot send a sign-in with a picture. Players do not get the live map, as it would show them where opponents are.

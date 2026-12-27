# Hard Stars: handoff

Hard Stars is the currency of the app. This folder is a throwaway prototype that settled its name and icons. Build it anew in the real app and do not merge this branch: the prototype is English only and fails `test/texts.test.ts`.

See it: `npm ci` at the root, then `npm run prototype:currency` in `apps/desktop`.

## Decided by the owner

- The name is **Hard Stars**. The icon is always the star of the logo, in the blue of the logo.
- The icon follows the balance in six steps. The drawings are in `svg/`, made by `icons.ts`.

| Step | Icon | File |
|---|---|---|
| 1 | Spark | `svg/1-spark.svg` |
| 2 | Bright Star | `svg/2-bright-star.svg` |
| 3 | Pile | `svg/3-pile.svg` |
| 4 | Chest | `svg/4-chest.svg` |
| 5 | Vault | `svg/5-vault.svg` |
| 6 | Shooting Star | `svg/6-shooting-star.svg` |

Turned down: Brass, Rocks and Loot, gems in other colours or shapes, one box that fills up, and the steps Handful and Bag.

## Shown in the prototype, not confirmed by the owner

- The balance is in the title bar on every page. A click opens a sheet with all six icons, how many are missing for the next one, and the ones not reached yet as shadows.
- The balances where the icon changes: 0, 100, 1,500, 15,000, 50,000 and 100,000. They are placeholders.
- The icon drops when a Player spends, because it follows the present balance.

## Ask the owner before building

1. How many Hard Stars does a win or a Mission give, and does anything else give them?
2. What can Players buy with them?
3. Does the icon drop on spending, or stay at the best a Player reached?

## The real version also needs

- The balance kept by the backend, never by the app.
- The Arabic for every text, and Hard Stars in `CONTEXT.md`.

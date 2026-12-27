# Positions start at the top left of the map

ER:LC's docs say a reported position counts from the middle of the map. On the live server it counts from the top left corner of the map image. We believed the docs, so every saved spot was half a map off, and one past the edge was silently moved onto it. Now a spot outside the map is refused.

There are three kinds of numbers:

- **Reported** (`LocationX`, `LocationZ`): from the top left corner, one unit per pixel of the official 5355 pixel image. No height.
- **`:tpc` with two numbers**: the reported position divided by 5355. Lands on the ground.
- **`:tpc` with three numbers**: studs in the game, turned a quarter turn: `x = 4641.842 - 2 * LocationZ`, `z = -5426.232 + 2 * LocationX`, and y is the height. The ground in the towns is at about 52.

The formulas come from the guides of ER:LC Tools (erlc-tools.com), which checked them in the game. We checked them against places on the official map image. An expansion of the map changes them, as the summer 2026 one did. Then the constants in `packages/shared/src/geometry.ts` need new values, and every Arena and the hub must be saved again.

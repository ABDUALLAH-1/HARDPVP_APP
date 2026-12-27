# A hidden Skill picks opponents and pulls the Bars

Replaces the bonuses of [ADR 0004](0004-bars-instead-of-rating.md). What Players see stays: a win is one Bar, a loss is one Bar.

Bonuses for winning streaks pushed everybody up. In a simulation of 40 invented Players, 55% were Master or higher after 300 Matches each, so a Rank said how much somebody played. Now every Player has a Skill (Glicko-1, `packages/shared/src/skill.ts`), one for each Ladder. It picks opponents, and it says at which Bars somebody belongs. Far below that place a win gives two Bars and a loss is free. Far above it a loss costs two. The result screen always says why.

- **Teams are compared as a whole, and each Player learns their share.** Comparing each Player alone with the other Team was tried first. It pulls down whoever plays with weaker teammates: the best Players needed 137 Matches to reach Master in 2v2 and almost never did in 3v3. Now it is about 50.
- **Kills do not count.** They would pay Players for kills instead of wins.
- **Players never see their Skill, staff do.** Two numbers for one thing would only start arguments.
- **A Rank set by hand does not change the Skill**, so results slowly pull it back.
- **Placement moves nothing until the last Match** and never gives more than Silver III. Everybody's first Rank is one to climb from.
- Meeting the same opponent again costs something in the search, but is never forbidden. With few Players online the same two have to be able to play.

`npx tsx src/sim/ranks.ts` in `apps/server` plays weeks of Matches with the real rules. Run it before changing a default.

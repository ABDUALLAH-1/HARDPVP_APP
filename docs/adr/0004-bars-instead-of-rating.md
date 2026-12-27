# Ranks move by bars, not by a hidden rating

**Partly replaced by [ADR 0015](0015-a-hidden-skill-guides-the-bars.md):** streaks no longer pay Bars.

Players want to see how many wins the next rank is away. An Elo rating cannot say that, because the size of every change depends on the opponent. So a win is always worth one bar and a loss takes one, whoever the opponent is, and only bonuses are added on top.

The price is that beating a weaker player counts as much as beating an equal one. Searching for the closest rank first keeps that rare. A simulation of 40 players over 100 matches each put them in the order of their real strength about as well as a rating did (rank correlation 0.95). It also showed that plain one up, one down leaves nearly everyone in Silver and Gold for good, so winning streaks pay one bar extra and Bronze never loses any.

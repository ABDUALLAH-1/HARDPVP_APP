# Hard Stars were divided by four, once, when the owner said so

Balances had grown to numbers nobody could judge, with a Clan at 2000 and the last icon at 40000. The owners wanted few and valuable Hard Stars: a Clan at 500 and the last icon at 20000. Version 0.2.0 brought the new numbers, and every balance had to follow.

We considered:

- **Leaving the balances**: whoever had saved up could buy the whole new Store at once.
- **Starting everybody at zero**: some of them were paid for.
- **Dividing by itself when the new backend starts**: it changes what Players own, and nobody would be there to look at it or to announce it.
- **A button for owners** (chosen): balances, totals and prices change together, by the same factor as the price of a Clan.

Consequences:

- Until the button is pressed the Store stays closed and everything keeps its old numbers. A new database starts with the new ones.
- What everybody had before is kept in the collection `starsBefore`. Nothing reads it; it is there to put a mistake right.
- Each Player is marked in the same step that divides them, so an interrupted change can be started again.
- Balances are rounded down.

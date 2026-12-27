# One command queue, owned by the backend

ER:LC accepts one remote command every 5 seconds for the whole Game Server, and its key grants full control of that server. So the desktop app never talks to ER:LC: the backend holds the key and sends every refresh, teleport and kick through one priority queue. That queue is the scarcest resource in the system, so the backend also uses it to decide how many Matches may run at once and when a Round Transition countdown may start.

## Consequences

- A countdown starts when its commands have reserved slots, not when the last kill is seen, so it cannot promise a fixed 6 seconds.
- Teleports use `:tpc Player X,Y,Z`, or `:tpc Player X,Y` with 0 to 1 map-image coordinates. The game's owner gave this syntax to the project owner; it is not in the public API docs.
- Whether one command can target several Players is unverified. The queue must work either way, with fewer simultaneous Matches if it cannot.

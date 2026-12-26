# Roblox is linked outside the game

A Player proves which Roblox Account is theirs by signing in to Roblox (OAuth), or by putting four words we chose in the About text of their Roblox profile.

Until 0.1.8 the backend sent a code to the Player inside the Game Server with `:pm`. On the live server Roblox's chat filter replaced the whole message with `####`, so nobody could read it. What the filter hides depends on the age of the account and on the text, and the backend is not told. The way was also slow: the Player had to join first, and the message waited in the command queue.

## Considered

- **Three numbers in the private message**: numbers are what the filter hides most often.
- **The Player types a code in the game chat**: goes through the same filter, and still needs the Game Server.
- **Only OAuth**: Roblox allows few accounts until it has reviewed the application, and until then linking must work for everybody else.

## Consequences

- Linking needs no Game Server and no place in the command queue.
- The words are ordinary ones without numbers. If Roblox hides one anyway, the Player asks for others.
- Whoever can edit the profile owns the account as far as HARDPVP is concerned, which is what signing in would prove too.

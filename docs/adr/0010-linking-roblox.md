# Roblox is linked by signing in, or with four numbers sent inside the game

A Player proves which Roblox Account is theirs by signing in to Roblox (OAuth). Until that is set up, and for whom it does not work, the backend sends a private message inside the Game Server that says only `YOUR CODE : 1234`, and the Player types the numbers in the app.

Until 0.1.8 the message held two words and an explanation. On the live server Roblox's chat filter replaced all of it with `####`. ER:LC does not tell the backend when that happens.

## Considered

- **Words in the About text of the Roblox profile**: built and dropped before release. Since August 2026 Roblox no longer gives out anybody's About text, which a check of 15 real accounts confirmed.
- **Changing Team in the Game Server in an order we name**: nothing to filter, but more work for the Player than typing four numbers.
- **Only OAuth**: Roblox allows few accounts until it has reviewed the application.

## Consequences

- The message must stay this short. Anything added to it is another chance for the filter.
- Four digits can be guessed, so a code allows three tries and an account gets at most four codes in half an hour.
- Roblox may still hide the numbers from some accounts. Staff can link those.

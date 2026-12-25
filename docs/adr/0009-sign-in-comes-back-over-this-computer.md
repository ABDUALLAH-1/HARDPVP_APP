# Sign-in comes back over an address on this computer

The app opens the sign-in page in the player's own browser, where they are usually signed in to Discord already. Afterwards the backend sends the browser to `http://127.0.0.1:<port>/done`, where the app listens (`apps/desktop/src-tauri/src/callback.rs`). This is a plain page change, so it needs no permission and no extension in any browser. Browsers restrict pages that load something from this computer in the background, and this does not.

## Considered

- **An extension**: one per browser, one more thing to install, and no gain.
- **A `hardpvp://` address**: every browser asks before it opens one, and a copy of the app that was moved or not installed has none.
- **A code to copy into the app**: somebody could be talked into sending theirs, and with it their account.

## Consequences

- The listener has to put up with everything browsers do: silent spare connections, large requests, icons, https first. Its tests cover these.
- The link also works in another browser, but only on the same computer.

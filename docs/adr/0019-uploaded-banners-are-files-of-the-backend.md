# Uploaded Profile Banners are files of the backend

Players upload a picture for their profile. The backend keeps it as a file in the folder `banners` next to itself (`BANNER_FOLDER`) and serves it from `/banner/`.

We considered:

- **A link to a picture elsewhere**: nothing to store, but the other side sees the address of everybody who opens the profile, and can swap the picture after staff have looked at it.
- **The database**: it is small, shared with the bot, and every view would be read through it.
- **A storage service**: one more account, key and bill for a few hundred pictures.
- **Files on the host** (chosen): `deploy/index.js` replaces only the program, so the folder survives every update.

Consequences:

- The host's disk is the limit, so all pictures together have a largest size (`bannersMb`). When it is reached, new ones are refused.
- The backend takes only WebP and GIF, judged by the first bytes and not by what the sender claims, and refuses huge sides. The app turns still pictures into WebP before it sends them, so the backend needs no picture library.
- Every upload gets a new random address. It can be cached forever, and an old address shows nothing once the file is gone.
- Whoever knows the address can open the picture without signing in. The privacy policy says so.
- A picture in an open Report stays on the disk until staff close the Report, even when the Player has replaced it.
- Pictures that staff upload for Arenas and the Store work the same way, in a folder `pictures` of their own (`PICTURE_FOLDER`). One that nothing shows any more is deleted after a while.
- Moving the backend to another host needs both folders to move along. A lost file only means a profile without its picture.

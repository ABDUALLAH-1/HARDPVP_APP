# Brand kit

The scripts that made the HARDPVP server kit: Discord icon, banner, divider, info images, bot pictures, emojis, rank icons and social images. The logo shapes come from `packages/brand/src/index.ts`, so a change to the logo carries through.

Needs Python 3.13, [gifski](https://gif.ski) and ffmpeg. Set `GIFSKI` if gifski is not on your path.

```bash
pip install bpy numpy scipy pillow shapely mapbox_earcut svgpathtools fonttools
```

Run everything from an empty folder, in this order. Results go to `out/` there.

| Step | Command |
|---|---|
| Flat logo files | `python logos.py` |
| 3D logos, titles and icons on transparent | `python pieces.py`, or `python pieces.py info/02 bots/01` for some |
| Info images and bot pictures | `python info_bots.py` |
| Banner, invite, extras and bot banner | `python statics.py banner invite x yt story post event wall stream profile` |
| Welcome images | `python statics.py welcome` |
| Emojis | `python tiles.py`, or `python tiles.py hp_logo` for some |
| Older rank bar icons | `python rank_icons.py` |
| App ranks as emojis and role icons | `node rank_svg.cjs`, then `python rank_tiles.py` (needs Playwright) |
| Animated divider | `python divider_gif.py` |
| Rank climb, tape and blade dividers | `node dividers/export.cjs` (needs Playwright) |
| RockHard Bot logo, profile and emojis | `python rockhard-bot/bot.py`, then `node rockhard-bot/shots.cjs` (needs Playwright; writes to `svg/` and `png/`) |
| Animated banner | `python banner_gif.py` |
| Animated icon | `python icon_render.py 512 12 icon_frames`, then `python icon_gif.py icon_frames 512` |

The background is `leather.py`: `layers()` builds it for any size and `mix()` sets how strong the lines and lettering are.

To add an info image, add a line to `infolist.py` with a file name, an icon and one or two title lines. To add an emoji, draw it in `icons2.py` and name it in `emoji_names.py`.

An interrupted render leaves a `.lock` file beside the picture it was making. Delete it to render that picture again. Two copies of `pieces.py` can run side by side; they share the work through those files.

The files in `ranks/` are the rank drawings as they were in app version 0.1.3. Those are now in `packages/brand/src/ranks.ts`. Export them again if the ranks are redrawn.

The font is Saira, under the Open Font License in `fonts/OFL.txt`.

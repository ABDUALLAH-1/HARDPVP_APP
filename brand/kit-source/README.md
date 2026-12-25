# Kit source

The scripts that rendered the HARDPVP server kit: Discord icon, banner, divider, info images, bot pictures, emojis, rank icons and social images. The logo shapes come from `packages/shared/src/brand.ts`, so a change to the logo carries through.

Needs Python 3.13 and [gifski](https://gif.ski):

```bash
pip install bpy numpy scipy pillow shapely mapbox_earcut svgpathtools fonttools
```

Run everything from an empty folder. Results go to `out/` there.

| Make | Command |
|---|---|
| Info images | `python infobatch.py`, or `python infobatch.py faq rules` for some |
| Bots, invite, welcome, extras | `python scenes.py full`, or `python scenes.py full bots/03` for some |
| Quick low-resolution check of a scene | `python scenes.py prev .3 extra/5` |
| Emojis and rank icons | `python emoji.py` |
| Still banner and 3D logos | `python late.py` |
| Clean logo SVGs | `python logos.py` |
| Welcome example and slot positions | `python welcome_ex.py`, after the bots and the welcome scene |
| Divider frames | `python mk_divmark.py`, then `python divider.py`, then gifski on `divf/*.png` |
| Animated banner | `python banlayers.py 960 540 ban 24 14`, then `python banenc.py ban 24 72 out/banner/server-banner-animated.gif 8.2` |
| Animated icon | `python iconrender.py 512 12 ichi`, then `python iconenc.py` and `python iconstill.py` |

To add an info image, add a line to `infolist.py` with a file name, an icon and one or two title lines. The icons are in `icons.py`; run it to get a sheet of all of them.

An interrupted render leaves a `.lock` file beside the picture it was making. Delete it to render that picture again. Two copies of a script can run side by side; they share the work through those files.

The font is Saira, under the Open Font License in `fonts/OFL.txt`.

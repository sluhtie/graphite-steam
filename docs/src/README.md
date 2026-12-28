# README images

The images in `docs/` are rendered from the HTML files here with a headless
Chromium (Chrome or Edge; set `BROWSER` if it is not found). Run everything from
the repo root.

| Output | Source | Command |
| --- | --- | --- |
| `docs/banner.webp` | `banner.html` | frames, then encode (below) |
| `docs/thumbnail.jpg` (steambrew header) | `thumbnail.html` | `node tools/render-docs.mjs still docs/src/thumbnail.html docs/thumbnail.jpg 1920 1080` |
| `docs/library.jpg`, `library-grid.jpg`, `library-rows.jpg`, `library-steam.jpg`, `corners-sharp.jpg`, `game.jpg`, `store.jpg`, `category.jpg`, `points.jpg`, `app.jpg`, `wishlist.jpg`, `hub.jpg`, `workshop.jpg`, `market.jpg`, `graphite.jpg`, `home-cockpit.jpg`, `home-spotlight.jpg`, `home-bento.jpg`, `big-picture-library.jpg`, `big-picture-game.jpg` | `frame.html#<shot>` | `node tools/render-docs.mjs still "docs/src/frame.html#library" docs/library.jpg 1800 1060` |
| `docs/web.jpg` | `web.html` (the pages cut out of `store`, `news`, `charts`, `hub`, `workshop` and `market`) | `node tools/render-docs.mjs still docs/src/web.html docs/web.jpg 1800 1060` |
| `docs/features.jpg` | `features.html` | `node tools/render-docs.mjs still docs/src/features.html docs/features.jpg 1800 760` |
| `docs/accents.jpg` | `accents.html` | `node tools/render-docs.mjs still docs/src/accents.html docs/accents.jpg 1800 1150` |
| `docs/splash.jpg` (Millennium splash) | top of `shots/game.jpg` | crop to 3.56 : 1, 1811×509 |

`shots/` holds the raw client screenshots (Graphite 2.0, Steam window at
1813×1009 CSS px, default accent #8fa8ff; another accent can be overridden for
the capture with a `--gr-accent` style in the window). Store and community
pages are Steam's native browser view, which a capture of the main window does
not include: they are captured on their own and placed into the main window
capture at the view's bounds (the placeholder element Steam's `Browser` class
names; on current clients its hashed name comes from Millennium's
`MILLENNIUM_API.classMapList`). Friends' avatars and names are blurred, and so
are the names of other people on community pages. The
library views and start pages can be shown for a capture without changing the
setting: `window.dispatchEvent(new CustomEvent('graphite-condition', { detail:
{ name: 'Library view', value: 'Grid' } }))` in the main window. Sharp corners
are `build/options/corners-sharp.css`, added to the window for the capture. Big
Picture is a window of its own, taken at 1354×761 CSS px with a scale of 1.42. The
accent rows are real captures of the wishlist with the accent changed live.

## Banner

Every animation in `banner.html` runs on the same 9 s period, so 180 frames at
20 fps loop seamlessly:

```powershell
node tools/render-docs.mjs frames docs/src/banner.html banner-frames 1280 560 20 9
```

An interrupted run can be resumed: a last argument sets the first frame to
render (e.g. `... 20 9 155`); the frames before it stay as they are.

Encode them as an animated WebP (Python with Pillow):

```python
from PIL import Image
import glob
frames = [Image.open(f).convert('RGB') for f in sorted(glob.glob('banner-frames/*.png'))]
frames[0].save('docs/banner.webp', save_all=True, append_images=frames[1:],
               duration=50, loop=0, quality=80, method=4)
```

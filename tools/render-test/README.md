# Render test: see your film without opening the editor

```
cd tools/render-test && npm install
node shot.mjs ../../site/examples/film-bank-drive-ferrari.json /tmp/out 1.5,4 0      # film, output prefix, times (s), scene number
./sheet.sh ../../site/examples/film-bank-drive-ferrari.json out 2 "0.5,2.5,4.5,6.5"  # 2x2 contact sheet (needs python3 + Pillow)
```
It serves `site/` itself, loads the film through the same code path as the live link, and saves PNGs of the preview canvas.
Set `SITE=/path/to/site` to test another build. Needs the app built with the `S.test` hook (v4.2+).

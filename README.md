# ToonStudio (live)

Realistic 3D animation studio you drive with Claude. The site loads its own asset kit (45 people, ~160 motion clips, wardrobe, props, sounds), and Claude controls it live through a remote MCP server.

```
site/      the website: ToonStudio.html + the whole asset kit (loads itself, no folder picking)
server/    toonstudio-live.mjs: remote MCP server + relay + static host (one Node file, no install)
render.yaml, .github/workflows/pages.yml   one-click deploy files
source/, tools/   build sources and the Python scripts that made the kit
```

## New in v3
MP4 export, multi-scene films, physics props, explosions/smoke/muzzle, captions, look-at and reach, automatic footsteps. See site/README.md. Example: site/examples/film-compound-physics.json

## New in stages 1-6 (merged on v7.5)

Quality-control tool for Claude (`toonstudio_validate`), procedural tunnel / suspension bridge / sea (`proc-tunnel`, `proc-bridge`, `proc-water`), physics knock-downs (`hit`, `ragdoll`) that collide with props and cars, physics destruction for any prop (`break`, `breakable`), asset search for Claude (`toonstudio_find`), named project snapshots (`toonstudio_project`), audio ducking (`duck`), and a headless test suite (`tools/render-test/run-all.sh`). Full list, limits and test results: `docs/UPGRADE_LEDGER.md`.

## Deploy (about 10 minutes)

1. **GitHub:** create a repo, push this folder. (Repo is ~125 MB; every file is under GitHub's 100 MB limit.)
2. **Render** (free plan works): New + > Blueprint > pick the repo. It reads `render.yaml` and serves BOTH the site and the Claude connection from one address, e.g. `https://toonstudio-xxxx.onrender.com`.
   Open the service > Environment > copy **TOONSTUDIO_SECRET**.
3. **Open the site** at your Render address. The kit loads by itself ("45 people").
4. Press **Live link**, type your Render address (or leave blank when you are on it), paste the secret. Button turns green: *Live: connected*.
5. **Connect Claude** (claude.ai > Settings > Connectors > Add custom connector):
   `https://toonstudio-xxxx.onrender.com/mcp/<YOUR SECRET>`
   Claude Desktop/Code on the same computer can also use the local mode (see `site/` README in the kit zip).
6. In Claude: "Use ToonStudio: make a 20 s scene of Baba in agbada in the compound... check frames, then export."

Optional: GitHub Pages also hosts `site/` (Settings > Pages > Source: GitHub Actions). Then add `https://YOURNAME.github.io` to `TOONSTUDIO_ALLOWED_ORIGINS` on Render, and in the Live link box enter the Render address. Pages is slower for the big kit than Render, so Render alone is simplest.

## Notes and limits
- The secret is part of the connector address: treat the address like a password. Change TOONSTUDIO_SECRET to rotate it.
- Free Render sleeps after ~15 min idle; first request wakes it (about 30-60 s) and the Live link reconnects by itself.
- The scene is built in YOUR browser tab, so keep it open and visible. Video export is also made in that tab and lands in your downloads.
- Custom connectors on claude.ai may not be available on every plan; if yours is not, use the paste workflow with `site/CLAUDE_BRIEF.md`.
- Licences: see CREDITS.txt (Rocketbox MIT, Kenney CC0, music CC BY 4.0 needs credit).

## Reliability notes (v5.1)

- `toonstudio_export` now returns immediately: `action: start | status | cancel` (poll with `status`). Cancel works even mid voice-download.
- Only one browser tab can hold the Live link; a second tab takes over and the old one stops reconnecting. Shift-click "Live link" to re-enter settings.
- Voices default to the small q8/wasm Kokoro model (~90 MB). Opt in to GPU/fp32 with `localStorage.setItem('toon.kokoroGpu','1')`.
- The film and script autosave and restore on reload; the page is the source of truth for `get_scene`/`patch_scene`.
- Multi-scene films are no longer replaced by voice retiming.
- Hand-edit safety: the film remembers the script it was built from. If you edit it by hand, Claude's `patch_scene` refuses (unless `discard_hand_edits:true`) and voice retiming leaves it alone. Saved film files keep the script.
- While an export runs, load/screenshot/scenes/control commands are refused with a clear message; use `toonstudio_export` status/cancel.
- Collision-aware walking: walk/sneak/run steer around other people and around props marked `"solid":true` (optional `"r"` radius) or `phys.mode:"static"`; `"avoid":false` disables it. Body turns smoothly at waypoints while walking.
- The Claude brief now lists tested walk clips and clips to avoid (CMU sneak/stealth clips lean 26-44 degrees; turn clips fight the engine's steering).
- Arms: fixed a bug where reach/point used the wrong arm (bone names were matched loosely). Reaches now also turn the upper body toward the target and never lock the elbow straight.
- Solid things are automatic (buildings, vehicles, trees, walls, large furniture; marked props still work) and people are kept apart in real time (src/collide.js). `"phantom":true` opts a person out.
- Video import: "Import video…" button (left panel, Sound). Use as `"backdrop":{"video":"x.mp4",...}` behind the 3D scene or as a cut-in scene `"clip":{"video":"x.mp4","from":3,"to":9}`. Frame-exact in MP4 export, with the video's sound mixed in. Imported files are kept in the browser (IndexedDB) across reloads.
- Voices: the voice engine's WebAssembly (22 MB) is now served from `site/vendor/ort/` instead of a CDN (it failed to download on some networks). The site falls back to the CDN if the files are missing.
- Looks: per scene `"look":{"sky":"day|golden|dusk|night|overcast","grade":"warm|cool|teal|film|noir","vignette":0.4,"bars":0.08}` for cinematic light, colour grade, vignette and letterbox bars (screenshots and exports).

## v6: body engine, carry, vehicles, poses, mannequin, render levels
See `docs/ENGINEERING_STANDARD.md`. New source: `source/src/rigfx.js` (legs, poses, carry arms), `attach.js` (carry attach, seats, doors, wheels), `vehicle.js` (script commands). Script keys: `quality`, `motionBlur`, `mannequin`, `legs`, commands `pose carry pickup put_down give enter_car exit_car drive`.

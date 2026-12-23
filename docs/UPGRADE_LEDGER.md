# ToonStudios production-engine ledger (stages 1-6 merged onto v7.5)

Single source of truth for what is built, what is tested and what is open. Every "EXISTS" was checked in the code and/or by a render or test. Nothing is marked done unless it was built and tested. Companion file: `docs/PROGRESS.md` (v7.1 to v7.5 notes). This ledger covers both lines of work after they were merged on 2026-12-21.

## How to build and test
- Build: `cd source && npm install && node build.mjs` -> `source/ToonStudio.html`; copy it to `site/ToonStudio.html` and `site/index.html`.
- Server bundle (only if `server/server.src.mjs` changes): `cd server && npm install && npx esbuild server.src.mjs --bundle --platform=node --format=esm --banner:js="import{createRequire as __cr}from'module';const require=__cr(import.meta.url);" --outfile=toonstudio-live.mjs`
- Tests need `cd tools/render-test && npm install` (bundled Chromium, software GL, no GPU, no system Chrome):
  - `tools/render-test/run-all.sh` runs the 12 suites below (about 12 minutes).
  - `node tests/run.mjs` runs the 16 regression films of v7.x. It expects system Chrome; without it set `CHROME` to the bundled one: `CHROME=$(node -e "import('@sparticuz/chromium').then(async m=>console.log(await m.default.executablePath()))") node tests/run.mjs` (run once from `tools/render-test` first so the binary is unpacked at `/tmp/chromium`, then `CHROME=/tmp/chromium`).

## What exists (verified)
### From v7.1 to v7.5 (found in the repo; the 16 regression films render clean on the merged build)
Reverse driving, walk-to-door seating, camera macros (orbit, sweep, whip, crashzoom, handheld), world FX (shockwave, stars, spark, fire, confetti, money, tyresmoke), screen FX (speedlines, flash, impactframe, vignettepulse), proc-car steering, editable `proc-shape` props (`edit`, `compose`/groups, `repeat`), 29-preset object library, world builder (city, village, compound, forest, desert, room), weather overlays (rain, snow, fog, motes, embers, lightning), styles (realistic, anime, lowpoly, noir, badguys, night, storybook), `destroy` / `shatter` on editable shapes, scripted `fall`, `express` moods, `body` proportions, `S.test.shot`.
### Stages 1-6 (this work)
| Area | Files | What it does | Tests |
|---|---|---|---|
| Quality control | `source/src/qc.js`, live command `validate`, MCP tool `toonstudio_validate` | Samples a scene over time and reports missing avatar/prop/audio ids, NaN or out-of-range transforms, floating/sinking/overlapping actors, camera with no subject or inside an object, late/loud/crowded audio, break/ragdoll timing, build warnings, memory; every issue has a fix hint | `qc` 13, `mcp` 21 |
| Environment kits | `source/src/envkit.js` | `proc-tunnel` (panelled walls, lights, portals), `proc-bridge` (suspension bridge with towers, cables, hangers), `proc-water` (animated sea); metres, run along z, parameters length/width/height/... | `env` 11 |
| Ragdoll / hit reactions | `source/src/ragdoll.js` | `ragdoll` / `hit` commands. 11-part Rapier capsule skeleton built from the actor's current pose, baked deterministically, drives the real bones (limbs never stretch), optional get-up blend, hit + landing sounds; collides with the ground, itself and props (static walls and crates, moving cars along their keyed path) | `ragdoll` 14, `ragdoll_collide` 11 |
| Destruction | `source/src/destroy.js` | `break` command and `breakable` prop flag (breaks when an explosion reaches it). Any prop becomes real physics fragments (box grid, thin translucent shards for glass) released at the break time, coloured from the prop's texture; dust + material sounds automatic; glass/wood/stone/plaster/metal | `destroy` 22 |
| Merge seam | `script.js` routing | `destroy` and `shatter` act on editable shapes with the v7 system and on every other prop with the physics fragments; `fall` (v7) and `hit` (stage 4) coexist | `merge` 13 |
| Test harness | `tools/render-test/lib.mjs`, `tests/*.test.mjs` | Shared headless harness with page hooks (`S.test.*`) | all of the above |
| Fixes | `model.js`, `server.src.mjs` | Procedural-prop parameters were silently dropped by `addObject`; `patch_scene` edited scene 0 instead of the selected scene and left the view there | `env`, `mcp` |
| Asset discovery | `source/src/discover.js`, live commands `find` / `assets`, MCP tool `toonstudio_find` | Ranked search over 1,500 assets and capabilities (people, props, built-in kits, sounds, music, mocap clips, script commands, worlds, styles, moods) with synonyms, typo tolerance, kind/category filters, `inspect` and an overview; every hit carries a ready-to-paste snippet. The quality check now says "Did you mean ..." for wrong ids | `discover` 27, `snippets` 8, `mcp_tools` 30 |
| Projects | `toonstudio_project`, live command `project_store`, `openProjectData` / `snapshotFilm` in `main.js` | `info` (scenes, assets used, missing assets with suggestions), `list`, `save`, `load`, `duplicate`, `delete`, `validate` (all scenes). Snapshots use the app's own film format (keeps manual edits) and live in the browser's localStorage, so they survive reloads | `mcp_tools` 30 (includes a real page reload) |
| Audio ducking | `source/src/duck.js`, `speech.js` (live + export mixers) | Scene option `duck`: music (or effects) dips under dialogue or fixed time windows; amount, attack, release, targets. Off by default, so existing films are unchanged. Measured on the real mix: a 70 percent duck gives exactly 0.30 of normal loudness inside the window and 1.00 outside | `duck` 23 |
| Fix (stage 6) | `live.js` | `validate` with `scene: "all"` used the film's total duration as the scene count (found by the new tool test) | `mcp_tools` |

### Cinema camera (2026-12-23)
`slowmo` / speed ramps (`source/src/timewarp.js`), live shots `ots`, `frame`, `dollyzoom` and depth of field `focus` with rack focus (`source/src/cine.js`, `dof.js`). Test: `camera` 28 checks.
Fixed the same day (test `limits`, 19 checks): the editor keys, draws and drags keys correctly in slow motion; depth of field now sees glass and smoke; `frame`, `ots` and `dollyzoom` turn, lift or come closer to get past walls and fixed props (`"avoid": false` to stop it).
Auto-framing now rehearses the whole shot (`source/src/avoid.js`, test `avoid`, 12 checks): moving props, bystanders and a walking subject are taken into account, the camera glides between positions, and walls or objects in front of the subject may cover at most about 7% of the picture.
Remaining limits: scenery behind the subject can still fill the background; the camera turns at most 75 degrees from the ideal angle, then comes closer with a wider lens; the rehearsal covers the first 40 s of a shot.

## Directive coverage (honest)
EXISTS = built and tested; PARTIAL = some of it; OPEN = not started.
| Directive section | Status | Notes |
|---|---|---|
| 3 Characters | PARTIAL | 45+ human avatars, wardrobe, `body` proportions, 13+ `express` moods. OPEN: animals audited as rigged characters (animal props exist), presets save/load, hair/accessory variety, finger articulation |
| 3.3 Face / lip sync | PARTIAL | Kokoro voices, mouth shapes, moods. OPEN: viseme upgrade, eye-direction/brow control audit, tears |
| 4 Animation | PARTIAL | ~160 CMU mocap clips (fight, dance, jump, climb, run), scripted `fall`, physics ragdoll. OPEN: state machines, layering/additive, group choreography tool, blending controls |
| 5 Environments | PARTIAL | Worlds, object library, env kits. OPEN: terrain generator, room/interior generator beyond `room`, solid collision for kits and shapes |
| 6 Vehicles | PARTIAL | Drive, reverse, steering, seats. OPEN: suspension, vehicle-vs-vehicle collision, other vehicle types, deformation |
| 7 Physics / destruction | PARTIAL | Props physics, explosions, ragdoll (+ props/cars), fragments. LIMITS: fragments are generated shapes (not cut from the mesh), collide with ground and each other only; ragdoll joints have no angle limits; prop colliders are boxes; walls break into slabs |
| 8 Cameras | EXISTS | follow, orbit, sweep, whip, crashzoom, handheld, ots, frame, dolly zoom, depth of field, slow motion / speed ramps. |
| 9 Lighting / materials / quality | PARTIAL | looks, styles, draft/standard/cinema. OPEN: light tracks, HDR, area lights, material presets, quality preset set |
| 10 VFX | PARTIAL | World + screen FX, weather, explosions, smoke, muzzle, dust. OPEN: untested snow/fog/embers, water splashes, magic/electric |
| 11 Audio | PARTIAL | 435 sounds, music, captions, footsteps, opt-in ducking. OPEN: volume automation tracks, spatial pan, licence ledger |
| 12 Film pipeline | PARTIAL | Multi-scene film, autosave, named project snapshots (save/load/duplicate/delete via MCP). OPEN: multi-track project schema, continuity tools, templates |
| 13 MCP | PARTIAL | 13 tools (10 original + `toonstudio_validate`, `toonstudio_find`, `toonstudio_project`). OPEN: character, camera, audio and film-timeline tool groups |
| 14 QC | PARTIAL | v1 (see above). OPEN: foot sliding, face/lip-sync, dialogue timing, transitions, textures, export recovery |
| 15 Performance | OPEN | no profiling; large worlds untested in real browsers |
| 18 Tests A-H | OPEN | 12 suites + 16 films exist; the eight directive scenarios are not written yet |

## Known defects and notes
- The live Render site showed two cars of one model painted the same colour; the repo code paints them independently (`paint.test.mjs`), so the live build was older than the repo. Redeploy to get it.
- Catalog prop `qs-street-empty-water` renders as an opaque plane; use `proc-water` instead.
- World scale: 1 engine unit is about 0.57 m (people about 3 units tall); QC thresholds follow that.
- Upstream `tests/run.mjs` and `seq.mjs` expect system Chrome at `/usr/bin/google-chrome`; use `CHROME=` (see above).

## Test results (2026-12-21, this sandbox, software GL)
- 16 of 16 regression films (`tests/run.mjs`) clean on the merged build.
- paint 5/5, qc 13/13, env 11/11, ragdoll 14/14, ragdoll_collide 11/11, destroy 22/22, merge 13/13, discover 27/27, snippets 8/8, duck 23/23, mcp 23/23, mcp_tools 30/30 (real server + page + MCP client, includes a page reload): 200 checks.
- Search quality is checked against the real catalog (for example "red sports car" returns the Ferrari first, "danfo bus" the Nigerian bus, misspellings such as "ferari" still resolve), and every "use" snippet the search hands out was built into a real scene with zero warnings.

## Next (in order)
1. Cameras: done (2026-12-23).
2. Lighting and material presets, light tracks, HDR; quality presets.
3. Audio: volume automation tracks, spatial pan, licence ledger.
4. Characters: animal rig audit, character presets save/load, lip-sync upgrade; animation layering.
5. Film pipeline: multi-track project schema, continuity checks, templates; more MCP tool groups (character, camera, audio, timeline).
6. Vehicle collisions and suspension; solid collision for env kits.
7. Directive tests A-H; QC extension (foot sliding, face/lip-sync, dialogue timing).

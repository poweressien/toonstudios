# ToonStudios production-engine progress (honest ledger)

Status: INTERIM BUILD (v7.1). Not the finished studio. Directive sections done vs open:

## Done and render-tested
- Reverse driving: `drive` with `reverse:true` (nose stays forward). Top-down test PASS.
- `seat`: actor now walks to the door, faces the car, then sits (no sideways slide). Render test PASS (entry clip rough, see limits).
- Camera macros: orbit, sweep, whip, crashzoom, handheld; `follow` hard-starts. Orbit tested; others untested.
- World FX: shockwave, stars, spark, fire, confetti, money, tyresmoke. Tested PASS.
- Screen FX: speedlines, flash, impactframe, vignettepulse (preview, screenshot and export). Tested PASS.
- proc-car steering: front wheels yaw and steering wheel rotates from heading change. Render runs clean; steer angle is subtle at test speed.
- `S.test.shot` composited frame renderer; `tools/render-test/seq.mjs` frame-sequence tool.

## Not built yet (directive sections)
3 character engine (face/lip-sync/presets), 4 blending/state machines, 5 environment generators,
6 suspension/collision/more vehicles, 7 ragdoll/destruction, 9 lighting/material/quality presets,
10 weather VFX, 11 voice/mixing/licence ledger, 12 film project/continuity, 13 new MCP tools,
14 automated QC, 15 performance.

## Known limits
- Sandbox cannot reach asset sites; no external assets were added.
- Entry/sit pose can clip the door briefly.
- Contact-sheet haze seen once around shockwave; unverified.

## Setup
`cd source && npm install && node build.mjs` then open site/ToonStudio.html. See site/CLAUDE_BRIEF.md.

## v7.2 additions
- Editable objects: `proc-shape` props built from `parts` (box, sphere, cylinder, cone, torus, capsule, prism, plane) with `edit` command (recolour, scale, move, rotate, hide/show) animated on the timeline. Tested PASS (recolour + render).
- Styles: realistic, anime, lowpoly, noir added to badguys/night/storybook. Render tested (anime, realistic).
- Limits: parts can't yet be grouped/parented or merged; no boolean cuts; realistic is a soft-shaded look, not photoreal.

## v7.3 additions
- Object library (source/src/shapes.js): 29 editable presets (buildings, nature, furniture, vehicles, street furniture, pool, road). All render with zero warnings (grid test); house/shop/tree/palm/hut/pine/bus checked visually.

## v7.4 additions (all render-tested, tests/run.mjs ALL PASSED, 13 films)
- World builder: city, village, compound, forest, desert, room (shapes.js buildWorld). Visually checked.
- Weather overlays: rain, snow, fog, motes, embers, lightning. Rain + lightning visually checked; snow/fog/embers untested.
- Destruction: `destroy` command on proc-shape props. Visually checked (parts blast, tumble, land).
- Faces: `express` command, 9 new moods (only visually unverified close-up: needs a face close-up test).
- Body proportions: `body` on cast. Width/height verified visually; head/arm/leg bone scale unverified.
- Motions: fight/dance/jump/climb/run clips already in catalog (CMU mocap); documented.
- Automated tests: `node tests/run.mjs` (renders every tests/films/*.json, fails on warnings or blank frames).
## Still not built
Ragdoll on actors, glass-specific shattering, grouping/merging parts, new MCP server-side tools (page-side commands are already reachable via set_scene), performance profiling, lip-sync upgrades, custom skeleton editing.

## v7.5 additions
- destroy: outward kick for centre parts + bounce; rain scales with frame area (9:16 portrait gets proper density).
- shatter: glass parts burst into 20 shards (render-tested).
- compose / group selectors (@group) and prop `repeat` clone (render-tested: house+tower+bench as one object, group recolour).
- fall: character knock-down with slide, flail, bounce, get-up (render-tested; not true physics ragdoll: scripted, deterministic).
- Faces: moods verified in tight close-up (laugh, shout, angry, surprised). Subtle at wide shots; use close cameras. Happy smile is weak on these avatars.
- Library lookups through the existing catalog tool (filter shapes/styles/moods/worlds/commands); no server change needed.
- Tests: tests/films now 16.
## Honest limits
- fall is scripted, not simulated ragdoll; no actor-vs-world collision.
- Server-side MCP tool list is unchanged (new features work through set_scene/patch_scene/catalog).
- Performance profiling not done; large world (city size 60+) untested for frame rate in real browsers.

## v7.6
- proc-car: suspension (pitch/roll/bounce on a tilt group), wheel roll integrates travel along nose (no back-and-forth spin on turns).
- physics: `phys:{mode:"kinematic"}` — cars/scripted props shove dynamic props (verified: car knocks an orange barrel away in frame sequence).
- seat: actor stands facing the car (`lead`), then slides in and sits; hip lift; default entry smoother (use dur ~1.8).
- tests/films/first_lesson.json: boy-learns-to-drive film with kinematic car + barrel.
- Not live-verified: live site still v7.5 until deployed. Limits: no ragdoll physics on characters, hands not gripping wheel.

## Stages 1-6 (merged on top of v7.5, 2026-12-21)
Quality-control tool (`toonstudio_validate`), environment kits (tunnel, bridge, water), physics ragdoll/hit reactions with prop and car collisions, physics destruction for any prop, asset discovery (`toonstudio_find`), project snapshots (`toonstudio_project`), opt-in audio ducking (`duck`), 12 automated suites. Details, files, limits and test results: `docs/UPGRADE_LEDGER.md`. Command routing: `destroy` / `shatter` keep their v7 behaviour on editable shapes and use physics fragments on every other prop.

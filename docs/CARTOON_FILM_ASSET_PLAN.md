# ToonStudio: asset and engine plan for cartoon-film quality (Bad Guys / Kung Fu Panda / GOAT class)

Audited against this repo: 115 people, 593 props, 413 sound effects, 22 music tracks, about 280 mocap clips, 3 toon looks (badguys, night, storybook).

## 1. What those films actually do (research)

**The Bad Guys (DreamWorks, 2022 / 2025).** Illustrated-storybook look inspired by Spider-Verse: painterly textures, visible line work, simplified hand-drawn-feeling scenes, and effects (explosions, smoke, dust, speed lines, smears) that are drawn 2D and composited over 3D. Characters get drawn expression lines on the face, unusual full-profile poses, and lens-distortion tools. The Wild Robot (same studio) followed the rule: paint the bush, do not make a realistic bush and filter it.

**GOAT (Sony Pictures Animation, 2026).** An evolution of the Spider-Verse look: comic-book feel, basketball/foil-card inspired trails and holographic accents, anime-influenced posing, mixed frame rates and exaggerated animal-specific movement. Lighting and world physics follow live-action film rules, so the world is stylised but lit like a movie.

**Kung Fu Panda (DreamWorks, 2008 to 2024).** Chinese painting influence: negative space in calm scenes, ink-wash sequences, painted brush strokes in fights (KFP4), dynamic cameras in action and a calmer, restricted camera in dialogue. Heavy fur/cloth simulation, filmic path-traced lighting, and live-action stunt references to ground the combat.

**Shared lessons for ToonStudio:** (1) the look comes from shading + line + 2D effects + camera language, not from realistic models; (2) every shot has one clear subject and one clear action; (3) worlds are dressed densely; (4) sound and music carry half the energy.

## 2. Asset categories, what we have, what is missing

| # | Category | Have now | Missing (priority) |
|---|---|---|---|
| A | Characters | 115 Rocketbox humans with wardrobe, lip-sync morphs; 12 Quaternius animals (clips, no faces); 20 Kenney cartoon pets; 12 Kenney mini characters | **P1** rigged talking animal heroes (wolf, shark, snake, panda, goat-type) with jaw/eyes/brows; background extras; face presets (smirk, shock, double-take) |
| B | Motion | walk/run/idle/talk/sit/dance, 10 fight, 4 climb, 2 jump, IK poses (aim, guard, cower, hands-up) | **P1** kung fu set (kicks, blocks, spins, flips), parkour (vault, slide, roll), hit-react and knockout, driving idle, cheer/taunt acting beats |
| C | Environments | 593 props: 72 road pieces, city buildings, bridge pillars, streets, nature, interiors; 5 basic sets; 16 prefabs | **P0** sky/HDRI backdrop, water (sea/river), tunnel and underpass kit, interiors (bank, vault, dojo, arena, warehouse, jail), mountain/bamboo/temple kit, rooftops, night neon signage |
| D | Props and vehicles | ferrari-458, 15 kv/kn cars, boats, motorbikes, furniture, appliances | **P1** cars with named doors/wheels, helicopter, plane, heist items (safe, cash, gold, lasers), sports gear, Chinese-architecture pieces |
| E | Materials/textures | procedural PBR on realistic props | **P2** painterly textures, paper/canvas grain, halftone and brush-stroke overlays |
| F | 2D/3D effects | explosion, muzzle, smoke, dust, physics impacts | **P0** speed lines, impact stars, smears, shockwave rings, tyre smoke + skid marks, sparks, fire, rain, falling leaves/confetti/money, glass shatter, trails, ink splashes |
| G | Camera/post | cut, move, shake, follow (chase), letterbox, vignette, grain, grade, motion blur (cinema) | **P0** slow motion/speed ramp, whip pan, crash zoom, dolly zoom, depth of field, bloom, comic-panel split screen, wipe transitions |
| H | Sound | 413 SFX (everyday, Kenney, Oculus, game), engine/skid/horn/siren/whoosh | **P1** vehicle pass-by and layered engines, cloth/foley, kung fu hits, crowd, stingers, record scratch; **P1** more music (chase, funk/jazz heist, orchestral, Chinese instruments, hip-hop sports) |
| I | Typography/graphics | caption burn-in | **P1** comic fonts for onomatopoeia (BAM, VROOM), title cards, fictional signage/logos |
| J | Physics | rigid-body props, impact thud+dust | **P2** ragdoll, glass/wood destruction, cloth/hair, car suspension and body roll, water splash |
| K | Pipeline/QA | render-test harness, screenshots | **P0** scene templates (chase, fight, heist, dialogue), automatic preflight (empty frame, clipped camera), asset ingest script, licence ledger |

P0 = needed before any film can look right. P1 = needed for character/action films. P2 = polish.

## 3. Fixed in this update

1. **Same-model cars shared one paint** (`actor.js`: SkeletonUtils.clone shares materials, so repainting one car repainted all). Materials are now cloned per instance. Tested: black + silver Ferrari side by side render correctly (before: both grey).
2. **Director rules** added to the Claude brief (`realbrief.js`, `CLAUDE_BRIEF.md`): always use `style` + `quality:"cinema"`, never finish on the bare stage set, camera clearance and shot-length rules, one action beat per scene, three sound layers, screenshot-check every scene before export.
3. Rebuilt `site/ToonStudio.html` from source (the unpatched source builds byte-identical to the committed file, so nothing else changed).

## 4. Where to get the missing assets (licence-safe)

The build sandbox can only reach GitHub, so these must be downloaded on your PC (or by a GitHub Action, which has full internet), then dropped into the kit and registered in `catalog.json`.

| Need | Source | Licence | Notes |
|---|---|---|---|
| Low-poly cities, interiors, vehicles, characters | Kenney.nl (already used) | CC0 | more packs: City Kit Commercial/Suburban/Roads (done), Modular Buildings, Furniture, Fantasy Town, Space/Racing |
| Animated animals, buildings, characters, props | Quaternius.com | CC0 | Ultimate Animated Animals (more species), Medieval/Ninja/Modular packs |
| HDRI skies, textures, models | Poly Haven | CC0 | pick 6 to 10 skies: day, golden, dusk, night city, overcast, studio |
| PBR textures | ambientCG | CC0 | asphalt, concrete, brick, wood, tile, grass, water |
| Kung fu, parkour, hit reactions, driving | Mixamo (Adobe account) | free for use in projects; check terms, do not redistribute as a pack | retarget to the Rocketbox skeleton with `tools/cmu_retarget.py` style script |
| Sound effects | Freesound (filter CC0), Kenney audio | CC0 / per-file | engines, skids, pass-bys, foley, crowds |
| Music | Tanner Helland (already), Kevin MacLeod / Incompetech | CC BY (credit required) | need credit line in video description |
| Comic fonts | google/fonts on GitHub | OFL | Bangers, Luckiest Guy, Permanent Marker |
| Rigged animal heroes with faces | Blender Studio / Blender Foundation open-movie rigs, Sketchfab filtered to CC0/CC-BY | per-file | needs a Blender step to match the Rocketbox skeleton, or use humans wearing animal heads |

## 5. Build order

1. **P0 engine, no downloads:** 2D effects pack in code (speed lines, impact stars, smears, shockwave, skid marks, rain, sparks), camera helpers (slow-mo, whip pan, crash zoom, DOF, bloom), sky backdrop and water plane, scene templates, preflight checker.
2. **P0/P1 environments:** tunnel/expressway kit, bridge with road deck, dojo/temple/bamboo kit, bank/vault, stadium (Kenney + Quaternius).
3. **P1 characters and motion:** animal heroes, kung fu/parkour/hit-react clips.
4. **P1 sound and music:** vehicle, impact, foley, crowd, 10 new music cues.
5. **P2:** painterly textures, ragdoll, suspension, destruction.

## 6. Research sources
- befores & afters / Cartoon Brew / VFX Voice coverage of The Bad Guys and Bad Guys 2 stylisation; befores & afters "paint the bush" (The Wild Robot)
- Creative Bloq, TheWrap, Cartoon Brew, AWN coverage of GOAT (2026) visual style
- CGW "Stuffy Fight" (Kung Fu Panda 2008), NBCUniversal and Animation Guild coverage of Kung Fu Panda 4

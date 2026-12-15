# ToonStudio Asset Kit

Realistic 3D people you can reuse in any video, plus motion clips, props, sound effects, music and voice tools.
Everything has a recorded licence in `catalog.json` and `CREDITS.txt`. All of it can be used in monetized videos
(Facebook/YouTube) as long as you keep the credits below. Nothing here uses non-commercial licences.

## What's new in v3 (added on top of everything above; nothing was removed)

- **MP4 export** (Export > Video MP4): every frame rendered offline with WebCodecs, H.264 + AAC with sound, exact timing, the tab can stay in the background. WebM and PNG export are still there.
- **Films with many scenes**: the Scenes panel (left) adds, duplicates, reorders and deletes scenes. Export joins them into one MP4. Save/Open keeps the whole film. Scripts accept `{"scenes":[...]}`; per-scene `"fade":[in,out]`.
- **Physics props** (Rapier): `"phys":{"mode":"dynamic","mass":8}` on any prop; stacks, falls, tumbles, repeatable. Explosions throw them.
- **Effects**: explosion, muzzle flash, smoke, dust (`"do":"fx"`), with camera shake from explosions.
- **Captions** burned into the picture and the exports.
- **Look-at and reach/point**: the head turns toward a person/prop; an arm reaches a person, prop or point (two-bone IK).
- **Automatic footsteps** under every walk/run (`"footsteps":true`).
- **Live link** knows all of this: set whole films, switch scenes, MP4 export.

Limits of the new parts: IK is arms and head only (no foot IK), reach targets are approximate chest height; physics applies to props (people are not ragdolls and don't collide); scenes of a film share the first scene's size and fps; browser voices are not in MP4/WebM-from-buffer exports (use Kokoro or voice files).

## What is inside

| Folder | What | Licence |
|---|---|---|
| `avatars/` | **45 realistic people** (GLB): men, women, boys, girls, workers in uniform. Full skeleton, hair, clothes, textures, 67 face morph targets (15 lip-sync visemes + 52 ARKit expressions). | MIT (Microsoft Rocketbox) |
| `wardrobe/` | Small masks that let ToonStudio re-paint **skin tone, hair colour and clothes** (Ankara, kente, adire, aso-oke, plain colours) on 44 of the 45 people. | made for this kit (CC0) |
| `animations/` | `anim_m_*.glb` (164 clips) and `anim_f_*.glb` (151 clips), each set split over 3 files (ToonStudio loads them together): idles, talking gestures, listening, laughing, walking and running styles, dancing, waving, cheering, sitting, phone, documents, drinking, door... Real motion capture. | MIT (Microsoft Rocketbox) |
| `props/` | **47 realistic-style props and places** (furniture, room shell, Nigerian-style bungalow with zinc roof, compound wall and gate, market stall, kiosk, generator, water tank, danfo bus, keke, okada, road and ground tiles, trees...) at real metre scale, plus 38 stylized low-poly Kenney pieces. | realistic: made for this kit (CC0); stylized: CC0 (Kenney) |
| `audio/sfx`, `audio/music` | 61 sound effects (34 everyday ones I synthesised: knocks, footsteps, door, rain, wind, thunder, horn, phone, doorbell, generator hum, crickets, birds, crowd... plus 27 game-style Kenney ones) and 18 original music tracks. | SFX CC0; **music CC BY 4.0 - credit required** |
| `voices/` | `VOICES.md` (all voice options with licences), YarnGPT2 script for Nigerian-accent voices, `voices.json`. | see file |
| `dialogue/` | Put your voice-over WAV/MP3 files here. | yours |
| `examples/` | Three ready Scene Scripts (`naija-compound.json` shows wardrobe, realistic props and sound). | |
| `ToonStudio.html` | The animation tool with **realistic mode**. | yours |
| `CLAUDE_BRIEF.md` | Paste into any Claude chat so it can write realistic scenes (with wardrobe) for you. | |
| `live/` | **ToonStudio Live**: lets Claude Desktop / Claude Code drive ToonStudio directly (build scene, take screenshots, fix, export). See `live/README.md`. | |
| `source/` | ToonStudio source code. `tools/` is how the kit was built. | |

## Make a video

1. Open `ToonStudio.html` (double-click; Chrome or Edge on desktop).
2. Press **Load asset kit...** (left panel) and pick this folder. (Or run `run-server.sh` / `RUN-SERVER.bat` and it loads by itself.)
3. Click a person under **Realistic people** to add them. Click a prop under **Kit props & places**.
4. Select a person. In the right panel choose **Skin tone, Hair colour, Top fabric, Trousers/skirt, Elder** and tick **Accessories** (gele, fila, agbada, wide sleeves, cane, beads, glasses, bowtie, cap).
5. **+ Motion**: Walk to..., Run to..., **Say...** (lip-sync + gesture + mood), **Play clip...**, Wave, Laugh, Shrug, Dance...
6. **+ Music...** and **+ Effect...** add sound at the playhead. **Import voice file...** brings your own recordings.
7. **Export...**: **WebM now contains the sound** (music, effects, voice files, Kokoro). PNG sequence exports the sound as `..._audio.wav`.
   **Browser voices** cannot be turned into a file by any website; when your scene uses them, Chrome asks you to share this tab with "Share tab audio" ticked and records them live. If you decline they are silent in the file.

**Live (best):** follow `live/README.md` so Claude builds and checks the scene itself.

Or let Claude write it by copy and paste: paste `CLAUDE_BRIEF.md` into a Claude chat, add your story, paste the JSON reply into **Scene Script...** > Build.
`examples/` shows the format. Cartoon characters from the original ToonStudio can share the same scene.

## Wardrobe in Scene Scripts

```
{"id":"baba","avatar":"male_adult_05","at":[0,1],"skin":"dark","elder":true,"outfit":"white","acc":["agbada:asooke-blue","fila:asooke-wine","cane"]}
{"id":"mama","avatar":"female_adult_14","at":[2,1],"skin":"brown","outfit":"ankara-red","lower":"adire-indigo","acc":["gele:ankara-orange","beads"]}
```
Skin: deep dark brown light-brown tan olive light pale. Hair: black dark-brown brown auburn blonde ginger grey silver white (or any "#rrggbb").
Fabrics: ankara-blue/red/green/orange/purple/teal, kente-gold/royal, adire-indigo/green, asooke-wine/blue/gold, lace-white and plain colours.

## Using the files outside ToonStudio

Everything is standard glTF 2.0 (.glb, meshopt-compressed: Blender 4+ needs the "meshopt" glTF option, three.js needs MeshoptDecoder, Godot 4.3+ and Unity via glTFast support it).
- People are in metres, facing +Z, skeleton named `Bip01_*`. Any clip fits any avatar whose catalog entry says the same `anims` set, by bone name.
- Face morphs are named like `AA_VI_10_aa` (visemes) and `AK_25_JawOpen` (ARKit).
- Wardrobe repainting and accessories are ToonStudio features (`src/wardrobe.js`); the GLBs themselves keep their original clothes and hair.

## Honest limits

- **Representation:** Rocketbox only has a few Black/African characters, so most of the Nigerian look comes from the wardrobe system: it re-paints skin, hair and clothing on the existing bodies and faces, and adds gele, fila, agbada and wide sleeves as simple 3D shapes on the skeleton. It does **not** change face shape, body shape or age. "Elder" means grey hair/beard (plus cane and slower walking) - no wrinkles, no stooped posture. Faces remain Rocketbox faces. The agbada and sleeves are rigid shapes (not cloth simulation), so big arm movements can poke through them. Re-painting is automatic: if a colour looks wrong on one person (some clothes share colours with skin) pick another fabric or leave that part "(original)".
- **Wardrobe availability:** `chef_female_01` has no wardrobe masks (original look only).
- **Looks:** realistic but game-quality, not film-quality.
- **Realistic props/places** are simple textured models I generated (boxes, cylinders, procedural textures). They match the people far better than the cartoon pieces but are not photoscans or film assets. Vehicles and the bungalow are blocky.
- **Synthesised sound effects** are simple (good for background/foley); the Kenney ones are game-style.
- **Locomotion** is in place and driven by ToonStudio, so feet can slide slightly when speed is changed. Sit clips need a chair; the person otherwise floats.
- **Voices:** Kokoro (neural) and Nigerian-accent voices could not be tested in my build environment (no access to model downloads). The in-browser Kokoro path and `yarngpt_generate.py` follow their documentation but are untested; lip-sync from audio files, imports, mixing and browser voices are tested.
- **Music**: I left out every track in that library that is a remix of copyrighted game music. YouTube Content ID can still wrongly flag any music; keep the credits and the licence link ready. Moods in `catalog.json` are guesses from the titles, so preview before using.
- **Rocketbox licence history:** announced for research and academic use, relicensed to MIT in December 2020. The MIT licence text is in `licenses/`.

## What's new in v5 - real assets and the walking fix

- **Walking fixed.** The motion-capture clips carried a baked backward tilt on the root bone, so people walked leaning back. Every walk, run, sneak and standing-gesture clip is now upright. People turn to face their destination first, then move at each clip's measured natural speed, so feet no longer slide.
- **198 real 3D models from GitHub (Kenney + Quaternius, CC0)**: animals (cow, horse, deer, wolf, fox, dog...), cartoon pets, fish, dolphin, whale, 15 cars/trucks/ambulance/fire truck, boats, ships, trains, motorbike, buildings, roads, street signs, trees, crops, furniture, food, survival tools. 60 of them are animated: use `"anim":"Walk"`, or `{"do":"travel","to":[x,z],"clip":"Gallop"}` to make one run across the scene.
- **287 real sound recordings**: 172 Oculus Audio Pack (CC BY 4.0, credit needed), 57 Kenney, 58 Ben Burnes: doors, footsteps on many surfaces, impacts, machines, household, weather, water, animals, ambience loops.
- **117 extra motion-capture clips from Carnegie Mellon (cmu_ ...)** retargeted to both male and female sets: drinking, sweeping, mopping, lifting, boxing, kicks, basketball, dancing, climbing, laughing, directing traffic, careful sneaking, limping.
- The kit now has 426 props, 413 sound effects, 22 music tracks, 281 male / 268 female clips, 115 people. Nothing from v4 was removed.

## What's new in v4 - the "x2 assets" release (everything above is still here)
| | v3 | v4 |
|---|---|---|
| People (rigged, lip-sync, wardrobe) | 45 | **115** (all Rocketbox avatars: more adults, firefighters, soldiers, pilots, police, medical staff, builders, children) |
| Realistic props and places | 47 | **190** (+ the 38 stylized props = 228) |
| Sound effects | 61 | **126** |
| Music | 18 | **22** |
| Ready-made set layouts ("prefabs") | 0 | **15** |
| Kokoro voices (American + UK) | 13 | **28** |

- **Prefabs**: `"prefabs":[{"id":"classroom","at":[0,0],"face":0}]` places a whole classroom, market, church, hospital ward, street junction, village compound, living room, bedroom, football pitch, wedding event, office, construction site, petrol station, village road, mosque yard or tailor shop in one line. List: see CLAUDE_BRIEF.md.
- **New props**: schools (desks, blackboard, goalposts), church and mosque items, household items, 10 buildings (two-storey house, bungalow, duplex, huts, shops, school block, church, mosque), roads and street furniture, nature (baobab, palm, crops), vehicles (pickup, ambulance, police car, coach, trucks, canoe, bicycle), market goods, hospital and office items.
- **New sounds**: animals (dog, cat, rooster, owl, frogs), crowds (cheer, laugh, gasp, market, stadium, children), traffic and vehicles (crash, screech, motorbike, helicopter), household (kettle, frying, tap, plates, locks), impacts (punch, gunshot, explosion, glass), comedy (boing, sad trombone), tools, weather and places (rain on a zinc roof, river, ocean, jungle), church choir pad, danfo horn, market hawker calls.
- **Voices**: 28 Kokoro voices (American and British). **voices/make_dialogue.py** turns every "say" line into a voice file, with Nigerian-accent voices (YarnGPT2) or American/UK (Kokoro); it picks a voice by the person's gender and keeps it fixed per person. Untested here because model downloads were blocked: see voices/VOICES.md.
- **Known limits**: the swimwear and military avatars are included as-is; the burqa avatar has no wardrobe recolour; a few new props are simple shapes (kettle, campfire flame, fabric rolls, basin, handbag).

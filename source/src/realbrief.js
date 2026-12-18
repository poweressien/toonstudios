// Builds the instructions that teach any Claude chat to write REALISTIC scenes (GLB actors, mocap clips, voices, sound).
import { kit } from './kit.js';
import { ALIAS } from './amotions.js';
import { MOOD_NAMES } from './actor.js';
import { SKIN, HAIR, FABRIC_NAMES, ACCESSORIES } from './wardrobe.js';
import { PREFABS } from './prefabs.js';
import { KOKORO_VOICES } from './speech.js';

export function realBrief() {
  const c = kit.catalog;
  const people = c ? c.avatars.map((a) => `  ${a.id} - ${a.appearance}`).join('\n') : '  (load the asset kit in ToonStudio and copy these instructions again to get the real list)';
  const clips = c ? [...new Set(c.animations.m.clips.map((x) => x.name))].join(' ') : '(see catalog.json)';
  const props = c ? c.props.map((p) => `${p.id}${p.style === 'realistic' ? '*' : ''}${p.animated ? '~' : ''}`).join(' ') + '   (* = realistic style, ~ = animated creature/vehicle: has clips, see ANIMATED PROPS)' : '';
  const sfx = c ? c.audio.filter((a) => a.kind === 'sfx').map((a) => a.id).join(' ') : '';
  const music = c ? c.audio.filter((a) => a.kind === 'music').map((a) => `${a.id} (${a.mood})`).join(', ') : '';
  return `You are writing a REALISTIC scene for ToonStudio (3D, realistic people with motion-capture animation and voices).
Reply with ONE JSON object only (no commentary, no markdown fences). I will paste it into ToonStudio > Scene Script.

{ "name":"Market talk", "set":"stage", "fps":24, "width":1280, "height":720,
  "cast":[ {"id":"ada","avatar":"business_female_01","at":[-2,1],"face":0},
           {"id":"emeka","avatar":"male_adult_12","at":[3,1],"face":-90} ],
  "props":[ {"id":"house","glb":"city-building-small-a","at":[0,-6],"gscale":4} ],
  "audio":[ {"t":0,"id":"daybreak","vol":0.25,"loop":true} ],
  "timeline":[
    {"who":"ada","do":"walk","to":[0,1.5]},
    {"who":"ada","do":"say","text":"Good morning, how was your night?","voice":"kokoro","voiceName":"af_heart","mood":"happy"},
    {"who":"emeka","do":"say","text":"Fine, thank God. Let us start.","voice":"kokoro","voiceName":"am_adam","after":"ada"},
    {"who":"emeka","do":"wave"},
    {"t":2,"do":"sound","id":"coin"} ],
  "camera":[ {"t":0,"pos":[0,3.2,9],"look":[0,2,0],"fov":35}, {"t":4,"dur":2,"pos":[1,2.8,6],"look":[0,2.4,0],"fov":30} ] }

RULES
- Floor positions are [x, z] (x = left/right, z = toward the camera). "face": 0 = looking at the camera, 90 = facing right, -90 = facing left. A person is about 3 units tall.
- Good camera for two people talking: pos [0,3.2,9] look [0,2,0] fov 35. Close-up on one person: pos [x,2.8,5] look [x,2.6,0] fov 28.
- Commands run in listed order. A command starts at its "t", or "after":"<id>" (+ optional "gap" seconds), or right after that same actor's previous action ends. "say" lines take as long as the speech lasts, so dialogue can simply be listed one line after another.
- Sets: stage (plain), street, living, kitchen, backyard.

ACTOR COMMANDS ("who" = actor id)
  walk, run, sneak  with "to":[x,z] (optional "clip" to change style, e.g. walk_cool_01, run_fast_01)
  face  with "to":[x,z]
  say   with "text", "voice" ("browser" | "kokoro"), "voiceName", optional "mood", "gesture" ("none" or a clip name)
        voice "file": use "file":"line1.wav" for a recorded or generated voice file (e.g. Nigerian-accent voices; put it in the kit's dialogue folder)
  play  with "clip" (any clip below), optional "dur" seconds, "loop", "speed", "mood"
  Shortcuts: ${Object.keys(ALIAS).join(' ')}
  Moods (face expression): ${MOOD_NAMES.join(' ')}
  Kokoro voiceName values: ${KOKORO_VOICES.map((v) => v[0]).join(' ')}  (af_/am_ = US woman/man, bf_/bm_ = UK woman/man)
  Browser voices use "voiceName" = the exact name of a voice installed on the viewer's device (leave empty for the default).
  Camera: {"who":"camera","do":"cut"|"move"|"shake","pos":[x,y,z],"look":[x,y,z],"fov":35,"dur":1}
  Sound: {"do":"sound","t":2,"id":"coin","vol":0.8}  or in the "audio" list (add "loop":true for music)

PEOPLE (use as "avatar")
${people}

MOTION CLIPS (for "play" or "clip")
  ${clips}
  (idle_*, gestic_talk_* are loops; wave, gestic_shrug, cheer... are short gestures. Sit clips only look right if the actor is in front of a chair-height prop.)

WARDROBE (optional on any cast member whose person supports it; makes Nigerian / elder / any look)
  "skin": ${Object.keys(SKIN).join(' | ')}
  "hair": ${Object.keys(HAIR).join(' | ')}   (changes hair, beard and headscarf colour)
  "outfit": fabric for the TOP, "lower": fabric for trousers/skirt. Fabrics: ${FABRIC_NAMES.join(' ')}
  "elder": true  (grey hair and beard unless "hair" is set; also give them walk_slow_01 / walk_injured, and the cane accessory)
  "acc": list of accessories: ${ACCESSORIES.join(', ')}. Give a fabric with a colon, e.g. "gele:ankara-red", "fila:asooke-wine", "agbada:asooke-blue", "agbada:kente-gold".
  Example: {"id":"baba","avatar":"male_adult_05","at":[0,1],"face":0,"skin":"dark","elder":true,"outfit":"white","acc":["agbada:asooke-blue","fila:asooke-wine","cane"]}
  Example: {"id":"mama","avatar":"female_adult_14","at":[2,1],"skin":"brown","outfit":"ankara-red","lower":"adire-indigo","acc":["gele:ankara-orange","beads"]}
  Honest limits: the faces and bodies are the kit's people with re-painted skin/hair/clothes; gele, fila, agbada are simple 3D shapes on the skeleton (not cloth simulation), so very wide arm motions can poke through the robe.

KIT PROPS. "style":"realistic" props are real-world metre scale and match the people (use "gscale" 1, or 0.8-1.5 to resize). "style":"stylized" (Kenney, low-poly) props need "gscale" 3-5 for buildings. Prop ids: ${props}
SOUND EFFECTS (use as "id"): ${sfx}
MUSIC (use as "id"): ${music}
Cartoon characters (preset/species/design) from the cartoon mode can be mixed into the same cast.

FILM, EFFECTS AND DIRECTING TOOLS (all optional; use them to make scenes feel directed)
- MULTIPLE SCENES: instead of one scene, send {"fps":24,"width":1280,"height":720,"scenes":[ {scene}, {scene} ]}. Each scene has its own set, cast, timeline, camera. Top-level fps/width/height are shared. Export joins them into ONE video. Per scene: "fade":[0.4,0.4] = fade in / out of black seconds (shows in exports).
- CAPTIONS: "captions":[{"t":1,"dur":2.5,"text":"Tunde! You are back.","pos":"bottom"}]  (pos: bottom | top). Burned into exports.
- PREFABS (ready-made sets, use these first to dress a location fast): "prefabs":[{"id":"classroom","at":[0,0],"face":0}] places a whole layout in one line (face rotates it, scale resizes). Available: ${Object.entries(PREFABS).map(([k, v]) => `${k} (${v.about})`).join('; ')}. People are NOT included: add your cast on top (cast "at" is in ToonStudio units, a prefab spans roughly 10-20 units). Add extra "props" for anything else.
- VOICE ACCENTS: Kokoro gives American and British voices that work immediately and export (see voiceName list). For a Nigerian accent the user must first run voices/make_dialogue.py on the script, which turns each say line into a voice file; set "defaultAccent":"nigerian" at the top and "accent":"american" or "british" on lines that should use Kokoro instead.
- ANIMATED PROPS (~ in the prop list: animals, fish, a fox, creatures): "props":[{"id":"cow1","glb":"qt-animals-cow","at":[0,3],"face":90,"anim":"Idle"}]. "anim" picks the clip (Idle, Walk, Gallop, Eating, Attack, Death... the catalog lists each prop's "clips"). Change clips on the timeline with {"who":"cow1","do":"anim","clip":"Eating","t":4}. Make one walk somewhere (it turns to face the target, plays the clip while moving, then switches to "end"): {"who":"cow1","do":"travel","to":[-4,2],"speed":1.5,"clip":"Walk","end":"Idle","t":2}. Use speed about 1.2 for Walk and 4 for Gallop/Run clips. Prop "scale" in the catalog already gives real-world size; use "gscale" to enlarge or shrink for comedy.
- CMU MOCAP CLIPS: clips named cmu_<category>_<what>_<NN_MM> (categories: walk, run, sneak_limp, jump, sport, fight, sit, chores, gesture, dance, climb) are extra motion-capture actions: drinking, sweeping, mopping, bending to lift, boxing, kicks, basketball, dancing, climbing a ladder, laughing, directing traffic. Use them like any clip: {"who":"tunde","do":"play","clip":"cmu_chores_sweep_floor_13_23","dur":4}. They play in place; walk and run ones are straight cycles (the engine moves the person). Sitting clips need a chair or stool placed under the person. Credit CMU in the video description: "Motion data: Carnegie Mellon University Graphics Lab Motion Capture Database (mocap.cs.cmu.edu)".
- WALKING & COLLISIONS: people never pass through each other or through solid things. Walk/sneak/run plan a route AROUND other people and around solid props, stop at arm's length when the target is a person, and walk right up to tables/chairs/sofas when those are the goal. Buildings, vehicles, trees, walls, fences, signs and large furniture are solid AUTOMATICALLY (by what they are); mark anything else with "solid":true (optional "r":radius in metres), or "solid":false to walk through something (rugs, roads and floors are never solid). While playing, people are also kept apart in real time (a person who walks into another one is eased aside), so crossing paths and late-listed walks still look right. "avoid":false on a walk turns the route planning off; "phantom":true on a cast member opts that person out of all collisions (ghosts, crowds in the background).
- GOOD WALK STYLES (tested: in place, upright, no drift): walk_neutral_01 (default), walk_neutral_02, walk_cool_01/02 (confident), walk_fast_01/02, walk_stroll_01, walk_slow_01/02 (heavy or menacing), run_neutral_01, run_fast_01. AVOID for normal walking: cmu_sneak_* and cmu_walk_walk_stealthily (lean 26-44 degrees), cmu_*_turn / _and_turn / wander / navigate clips (they turn on the spot and fight the engine's own steering), walk_start/walk_stop, run_start. Pick one walk clip per character and keep it.
- IMPORTED VIDEO (the user imports a file with the "Import video…" button, left panel > Sound; toonstudio_status lists "videos"). Two ways to use one: (1) BACKDROP, a video behind the 3D people: "backdrop":{"video":"street.mp4","at":0,"off":0,"dur":8,"vol":1,"audio":true} on a scene (it replaces the 3D set; add "keepSet":true to keep the set in front of the video). (2) CUT-IN, a scene that is only a piece of a video: {"name":"News","clip":{"video":"news.mp4","from":3,"to":9,"vol":1}} as one entry of "scenes". Sound of the video is mixed in and exported; frames are exact in the MP4 export. Never use a video name that status does not list; a warning says so.
- LOOK (cinematic mood, per scene): "look":{"sky":"day|golden|dusk|night|overcast","grade":"warm|cool|teal|film|noir","vignette":0.4,"bars":0.08}. sky changes the light, colour and haze of the scene; grade tints the finished picture; vignette darkens the corners (0-0.9); bars adds black letterbox bars (0-0.2 of the height). Shows in screenshots and exports. Use a look on every scene of a serious film (dusk+warm for emotion, night+cool for tension, overcast+film for realism).
- 9:16 FRAMING: a vertical frame is narrow, so put the camera far back (z 12-16) and stage people in DEPTH (walk toward the camera) instead of side to side; fov 36-42. Realistic props are life size: "travel-suitcase" etc. are big next to people, keep them out of the lower foreground.
- ATTRIBUTION: catalog items with "credit" need it written in the video description (Oculus sounds, the fox, Tanner Helland music). Everything else is CC0 or MIT.
- FOOTSTEPS: "footsteps":true (or "wood" | "gravel" | "concrete") adds automatic footstep sounds under every walk/run.
- LOOK AT: {"who":"baba","do":"look","target":"tunde","t":1,"dur":0.4} head turns to a person/prop id or a point [x,y,z]; {"do":"look","target":null,"t":4} ends it.
- REACH / POINT: {"who":"tunde","do":"reach","hand":"r","target":"baba","t":2,"dur":0.5} arm reaches that person/prop or point [x,y,z] (hand "r" | "l"); target:null lowers it. Good for handshakes, pointing, grabbing.
- PHYSICS PROPS: add "phys":{"mode":"dynamic","mass":8} to a prop (crate, barrel, ball, kit props) and it falls, stacks and tumbles for real. "mode":"static" makes it a solid obstacle. Optional: "release":2 (seconds it floats before dropping), "velocity":[x,y,z] (throw it), "restitution" (bounce 0-1), "shape":"box|ball|cylinder". Stack by giving a bigger "y" (height in metres, e.g. 1.2).
- EFFECTS: {"do":"fx","type":"explosion","at":[4,0.4],"t":2} types: explosion (also throws physics props away and shakes the camera), muzzle (gun flash), smoke, dust. Use "on":"<id>" instead of "at" to place it on a person/prop. Same thing as a top-level "fx":[{"type":"explosion","t":2,"at":[4,0.4]}].
- Export in ToonStudio: Export > Video (MP4) renders every frame offline with sound (exact timing, upload-ready); WebM and PNG still exist.

My story: `;
}

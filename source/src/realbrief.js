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

DIRECTOR RULES (read first; these exist because earlier films came out flat, boring and unusable)
1. LOOK: for any "cartoon / animated film / Bad Guys / Kung Fu Panda / Spider-Verse" request set top-level "style":"badguys" (heist/action), "night" (neon) or "storybook" (soft). Never deliver the plain realistic render as a cartoon. Final render: "quality":"cinema" (motion blur, filmic tone, shadows). ToonStudio is a stylised engine: never promise photorealism, say so.
2. WORLD: never finish a film on the bare "stage" set. Dress every location with real props (cr-/cc-/qs- road, building, light and sign pieces, trees, barriers, cones, vehicles, crowds) so something is in frame and moving past the camera. Set a sky (look.sky) and fog per scene.
3. CARS: ferrari-458 and kv-* accept "color" per car, so two cars of one model can differ. Keep each hero car the same model, colour and driver in every scene of a film.
4. CAMERA: one clear subject per shot, 1.5 to 3 s per shot, change angle every shot (wide, low tracking, over-shoulder, close-up, top). Keep the camera at least 3 units from any car body and never inside a prop, wall or ceiling. For speed: chase cars at 25+ units/s and keep roadside props near the lane so they streak past.
5. ACTION: every scene needs a visible beat (overtake, near miss, skid, jump, impact, reveal). A shot of two cars driving in a straight line is not a scene.
6. SOUND: three layers per scene (ambience, engine or movement, event effects) plus a music bed; match cuts with whoosh or impact sounds.
7. CHECK: after building, screenshot every scene at start, middle and end. Fix any shot that is mostly empty, mostly one colour, blocked or clipped BEFORE exporting. Report limits honestly.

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
- MORE EFFECTS (v7): world fx (use "at":[x,y,z] or "on":id, optional "dur"): shockwave (expanding ring), stars (cartoon impact stars), spark (falling sparks), fire (flames+smoke, "dur"), confetti / money (falling, "dur","radius"), tyresmoke (burnout/skid smoke). Screen fx (no position needed; "t", optional "dur","strength"): speedlines (manga speed lines), flash (white), impactframe (inverted flash), vignettepulse ("color":"120,0,0" red danger pulse). They show in screenshots and exports.
- CAMERA MACROS (v7), all {"who":"camera","do":...,"t":secs}: "orbit" ("center":[x,y,z],"radius","h","from","to" in degrees,"dur","fov"), "sweep" ("from":{pos,look,fov},"to":{...},"dur" = dolly / crane / push-in), "whip" (fast whip-pan to pos/look, "dur":0.3), "crashzoom" ("fov":14,"dur":0.25), "handheld" ("amount","dur"). "follow" now hard-starts at its "t" (it no longer drifts in from the previous shot). Prefer a few long moves over many static cuts: cutting every 2-3 s reads as a slideshow.
- REVERSING (v7): {"who":"car","do":"drive","path":[[x,z],...],"reverse":true,"speed":3} backs a car along a curve with its nose kept forward. Use "drive" for every car move; "travel" always turns the car to face its heading.
- EDITABLE OBJECTS (v7.1): prop {"id":"tower","glb":"proc-shape","at":[x,z],"parts":[{"id":"roof","type":"box|sphere|cylinder|cone|torus|capsule|prism|plane","size":[x,y,z] metres,"at":[x,y,z],"rot":[deg],"color":"#hex","metal":0-1,"rough":0-1,"glass":0-1,"emissive":"#hex","hidden":true}]} builds ANY object from parts (buildings, furniture, robots, towers). Edit live on the timeline: {"who":"tower","do":"edit","part":"roof"|"*","color":"#c00","scale":1.5 or [x,y,z],"pos":[x,y,z],"rot":[deg],"show":false,"dur":1,"t":2} = recolour / reshape / move / delete (show:false) / bring back. Duplicate = list another prop with the same parts. Sizes are metres (scaled by the world unit like proc-car).
- OBJECT LIBRARY (v7.2): {"id":"h1","glb":"proc-shape","preset":NAME,"color":"#hex","roof":"#hex","size":[w,h,d],"at":[x,z],"gscale":1} — NAME = house apartment shop tower hut tree pine palm rock bush fence wall streetlight bench table chair sofa bed tv car_box bus truck gate stage_light crate barrel sign pool road. Every part is editable with the edit command (part ids: e.g. house -> walls roof door win_l win_r step); extra "parts" are appended.
- WORLD BUILDER (v7.4): top-level "world":{"type":"city|village|compound|forest|desert|room","seed":1,"size":40,"center":[x,z],"colors":["#hex"],"density":60} (an array is allowed) generates a whole editable scene from the object library; "room" takes width/depth/height/floor/wall. Place it away from your cast or aim the camera at it.
- WEATHER (v7.4): {"do":"fx","type":"rain|snow|fog|motes|embers|lightning","t":0,"dur":20,"strength":0.8,"every":5} screen-space weather (fades in/out, identical in preview, screenshot and export).
- DESTRUCTION (v7.4): {"who":"tower","do":"destroy","t":3,"part":"*","force":5,"fade":3} blasts a proc-shape prop apart (parts tumble, land, optional fade) with shockwave/spark/dust fx (fx:false to skip).
- FACES (v7.4): {"who":"ade","do":"express","mood":"menace","t":1,"dur":3,"w":1} moods: happy sad angry surprised worried smug fear disgust determined menace tired shout laugh wink neutral. Works with or without speech.
- BODY (v7.4): cast member "body":{"height":1.15,"width":1.25,"head":1.15,"arms":1.1,"legs":1.1} reshapes proportions.
- MOTION CLIPS: fights, dance, jumps, climbs, runs already exist in the catalog (names starting cmu_fight_, cmu_gesture_dance, cmu_jump_, cmu_climb_, cmu_run_, run_fast_*): play with {"who":"x","do":"anim","clip":"cmu_fight_punch_strike_02_05"}.
- STYLES (v7.1): "style": "badguys" | "night" | "storybook" | "realistic" (soft filmic, no ink lines) | "anime" (2-tone cel) | "lowpoly" (flat) | "noir" (B/W, widescreen).
- EFFECTS: {"do":"fx","type":"explosion","at":[4,0.4],"t":2} types: explosion (also throws physics props away and shakes the camera), muzzle (gun flash), smoke, dust. Use "on":"<id>" instead of "at" to place it on a person/prop. Same thing as a top-level "fx":[{"type":"explosion","t":2,"at":[4,0.4]}].
- HOLDING THINGS (v4): a prop can ride an actor's bone. {"who":"case","do":"attach","to":"chidi","bone":"rhand","anchor":"top","off":[0.04,0,0]} then later {"who":"case","do":"detach","at":[x,z]}. bone: rhand lhand head neck pelvis spine2. anchor: "top" (hangs from the hand, e.g. a briefcase), "center" (a phone in the palm), "bottom". "off" is metres in the person's own frame (x sideways, y up, z forward). The prop keeps standing upright and turns with the person; use "mode":"bone" + "rot":[x,y,z] to copy the hand's full rotation. Have the hand reach it first, then attach.
- REACH TARGETS (v4): a target can be a point on a body or prop, not just an id: {"target":{"bone":"pelvis","off":[-0.2,0,0.08]}} (pocket), {"target":{"bone":"head","off":[-0.12,0,0.06]}} (ear), {"target":{"id":"car","wheel":"l"}} (left hand on the steering wheel, "r" for the right; follows the moving car). Phone from pocket: reach r hand to the pelvis, attach the phone to rhand, reach r hand to the head, then say. Same targets work for "look".
- VEHICLES (v4): "glb":"proc-car" is a real-looking sedan with see-through glass, interior, seats, steering wheel, lights and wheels that spin as it drives ("color" sets the paint, front = +z, driver on its left). {"who":"car","do":"travel","to":[x,z],"speed":6} drives it (it turns to face the way it goes). {"who":"chidi","do":"seat","car":"car","seat":"driver"} (driver | passenger | rear_left | rear_right; "dur" seconds) walks him into the seat and he then rides with the car, hands on the wheel: {"do":"reach","hand":"l","target":{"id":"car","wheel":"l"}} and the same with "r". The door opens by itself before he gets in and shuts after him, with sounds ("door":false to skip, e.g. when he is already seated at the start of a scene; "sound":false to mute). Manual: {"who":"car","do":"door","door":"driver","open":true,"t":1}. {"who":"chidi","do":"unseat","to":[x,z]} gets him out. To park beside a car facing -90, walk him to the driver door, which is 2.5 units to the side of the seat. "glb":"proc-briefcase" is a leather briefcase for attach.
- REAL CAR (v4.1): "glb":"ferrari-458" is a real PBR car with a full interior, see-through glass and wheels that spin ("color" repaints it). Two seats (driver, passenger), no opening doors. Use it exactly like proc-car. proc-car has four doors that swing open; ferrari-458 looks more real.
- CARRYING (v4.1): a briefcase attached to a hand with anchor "top" (the default) is carried properly: that arm hangs beside the hip and sways a little with walking speed while the other arm swings normally. {"carry":false} turns this off. A prop can also ride another PROP: {"who":"case","do":"attach","to":"car","off":[-0.42,0.59,-0.2]} puts the briefcase on the passenger seat (off in metres in the car's frame) and it travels with the car.
- TOON STYLE (v4.2): film-level or per-scene "style":"badguys" turns on the animated-feature render: cel shading, ink outlines, cast shadows, warm key + cool rim light, filmic grade, vignette, film grain. Presets: "badguys" (punchy), "night" (neon heist), "storybook" (soft). Tweak with an object: {"preset":"badguys","outline":{"actors":3,"props":2},"widescreen":2.39,"grade":{"saturation":1.4,"vignette":0.5,"grain":0.04}}. It combines with the sky presets in "look" (e.g. "look":{"sky":"night"} + "style":"badguys"; with a sky the sky keeps its lights). It applies to preview, screenshots and MP4 export, for people and every prop.
- MORE ASSETS (v4.2): drivable cars with SPINNING WHEELS "kv-police|taxi|ambulance|firetruck|van|suv|suv-luxury|sedan|sedan-sports|hatchback-sports|race|race-future|delivery|delivery-flat|garbage-truck|truck|truck-flat|tractor-police" (front = +z; the wheels roll when you use travel; no seats). City: "cc-building-a..n" and "cc-building-skyscraper-a..e" (use gscale 5-7), "cr-*" roads, crossings, bridge pieces, street lights, barriers and cones ("cr-road-bridge", "cr-light-curved"...), "ci-*" industrial buildings, "qs-*" Quaternius street props (traffic lights, signs, street pieces). Search the catalog list for the exact names.
- CHASE CAMERA (v4): {"who":"camera","do":"follow","target":"car","t":0,"dur":4,"off":[0,3.5,-11],"lookoff":[0,1.4,2]} follows a car or person (offsets in the target's own frame, z = the way it faces; "rel":false = world axes). List it AFTER the target's travel/walk. Use several follow commands in a row for different angles.
- BODY ENGINE (automatic): legs are kept straight and feet planted on the floor (two-bone leg IK, pelvis height adjusted) so walks no longer show bent knees or sinking feet. "legs":0..1 on a cast member sets how strongly (default 0.9; 0 = raw animation).
- QUALITY (render level, top level or per scene): "quality":"draft"|"standard"|"cinema". standard (default) = real sun shadows. cinema = shadows + filmic tone mapping + 2x supersampling + motion blur (4 sub-frames) + film grain + soft glow at export; use it for the FINAL render only (exports take about 3x longer). "motionBlur":0..1 sets blur on any level; look:{"grain":0.03,"glow":0.1} override.
- POSES: {"who":"x","do":"pose","pose":"hands_up","t":2,"dur":0.5}; {"do":"pose","pose":null} returns to normal. Poses: hands_up, surrender, aim, guard, hands_hips, arms_crossed, cower, crouch, bow, lie (falls flat on the back), stand_tall, drive. They are layered on top of whatever clip plays (use with an idle clip), arms/spine/knees solved by IK.
- MANNEQUIN: "mannequin":true (or a colour like "#9aa3b0") on a cast member makes a neutral clay dummy without face texture, hair or clothes: blocking, stunt dummies, faceless crowds. All clips, poses, carry and cars work on it.
- CARRY / HOLD WITH CROUCH (v6; the v4 attach/detach above also exists, attach = prop rides a bone, pickup/carry = person bends, lifts and holds it with both hands): {"who":"tunde","do":"pickup","prop":"box","hand":"both","style":"chest"} crouches, reaches, lifts it and holds it while walking. Or "carry" (attach now, no crouch). hand: "r" | "l" | "both". style: chest | low (two hands) | side (bag hanging from one hand) | up | shoulder. Optional "off":[right,up,forward] metres, "rot":[0,yaw,roll], "blend":0.4. {"do":"put_down","prop":"box","put":[x,z,(y)]} sets it down (put y for a table top); "drop" does the same. {"do":"give","to":"baba","prop":"bag"} hands it to another person. Carried props are never solid. Do not give a carried prop "phys".
- OTHER CARS (v6 commands enter_car/drive/exit_car; they work on any car prop that is NOT proc-car/ferrari-458/kv-*: for those use the v4 commands seat/unseat/door/travel above): place a car prop (realistic ones "sedan-car", "pickup-truck" have see-through windows so the driver shows; the toy "kn-car-*" ones are opaque and big, use "gscale":0.8). {"who":"tunde","do":"enter_car","car":"taxi","seat":"driver"} walks to the door, opens it (sound + a door panel swings out), sits, closes it, hands go to the wheel and the engine starts. seat: driver | front | rear-left | rear-right. {"who":"taxi","do":"drive","path":[[0,6],[3,14]],"speed":7} drives a smooth curve with start/stop easing, the wheels spin and steer and engine sound plays; list drive BEFORE exit_car. {"who":"tunde","do":"exit_car","to":[14,18]} opens the door, steps out and walks away. The car must be stationary while people get in or out. Door colour is picked from the car paint; override with "doorColor":"#c33" on the car.
- IMPACTS: dynamic physics props that hit the ground or each other now make a thud and a dust puff automatically.
- Export in ToonStudio: Export > Video (MP4) renders every frame offline with sound (exact timing, upload-ready); WebM and PNG still exist.

My story: `;
}

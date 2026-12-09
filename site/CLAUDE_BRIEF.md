You are writing a REALISTIC scene for ToonStudio (3D, realistic people with motion-capture animation and voices).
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
  Shortcuts: wave laugh bigLaugh cheer clap shrug think nod shakeHead lookAround yawn cough scratchHead stretch dance danceCool danceSilly textPhone drink knock photo present invite angry nervous wait sitIdle crouch
  Moods (face expression): happy sad angry surprised worried smug
  Kokoro voiceName values: af_heart af_bella af_nicole af_sky (US women), am_adam am_michael am_fenrir am_puck (US men), bf_emma bf_isabella (UK women), bm_george bm_daniel bm_fable (UK men)
  Browser voices use "voiceName" = the exact name of a voice installed on the viewer's device (leave empty for the default).
  Camera: {"who":"camera","do":"cut"|"move"|"shake","pos":[x,y,z],"look":[x,y,z],"fov":35,"dur":1}
  Sound: {"do":"sound","t":2,"id":"coin","vol":0.8}  or in the "audio" list (add "loop":true for music)

PEOPLE (use as "avatar")
  business_female_01 - Black woman, short hair, black trouser suit and lilac blouse
  business_male_01 - White man, brown hair, black suit, red tie
  business_male_03 - White man, short hair, dark suit, green tie
  chef_female_01 - Woman chef in white jacket, apron and cap
  construction_male_03 - Black man in blue coverall, hard hat and tool belt
  female_adult_01 - White woman, blonde ponytail, pink blouse, jeans
  female_adult_09 - White woman, brown hair, brown cardigan, black trousers
  female_adult_11 - White woman, long brown hair, brown dress and boots
  female_adult_15 - White woman, long auburn hair, navy blouse, black skirt, boots
  female_party_02 - Mixed-heritage woman, curly hair, patterned top, black mini skirt, sandals
  male_adult_01 - White man, striped polo shirt, khaki shorts
  male_adult_04 - Black man, afro hair, black jacket, dark trousers
  male_adult_06 - White man, red henley shirt, dark jeans
  male_adult_12 - Black man, denim jacket over white tee, jeans
  male_adult_18 - Black man, grey hoodie, black trousers
  male_child_02 - Black boy, orange number-38 t-shirt, shorts
  medical_female_01 - Woman nurse in light scrubs
  medical_male_01 - White man, doctor in white coat
  pilot_female_02 - Black woman in white-shirt officer uniform with cap
  police_male_01 - Man in blue police uniform and cap
  business_female_02 - White woman, short blonde bob, dark red blazer over grey top, black trousers
  business_male_05 - Brown-skinned man, short hair, black suit, purple shirt and tie
  delivery_male_01 - White man, black beanie, beard, red plaid shirt, jeans
  female_adult_05 - White woman, dark bob, pink blazer, jeans
  female_adult_06 - Woman in white headscarf and long olive dress
  female_adult_10 - Woman fully covered in black abaya (face visible only slightly)
  female_adult_12 - Woman, short dark hair, black zip hoodie, jeans
  female_adult_14 - Woman, brown bob, beige wrap cardigan, jeans
  female_child_01 - White girl, blonde hair, magenta t-shirt, jeans
  female_child_02 - Girl in maroon headscarf and green dress
  female_party_01 - White woman, blonde curls, grey tank top, denim shorts
  gardener_male_01 - White man, dark work jacket, gloves, trousers
  male_adult_05 - Older white man, grey beard, tan vest over green sweater
  male_adult_09 - White man, short hair, black t-shirt, jeans
  male_adult_14 - Balding white man, grey shirt, khaki trousers, belt
  male_adult_17 - Brown-skinned man, black cap, blue-and-white hoodie, jeans
  male_adult_19 - Arab-style outfit: red-and-white keffiyeh headdress, white thobe
  male_adult_21 - Arab-style outfit: white thobe and ghutra
  male_child_01 - White boy, short hair, blue sweater with print, jeans
  medical_female_02 - Woman doctor, white coat, stethoscope, light blue shirt
  police_female_01 - Police tactical gear: black helmet, balaclava and vest marked POLICE (face hidden)
  security_male_01 - Older man, grey hair, grey uniform shirt, black tie, peaked cap
  sports_female_02 - Woman, short dark hair, grey tank top, black trousers
  wood_male_01 - Tanned man, cap, light-blue denim shirt, jeans
  sports_male_03 - Mixed-heritage man, curly hair, black-and-white striped football kit

MOTION CLIPS (for "play" or "clip")
  cell_phone_listen_01 cell_phone_talk_01 cell_phone_textmessage cheer_01 cheer_02 cheer_03 cheer_04 cheer_05 claphands_01 claphands_02 crouch_gestic crouch_idle crouch_in crouch_out dancing_aggressive dancing_cool dancing_neutral dancing_silly documents_check documents_idle documents_in documents_note documents_out documents_take drink_drinking drink_idle drunk_gestic_01 drunk_gestic_02 gestic_laugh_extreme gestic_laugh_loud gestic_laugh_low gestic_listen_accept_01 gestic_listen_accept_02 gestic_listen_accept_03 gestic_listen_angry_01 gestic_listen_deny_01 gestic_listen_deny_02 gestic_listen_deny_03 gestic_listen_excited_01 gestic_listen_left_01 gestic_listen_nervous_01 gestic_listen_neutral_01 gestic_listen_neutral_02 gestic_listen_relaxed_01 gestic_listen_right_01 gestic_listen_sad_01 gestic_presentation_left_01 gestic_presentation_right_01 gestic_shrug_01 gestic_shrug_02 gestic_talk_cool gestic_talk_excited_01 gestic_talk_left_01 gestic_talk_nervous_01 gestic_talk_neutral_01 gestic_talk_neutral_02 gestic_talk_neutral_03 gestic_talk_relaxed_01 gestic_talk_relaxed_02 gestic_talk_right_01 gestic_talk_sad_01 gestic_thoughtful_01 headphones_idle hold_bag_idle idle_angry_01 idle_angry_02 idle_breathe_01 idle_breathe_02 idle_breathe_03 idle_cough_01 idle_cough_02 idle_drunk_01 idle_dust_01 idle_look_around_01 idle_look_around_02 idle_nervous_01 idle_nervous_02 idle_neutral_01 idle_neutral_02 idle_neutral_03 idle_neutral_04 idle_neutral_05 idle_neutral_06 idle_roll_head_01 idle_scratch_head_01 idle_scratch_head_02 idle_shake_arms_01 idle_shake_leg_01 idle_stretch_arms_01 idle_touch_face_01 idle_touch_hair_01 idle_waiting_01 idle_waiting_02 idle_yawn_01 invite_sit knock_door listen_door moderate_01 moderate_02 newspaper_arm_idle run_fast_01 run_fast_02 run_funny_02 run_injured run_neutral run_neutral_01 run_neutral_02 run_slow_01 run_slow_02 run_start run_stop run_to_walk sit_chair_breathe_01 sit_chair_gestic_shrug_01 sit_chair_gestic_shrug_02 sit_chair_gestic_thoughtful sit_chair_idle_cough sit_chair_idle_look_around sit_chair_idle_nervous_01 sit_chair_idle_neutral_01 sit_chair_idle_neutral_02 sit_chair_idle_relaxed_01 sit_chair_idle_scratch_head sit_chair_idle_touch_hair sit_chair_idle_waiting_01 sit_chair_idle_yawn sit_table_breathe_01 sit_table_gestic_shrug_01 sit_table_gestic_thoughtful sit_table_idle_look_around sit_table_idle_nervous_01 sit_table_idle_neutral_01 sit_table_idle_neutral_02 sit_table_idle_relaxed_01 sit_table_idle_waiting_01 sit_table_idle_yawn take_picture trolley_idle try_door_inwards try_door_outwards umbrella_idle_01 walk_bruised walk_cool_01 walk_cool_02 walk_drunk walk_fast_01 walk_fast_02 walk_funny_01 walk_funny_02 walk_neutral walk_neutral_01 walk_neutral_02 walk_neutral_03 walk_slow_01 walk_slow_02 walk_start walk_stop walk_stroll_01 walk_stroll_02 walk_to_run wave_01 wave_02 work_mid work_table
  (idle_*, gestic_talk_* are loops; wave, gestic_shrug, cheer... are short gestures. Sit clips only look right if the actor is in front of a chair-height prop.)

WARDROBE (optional on any cast member whose person supports it; makes Nigerian / elder / any look)
  "skin": deep | dark | brown | light-brown | tan | olive | light | pale
  "hair": black | dark-brown | brown | auburn | blonde | ginger | grey | silver | white   (changes hair, beard and headscarf colour)
  "outfit": fabric for the TOP, "lower": fabric for trousers/skirt. Fabrics: ankara-blue ankara-red ankara-green ankara-orange ankara-purple ankara-teal kente-gold kente-royal adire-indigo adire-green asooke-wine asooke-blue asooke-gold lace-white white black cream navy red green yellow brown grey sky pink
  "elder": true  (grey hair and beard unless "hair" is set; also give them walk_slow_01 / walk_injured, and the cane accessory)
  "acc": list of accessories: gele, fila, agbada, sleeves-wide, cane, beads, glasses, bowtie, cap. Give a fabric with a colon, e.g. "gele:ankara-red", "fila:asooke-wine", "agbada:asooke-blue", "agbada:kente-gold".
  Example: {"id":"baba","avatar":"male_adult_05","at":[0,1],"face":0,"skin":"dark","elder":true,"outfit":"white","acc":["agbada:asooke-blue","fila:asooke-wine","cane"]}
  Example: {"id":"mama","avatar":"female_adult_14","at":[2,1],"skin":"brown","outfit":"ankara-red","lower":"adire-indigo","acc":["gele:ankara-orange","beads"]}
  Honest limits: the faces and bodies are the kit's people with re-painted skin/hair/clothes; gele, fila, agbada are simple 3D shapes on the skeleton (not cloth simulation), so very wide arm motions can poke through the robe.

KIT PROPS. "style":"realistic" props are real-world metre scale and match the people (use "gscale" 1, or 0.8-1.5 to resize). "style":"stylized" (Kenney, low-poly) props need "gscale" 3-5 for buildings. Prop ids: armchair* bed-double* blue-bucket* bookshelf* bungalow-zinc* city-building-garage city-building-small-a city-building-small-b city-building-small-c city-building-small-d city-grass-trees-tall city-grass-trees city-grass city-pavement-fountain city-pavement city-road-corner city-road-intersection city-road-split city-road-straight-lightposts city-road-straight coffee-table* compound-wall-4m* concrete-bench* cooking-pot-stove* danfo-bus* dining-chair* dining-table* dirt-patch-10m* door-frame* floor-lamp* floor-tile-4x4* fridge* gas-cooker* generator-small* grass-patch-10m* keke-tricycle* kiosk-shop* kitchen-counter* laptop-open* mango-tree* market-stall-umbrella* metal-gate* office-chair* office-desk* okada-motorbike* palm-tree* plastic-chair* play-block-coin play-brick play-cloud play-coin play-flag play-grass-small play-grass play-platform-falling play-platform-grass-large-round play-platform-large play-platform-medium play-platform race-decoration-forest race-decoration-tents race-track-bump race-track-corner race-track-finish race-track-straight race-vehicle-motorcycle race-vehicle-truck-green race-vehicle-truck-purple race-vehicle-truck-red race-vehicle-truck-yellow road-asphalt-10m* room-shell-4x5* rug* sedan-car* sofa-3seat* standing-fan* stool* street-lamp* table-lamp-desk* tv-stand-tv* wall-plain-4m* wall-window-4m* wardrobe* water-tank-stand* window-frame*   (* = realistic style)
SOUND EFFECTS (use as "id"): alarm-beep applause birds-loop camera-shutter car-horn-double car-horn cash-register church-bell city-ambience city-placement-a city-placement-b city-placement-c city-placement-d city-removal-a city-removal-b city-removal-c city-removal-d city-rotate city-toggle crickets-night-loop crowd-murmur-loop door-close door-open-creak doorbell engine-idle-loop fire-crackle-loop footsteps-concrete footsteps-gravel footsteps-run footsteps-wood fps-blaster fps-blaster_repeater fps-enemy_attack fps-enemy_destroy fps-enemy_hurt fps-weapon_change generator-hum-loop glass-clink keyboard-typing keys-jingle knock-door knock-fast notification phone-ring play-break play-coin play-fall play-jump play-land play-walking pour-water race-engine-motorcycle race-engine race-impact race-skid rain-loop siren thud thunder whoosh wind-loop
MUSIC (use as "id"): a-memory-away (sentimental (guess from title - preview it)), clowns (playful (guess from title - preview it)), crossroads (tense, dramatic (guess from title - preview it)), dark-knight (dark, heroic (guess from title - preview it)), daybreak (gentle, hopeful (guess from title - preview it)), deeper (dark, atmospheric (guess from title - preview it)), deserve-to-be-loved (tender, romantic (guess from title - preview it)), destiny (heroic, building (guess from title - preview it)), faith (emotional, hopeful (guess from title - preview it)), familiar-roads (nostalgic, warm (guess from title - preview it)), find-you (soft, emotional (guess from title - preview it)), from-here (reflective (guess from title - preview it)), honky-tonk-villain (comic western (guess from title - preview it)), king-of-the-desert (epic, adventurous (guess from title - preview it)), retribution (intense, action (guess from title - preview it)), syntheticity (electronic (guess from title - preview it)), the-forest-awakes (calm, nature (guess from title - preview it)), thugs (tense (guess from title - preview it))
Cartoon characters (preset/species/design) from the cartoon mode can be mixed into the same cast.

FILM, EFFECTS AND DIRECTING TOOLS (all optional; use them to make scenes feel directed)
- MULTIPLE SCENES: instead of one scene, send {"fps":24,"width":1280,"height":720,"scenes":[ {scene}, {scene} ]}. Each scene has its own set, cast, timeline, camera. Top-level fps/width/height are shared. Export joins them into ONE video. Per scene: "fade":[0.4,0.4] = fade in / out of black seconds (shows in exports).
- CAPTIONS: "captions":[{"t":1,"dur":2.5,"text":"Tunde! You are back.","pos":"bottom"}]  (pos: bottom | top). Burned into exports.
- FOOTSTEPS: "footsteps":true (or "wood" | "gravel" | "concrete") adds automatic footstep sounds under every walk/run.
- LOOK AT: {"who":"baba","do":"look","target":"tunde","t":1,"dur":0.4} head turns to a person/prop id or a point [x,y,z]; {"do":"look","target":null,"t":4} ends it.
- REACH / POINT: {"who":"tunde","do":"reach","hand":"r","target":"baba","t":2,"dur":0.5} arm reaches that person/prop or point [x,y,z] (hand "r" | "l"); target:null lowers it. Good for handshakes, pointing, grabbing.
- PHYSICS PROPS: add "phys":{"mode":"dynamic","mass":8} to a prop (crate, barrel, ball, kit props) and it falls, stacks and tumbles for real. "mode":"static" makes it a solid obstacle. Optional: "release":2 (seconds it floats before dropping), "velocity":[x,y,z] (throw it), "restitution" (bounce 0-1), "shape":"box|ball|cylinder". Stack by giving a bigger "y" (height in metres, e.g. 1.2).
- EFFECTS: {"do":"fx","type":"explosion","at":[4,0.4],"t":2} types: explosion (also throws physics props away and shakes the camera), muzzle (gun flash), smoke, dust. Use "on":"<id>" instead of "at" to place it on a person/prop. Same thing as a top-level "fx":[{"type":"explosion","t":2,"at":[4,0.4]}].
- Export in ToonStudio: Export > Video (MP4) renders every frame offline with sound (exact timing, upload-ready); WebM and PNG still exist.

My story: 
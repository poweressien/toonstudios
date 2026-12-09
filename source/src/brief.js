// Instructions that teach any Claude chat how to design characters for ToonStudio.
// Shown in the "Copy instructions for Claude" button and in the README.

export const EXAMPLES = {
  penguin: {
    label: 'Example: Penguin (from scratch)',
    design: {
      name: 'Penguin', scale: 0.9,
      rig: { hipY: 0.55, legX: 0.22, shoulder: [0.64, 0.95], neck: [0, 1.15, 0], armLen: 0.6, dizzyY: 1.8 },
      face: { eyes: { x: 0.22, y: 0.55, z: 0.5, rx: 0.13, ry: 0.17, rz: 0.1 }, mouth: null },
      parts: [
        { id: 'body', bone: 'torso', shape: 'ellipsoid', size: [0.7, 0.85, 0.6], pos: [0, 0.6, 0], color: '#22252e' },
        { id: 'belly', bone: 'torso', shape: 'ellipsoid', size: [0.5, 0.65, 0.3], pos: [0, 0.5, 0.38], color: '#ffffff' },
        { id: 'head', bone: 'head', shape: 'ellipsoid', size: [0.6, 0.55, 0.55], pos: [0, 0.5, 0], color: '#22252e' },
        { id: 'face', bone: 'head', shape: 'ellipsoid', size: [0.42, 0.36, 0.2], pos: [0, 0.42, 0.38], color: '#ffffff' },
        { id: 'beak', bone: 'head', shape: 'cone', size: [0.14, 0.3], pos: [0, 0.36, 0.66], rot: [90, 0, 0], color: '#ffb42e' },
        { id: 'flipper', bone: 'arm', shape: 'ellipsoid', size: [0.1, 0.4, 0.25], pos: [0.05, -0.3, 0], color: '#22252e' },
        { id: 'leg', bone: 'leg', shape: 'cylinder', size: [0.05, 0.05, 0.5], pos: [0, -0.28, 0], color: '#ffb42e' },
        { id: 'foot', bone: 'leg', shape: 'ellipsoid', size: [0.2, 0.07, 0.3], pos: [0, -0.52, 0.1], color: '#ffb42e' },
      ],
    },
  },
  wizard: {
    label: 'Example: Wizard (template + custom parts)',
    design: {
      name: 'Wizard', scale: 1.05, template: 'human',
      params: { skin: '#9a6a45', hair: '#e8e8e8', hairStyle: 'long', topStyle: 'dress', top: '#5b3aa6', beard: '#e8e8e8', glasses: '#c9a227', shoes: '#3a2a1a' },
      parts: [
        { id: 'hat', bone: 'head', shape: 'cone', size: [0.62, 1.1], pos: [0, 1.55, -0.02], rot: [-8, 0, 0], color: '#5b3aa6' },
        { id: 'brim', bone: 'head', shape: 'disc', size: [0.88, 0.06], pos: [0, 1.0, 0], color: '#5b3aa6' },
        { id: 'staff', bone: 'handR', shape: 'cylinder', size: [0.05, 0.05, 2.6], pos: [0, 0.9, 0.1], color: '#6b4a2b' },
        { id: 'orb', bone: 'handR', shape: 'sphere', size: 0.18, pos: [0, 2.3, 0.1], color: '#4fe3ff', unlit: true },
      ],
    },
  },
};

export const BRIEF = `You are designing a cartoon CHARACTER (or prop) for ToonStudio, a 3D toon-style animation tool.
Reply with ONE JSON object only (no commentary, no markdown fences). I will paste it into the tool.

HOW IT WORKS
A character = a standard skeleton + shape "parts" attached to bones. Every character automatically works with every
animation (walk, run, jump, slip, bonk, laugh...). Units: a full character is about 3 units tall. Origin is at the feet.
+x = character's left, +y = up, +z = front (the way it faces). Positions are relative to the bone pivot a part is on.

TWO WAYS TO DESIGN
1) TEMPLATE (fast):  {"template":"human"|"animal"|"robot"|"creature", "params":{...}, "parts":[...extra parts...]}
   human:    skin, hair, hairStyle(short|afro|long|ponytail|buns|braids|bald), top, bottom, shoes,
             topStyle(tshirt|longsleeve|jacket|dress), bottomStyle(pants|shorts|skirt), build(slim|average|stocky|big),
             eyes, glasses("#color"), hat("#color"), beard("#color"|true), gloves("#color")
   animal:   fur, belly, accent, nose, ears(pointy|round|long|floppy|none), snout(short|long|none),
             tail(long|fluffy|short|none), whiskers(true)
   robot:    color, accent, eyes, dark
   creature: body, belly, accent, horns(true/false), teeth(true/false), tail(true/false)
   Remove a template part by id: "remove":["hair"]. Add anything with "parts" (hats, scarves, wings, horns, props in hands).
2) FROM SCRATCH: write "rig", "face" and "parts" yourself (any creature, object, mascot, alien...).

FORMAT
{ "name":"Ada", "scale":1,
  "rig":{ "hipY":1.0,                 // hip height = leg length; feet are at y = -hipY from the hips
          "legX":0.25,                // leg offset from center
          "shoulder":[0.55,0.9],      // arm pivot [x,y] relative to torso pivot
          "neck":[0,1.15,0],          // head pivot relative to torso pivot
          "armLen":0.8,               // distance from shoulder to hand pivot
          "ear":{"pos":[0.5,1,0],"base":20},   // ear pivot relative to head pivot (mirrored), outward tilt in degrees
          "jaw":[0,0.2,0.3],          // optional jaw pivot (bone "jaw" opens when the character talks)
          "tail":{"n":4,"len":0.4,"r":0.12,"color":"#e8873a","tip":"#fff","pos":[0,0.2,-0.4],"base":40} },
  "face":{ "eyes":{"x":0.25,"y":0.6,"z":0.5,"rx":0.15,"ry":0.2,"rz":0.1,"color":"#ffffff","pupil":"#222","pupil_size":0.5,
                   "white":true,"unlit":false},
           "mouth":{"pos":[0,0.25,0.5],"w":0.17,"color":"#5a1d1d"},    // set "mouth":null or "eyes":null to omit
           "dizzyY":1.7 },
  "parts":[ {"id":"head","bone":"head","shape":"ellipsoid","size":[0.6,0.6,0.55],"pos":[0,0.58,0],"rot":[0,0,0],"color":"#c68642"} ],
  "extraBones":[ {"id":"wingL","parent":"torso","pos":[0.4,0.9,-0.3],"rot":[0,0,0],
                  "drive":{"ch":"armLz","axis":"z","mul":-1}} ] }
Face coordinates (eyes, mouth) are relative to the HEAD pivot (the neck), same as parts on the head bone.

BONES a part can attach to: root, hips, torso, head, jaw, arm (both arms, auto-mirrored), armL, armR, hand (both),
handL, handR, leg (both), legL, legR, ear (both), earL, earR, tail1..tailN, plus any extraBones id.
Mirrored bones (arm, hand, leg, ear) are created on both sides: x is flipped and y/z rotations are mirrored.
Pivots: legs hang from the hips pivot (parts at negative y). Torso parts sit above the hips pivot (positive y).
Arms hang down from the shoulder pivot (negative y). Hand pivot is at the end of the arm (use it for held items).
SHAPES (size):  sphere [r] | ellipsoid [rx,ry,rz] radii | box [w,h,d] | cylinder [rTop,rBottom,height] |
  cone [r,height] tip up | capsule [r,length] | torus [R,r] ring faces +z | dome [rx,ry,rz] top half of an ellipsoid | disc [r,height]
PART OPTIONS: id, bone, shape, size, pos [x,y,z], rot [degrees x,y,z], scale [x,y,z], color "#rrggbb",
  outline:false (no black outline), unlit:true (flat bright color for screens/lights/glow), opacity 0-1.
EXTRA BONES can be driven by any animation channel (e.g. armLz, armRz, headRx, tailUp, mouth, stretch): axis x|y|z,
  mul = degrees per channel unit, base = offset degrees. Use them for wings, trunks, antennae, floppy hats.
CUSTOM PROP: {"prop":true,"name":"Lamp","parts":[...]} (no bones; origin on the floor, +y up; use it for any object).

DESIGN TIPS
- Cartoon proportions: big head, simple chunky shapes, bold saturated colors, a clear silhouette, contrasting outfit colors.
- Layer overlapping shapes for clothes (a slightly larger cylinder over a limb = sleeve or trouser leg).
- Give every distinctive feature its own part: hat, scarf, glasses, horns, wings, spikes, buttons, belt.
- Give parts "id"s so you can be asked to change them later. Keep the whole character about 3 units tall.

EXAMPLE (template + custom parts):
${JSON.stringify(EXAMPLES.wizard.design)}

My character request: `;

export const SCENE_BRIEF = `You are writing a scene for ToonStudio. Reply with ONE JSON object only (no commentary).
{ "name":"Chase", "set":"backyard"|"kitchen"|"street"|"living"|"stage", "fps":24,
  "cast":[ {"id":"ada","preset":"woman","at":[-6,1.5],"face":90},                       // presets: man woman boy girl elder robot monster rabbit bear cat mouse dog bird
           {"id":"gus","design":{...full character design...},"at":[2,1.5],"face":-90},
           {"id":"bob","template":"human","params":{"skin":"#8d5a36","top":"#ffcc00"},"at":[0,1.5]} ],
  "props":[ {"id":"crate","type":"crate","at":[4,1.5]},                                  // crate ball peel pan table tree hole anvil puff text burst
            {"id":"lamp","design":{"parts":[...]},"at":[-3,1]} ],                        // custom prop
  "timeline":[ {"who":"ada","do":"run","to":[3,1.5],"t":1},  {"who":"gus","do":"take","after":"ada"} ],
  "camera":[ {"t":0,"pos":[0,5,17],"look":[0,2,0],"fov":40} ] }
Positions are [x,z] on the floor (x left/right, z toward the camera). Facing: 90 right, -90 left, 0 toward the camera.
Character motions: idle walk sneak run jump jumpTo slip bonk take wave laugh spin face. (walk/sneak/run/jumpTo/face take "to":[x,z]; run accepts "noStop":true)
Prop motions: move drop bounce spin shake pop. Raw control: {"who":"ada","do":"set","ch":{"mouth":1,"bulge":1},"dur":0.3}.
Camera commands: {"who":"camera","do":"cut"|"move"|"shake","pos":[x,y,z],"look":[x,y,z],"fov":40,"dur":1}.
Timing: a command starts at "t", or "after":"<id>" (+ "gap" seconds), or right after that object's previous motion ends. Listed order matters.
Use text props ("type":"text","text":"BONK!") and "burst" props with "pop" for comic impact moments.

My story: `;

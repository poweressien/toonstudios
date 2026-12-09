// Character templates: quick, customizable starting points. Claude can also skip templates entirely
// and design from scratch with raw "parts" (see brief.js). A design can mix both:
//   { "template":"human", "params":{...}, "parts":[ ...extra parts... ], "remove":["hair"] }
import * as THREE from 'three';

const shade = (hex, amt) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, amt); return '#' + c.getHexString(); };
const both = (f) => [-1, 1].map(f);

// ------------------------------------------------------------------ HUMAN
function human(p) {
  const P = {
    skin: '#c68642', hair: '#1a1a1a', hairStyle: 'short', top: '#e94b4b', bottom: '#2b4c7e', shoes: '#f4f4f4',
    topStyle: 'tshirt', bottomStyle: 'pants', build: 'average', eyes: '#2a1b12',
    glasses: '', hat: '', beard: false, gloves: '', ...p,
  };
  const bw = { slim: 0.86, average: 1, stocky: 1.15, big: 1.35 }[P.build] ?? 1;
  const belly = P.build === 'big' ? 1.12 : 1;
  const skinD = shade(P.skin, -0.08);
  const parts = [];
  const add = (o) => parts.push(o);

  // legs
  add({ id: 'legSkin', bone: 'leg', shape: 'cylinder', size: [0.11, 0.1, 0.82], pos: [0, -0.45, 0], color: P.skin });
  if (P.bottomStyle === 'pants') add({ id: 'pants', bone: 'leg', shape: 'cylinder', size: [0.16 * Math.sqrt(bw), 0.15, 0.82], pos: [0, -0.42, 0], color: P.bottom });
  else if (P.bottomStyle === 'shorts') add({ id: 'pants', bone: 'leg', shape: 'cylinder', size: [0.17, 0.17, 0.4], pos: [0, -0.22, 0], color: P.bottom });
  add({ id: 'shoe', bone: 'leg', shape: 'ellipsoid', size: [0.17, 0.1, 0.29], pos: [0, -0.9, 0.08], color: P.shoes });
  // hips / skirt
  if (P.bottomStyle === 'skirt' || P.topStyle === 'dress') {
    const c = P.topStyle === 'dress' ? P.top : P.bottom;
    add({ id: 'skirt', bone: 'hips', shape: 'cylinder', size: [0.4 * bw, 0.72 * bw, 0.62], pos: [0, -0.28, 0], color: c });
  } else add({ id: 'hips', bone: 'hips', shape: 'ellipsoid', size: [0.42 * bw, 0.3, 0.34 * bw], pos: [0, -0.02, 0], color: P.bottom });
  // torso
  add({ id: 'torso', bone: 'torso', shape: 'ellipsoid', size: [0.5 * bw, 0.6, 0.38 * bw * belly], pos: [0, 0.55, 0], color: P.top });
  add({ id: 'neck', bone: 'torso', shape: 'cylinder', size: [0.1, 0.11, 0.22], pos: [0, 1.12, 0], color: P.skin });
  if (P.topStyle === 'jacket') add({ id: 'zip', bone: 'torso', shape: 'box', size: [0.05, 1.0, 0.04], pos: [0, 0.55, 0.37 * bw * belly], color: shade(P.top, -0.15) });
  // arms
  const longSleeve = P.topStyle === 'longsleeve' || P.topStyle === 'jacket';
  if (longSleeve) add({ id: 'sleeve', bone: 'arm', shape: 'cylinder', size: [0.14, 0.13, 0.8], pos: [0, -0.4, 0], color: P.top });
  else {
    add({ id: 'sleeve', bone: 'arm', shape: 'cylinder', size: [0.15, 0.15, 0.36], pos: [0, -0.2, 0], color: P.top });
    add({ id: 'forearm', bone: 'arm', shape: 'cylinder', size: [0.105, 0.1, 0.48], pos: [0, -0.54, 0], color: P.skin });
  }
  add({ id: 'hand', bone: 'hand', shape: 'ellipsoid', size: [0.14, 0.14, 0.14], pos: [0, -0.06, 0], color: P.gloves || P.skin });
  // head
  add({ id: 'head', bone: 'head', shape: 'ellipsoid', size: [0.62, 0.6, 0.58], pos: [0, 0.58, 0], color: P.skin });
  add({ id: 'ear', bone: 'ear', shape: 'ellipsoid', size: [0.09, 0.14, 0.07], pos: [0.6, 0, 0], color: P.skin });
  add({ id: 'nose', bone: 'head', shape: 'ellipsoid', size: [0.08, 0.07, 0.09], pos: [0, 0.42, 0.57], color: skinD });
  for (const s of both((x) => x)) add({ id: 'brow', bone: 'head', shape: 'box', size: [0.2, 0.045, 0.05], pos: [s * 0.24, 0.9, 0.5], rot: [0, 0, -s * 6], color: P.hair, outline: false });
  // hair
  const cap = () => add({ id: 'hair', bone: 'head', shape: 'dome', size: [0.67, 0.62, 0.65], pos: [0, 0.6, -0.05], rot: [-14, 0, 0], color: P.hair });
  switch (P.hairStyle) {
    case 'short': cap(); break;
    case 'afro': add({ id: 'hair', bone: 'head', shape: 'ellipsoid', size: [0.95, 0.88, 0.88], pos: [0, 0.92, -0.32], color: P.hair }); break;
    case 'long': cap(); add({ id: 'hair2', bone: 'head', shape: 'ellipsoid', size: [0.64, 0.98, 0.3], pos: [0, 0.2, -0.42], color: P.hair }); break;
    case 'ponytail': cap(); add({ id: 'hair2', bone: 'head', shape: 'ellipsoid', size: [0.17, 0.5, 0.17], pos: [0, 0.55, -0.74], rot: [-35, 0, 0], color: P.hair }); break;
    case 'buns': cap(); for (const s of both((x) => x)) add({ id: 'hair2', bone: 'head', shape: 'sphere', size: 0.24, pos: [s * 0.46, 1.12, -0.12], color: P.hair }); break;
    case 'braids': cap(); for (const x of [-0.36, -0.12, 0.12, 0.36]) add({ id: 'hair2', bone: 'head', shape: 'cylinder', size: [0.07, 0.05, 0.85], pos: [x, 0.1, -0.5], color: P.hair }); break;
    case 'bald': break;
    default: cap();
  }
  if (P.beard) add({ id: 'beard', bone: 'head', shape: 'ellipsoid', size: [0.4, 0.22, 0.27], pos: [0, 0.0, 0.3], color: P.beard === true ? P.hair : P.beard });
  if (P.glasses) {
    const gc = P.glasses === true ? '#222222' : P.glasses;
    for (const s of both((x) => x)) add({ id: 'glasses', bone: 'head', shape: 'torus', size: [0.17, 0.025], pos: [s * 0.24, 0.62, 0.58], color: gc, outline: false });
    add({ id: 'glasses', bone: 'head', shape: 'box', size: [0.1, 0.025, 0.025], pos: [0, 0.64, 0.6], color: gc, outline: false });
  }
  if (P.hat) {
    const hc = P.hat === true ? '#e94b4b' : P.hat;
    add({ id: 'hat', bone: 'head', shape: 'dome', size: [0.7, 0.5, 0.68], pos: [0, 0.88, -0.02], rot: [-8, 0, 0], color: hc });
    add({ id: 'hat', bone: 'head', shape: 'ellipsoid', size: [0.5, 0.05, 0.4], pos: [0, 0.9, 0.52], color: hc });
  }
  return {
    name: 'Person', scale: 1,
    rig: { hipY: 1.0, legX: 0.24 * bw, shoulder: [0.58 * bw + 0.02, 0.95], neck: [0, 1.15, 0], armLen: 0.8, ear: { pos: [0, 0.55, 0], base: 0 }, dizzyY: 1.75 },
    face: { eyes: { x: 0.24, y: 0.62, z: 0.5, rx: 0.15, ry: 0.19, rz: 0.1, pupil: P.eyes, pupil_size: 0.55 }, mouth: { pos: [0, 0.27, 0.51], w: 0.17, color: '#5a1d1d' } },
    parts, height: 3.3, radius: 0.8,
  };
}

// ------------------------------------------------------------------ ROBOT
function robot(p) {
  const P = { color: '#9aa7b8', accent: '#ff9f1c', eyes: '#35e0a1', dark: '#4a5568', ...p };
  const parts = [
    { id: 'torso', bone: 'torso', shape: 'box', size: [1.1, 1.2, 0.8], pos: [0, 0.55, 0], color: P.color },
    { id: 'panel', bone: 'torso', shape: 'box', size: [0.6, 0.4, 0.05], pos: [0, 0.7, 0.4], color: P.accent },
    { id: 'light', bone: 'torso', shape: 'sphere', size: 0.07, pos: [0.18, 0.7, 0.44], color: P.eyes, unlit: true, outline: false },
    { id: 'hips', bone: 'hips', shape: 'box', size: [0.8, 0.3, 0.6], pos: [0, 0, 0], color: P.dark },
    { id: 'neck', bone: 'torso', shape: 'cylinder', size: [0.14, 0.14, 0.2], pos: [0, 1.18, 0], color: P.dark },
    { id: 'head', bone: 'head', shape: 'box', size: [1.0, 0.8, 0.8], pos: [0, 0.5, 0], color: P.color },
    { id: 'visor', bone: 'head', shape: 'box', size: [0.84, 0.36, 0.05], pos: [0, 0.55, 0.4], color: '#1b2430' },
    { id: 'antenna', bone: 'head', shape: 'cylinder', size: [0.04, 0.04, 0.4], pos: [0, 1.1, 0], color: P.dark },
    { id: 'bulb', bone: 'head', shape: 'sphere', size: 0.11, pos: [0, 1.36, 0], color: P.accent },
    { id: 'ear', bone: 'ear', shape: 'cylinder', size: [0.14, 0.14, 0.14], pos: [0.55, 0, 0], rot: [0, 0, 90], color: P.accent },
    // (ear bone pivot is at the head center for the robot, so x=0.55 puts the bolt on the side)
    { id: 'leg', bone: 'leg', shape: 'cylinder', size: [0.14, 0.14, 0.72], pos: [0, -0.42, 0], color: P.dark },
    { id: 'foot', bone: 'leg', shape: 'box', size: [0.36, 0.16, 0.52], pos: [0, -0.92, 0.08], color: P.accent },
    { id: 'shoulder', bone: 'arm', shape: 'sphere', size: 0.2, pos: [0, 0, 0], color: P.dark },
    { id: 'arm', bone: 'arm', shape: 'cylinder', size: [0.12, 0.12, 0.7], pos: [0, -0.4, 0], color: P.color },
    { id: 'hand', bone: 'hand', shape: 'sphere', size: 0.16, pos: [0, -0.05, 0], color: P.accent },
  ];
  return {
    name: 'Robot', scale: 1,
    rig: { hipY: 1.0, legX: 0.3, shoulder: [0.8, 0.95], neck: [0, 1.2, 0], armLen: 0.8, ear: { pos: [0, 0.5, 0], base: 0 }, dizzyY: 1.7 },
    face: { eyes: { x: 0.24, y: 0.56, z: 0.44, rx: 0.13, ry: 0.13, rz: 0.04, white: false, pupil: P.eyes, unlit: true, shine: false }, mouth: { pos: [0, 0.3, 0.42], w: 0.22, color: '#0e1a14' } },
    parts, height: 3.2, radius: 0.9,
  };
}

// ------------------------------------------------------------------ CREATURE (chubby monster)
function creature(p) {
  const P = { body: '#7b5cff', belly: '#d9ccff', accent: '#ffd23f', horns: true, teeth: false, tail: true, eyes: 1, ...p };
  const parts = [
    { id: 'body', bone: 'torso', shape: 'ellipsoid', size: [0.8, 0.85, 0.7], pos: [0, 0.6, 0], color: P.body },
    { id: 'belly', bone: 'torso', shape: 'ellipsoid', size: [0.55, 0.6, 0.25], pos: [0, 0.5, 0.52], color: P.belly },
    { id: 'head', bone: 'head', shape: 'ellipsoid', size: [0.78, 0.66, 0.68], pos: [0, 0.5, 0], color: P.body },
    { id: 'leg', bone: 'leg', shape: 'cylinder', size: [0.2, 0.22, 0.5], pos: [0, -0.28, 0], color: P.body },
    { id: 'foot', bone: 'leg', shape: 'ellipsoid', size: [0.26, 0.13, 0.36], pos: [0, -0.7, 0.1], color: P.belly },
    { id: 'arm', bone: 'arm', shape: 'cylinder', size: [0.14, 0.15, 0.6], pos: [0, -0.32, 0], color: P.body },
    { id: 'hand', bone: 'hand', shape: 'sphere', size: 0.2, pos: [0, -0.05, 0], color: P.belly },
  ];
  if (P.horns) for (const s of both((x) => x)) parts.push({ id: 'horn', bone: 'head', shape: 'cone', size: [0.14, 0.5], pos: [s * 0.4, 1.0, 0], rot: [0, 0, -s * 18], color: P.accent });
  if (P.teeth) for (const x of [-0.14, 0.14]) parts.push({ id: 'tooth', bone: 'head', shape: 'cone', size: [0.05, 0.14], pos: [x, 0.2, 0.62], rot: [180, 0, 0], color: '#ffffff', outline: false });
  return {
    name: 'Creature', scale: 1,
    rig: { hipY: 0.72, legX: 0.34, shoulder: [0.82, 0.9], neck: [0, 1.15, 0.05], armLen: 0.7, ear: { pos: [0, 0.5, 0], base: 0 }, dizzyY: 1.6, tail: P.tail ? { n: 3, len: 0.4, r: 0.13, color: P.body, tip: P.accent, pos: [0, 0.2, -0.55], base: 35 } : undefined },
    face: { eyes: { x: P.eyes === 1 ? 0.28 : 0.28, y: 0.62, z: 0.56, rx: 0.2, ry: 0.26, rz: 0.12, pupil_size: 0.6 }, mouth: { pos: [0, 0.22, 0.64], w: 0.26, color: '#2a0f18' } },
    parts, height: 3.0, radius: 0.9,
  };
}

// ------------------------------------------------------------------ ANIMAL (upright cartoon animal)
function animal(p) {
  const P = { fur: '#e8873a', belly: '#fcebd2', accent: '#f4a0b0', nose: '', ears: 'pointy', snout: 'short', tail: 'long', whiskers: false, ...p };
  const parts = [
    { id: 'body', bone: 'torso', shape: 'ellipsoid', size: [0.55, 0.62, 0.5], pos: [0, 0.45, 0], color: P.fur },
    { id: 'belly', bone: 'torso', shape: 'ellipsoid', size: [0.37, 0.42, 0.24], pos: [0, 0.42, 0.34], color: P.belly },
    { id: 'head', bone: 'head', shape: 'ellipsoid', size: [0.8, 0.68, 0.72], pos: [0, 0.55, 0.05], color: P.fur },
    { id: 'leg', bone: 'leg', shape: 'cylinder', size: [0.13, 0.15, 0.62], pos: [0, -0.34, 0], color: P.fur },
    { id: 'foot', bone: 'leg', shape: 'ellipsoid', size: [0.2, 0.13, 0.32], pos: [0, -0.72, 0.1], color: P.belly },
    { id: 'arm', bone: 'arm', shape: 'cylinder', size: [0.1, 0.11, 0.62], pos: [0, -0.32, 0], color: P.fur },
    { id: 'hand', bone: 'hand', shape: 'sphere', size: 0.17, pos: [0, -0.04, 0], color: P.belly },
  ];
  const sn = { short: [0.36, 0.26, 0.34], long: [0.3, 0.26, 0.55], none: null }[P.snout] || [0.36, 0.26, 0.34];
  let noseZ = 0.8;
  if (sn) {
    parts.push({ id: 'snout', bone: 'head', shape: 'ellipsoid', size: sn, pos: [0, 0.36, 0.5 + sn[2] * 0.4], color: P.belly });
    noseZ = 0.5 + sn[2] * 0.4 + sn[2] * 0.9;
  }
  parts.push({ id: 'nose', bone: 'head', shape: 'ellipsoid', size: [0.12, 0.08, 0.09], pos: [0, 0.48, sn ? noseZ - 0.04 : 0.76], color: P.nose || P.accent });
  // ear bone pivot + base tilt (deg, outward) + parts relative to the pivot
  const earSpec = {
    pointy: { pivot: [0.5, 1.0, -0.05], base: 23, parts: [{ shape: 'cone', size: [0.3, 0.62], pos: [0, 0.31, 0], color: P.fur }, { shape: 'cone', size: [0.17, 0.42], pos: [0, 0.24, 0.1], color: P.accent, outline: false }] },
    round: { pivot: [0.5, 0.98, -0.05], base: 20, parts: [{ shape: 'ellipsoid', size: [0.28, 0.28, 0.1], pos: [0, 0.2, 0], color: P.fur }, { shape: 'ellipsoid', size: [0.17, 0.17, 0.06], pos: [0, 0.2, 0.07], color: P.accent, outline: false }] },
    long: { pivot: [0.3, 1.15, -0.05], base: 8, parts: [{ shape: 'ellipsoid', size: [0.18, 0.7, 0.1], pos: [0, 0.6, 0], color: P.fur }, { shape: 'ellipsoid', size: [0.1, 0.5, 0.06], pos: [0, 0.6, 0.07], color: P.accent, outline: false }] },
    floppy: { pivot: [0.74, 0.92, 0], base: -16, parts: [{ shape: 'ellipsoid', size: [0.18, 0.46, 0.3], pos: [0.06, -0.34, 0], color: shade(P.fur, -0.12) }] },
    none: { pivot: [0.5, 1.0, 0], base: 0, parts: [] },
  }[P.ears] || { pivot: [0.5, 1.0, 0], base: 0, parts: [] };
  for (const e of earSpec.parts) parts.push({ id: 'ear', bone: 'ear', ...e });
  if (P.whiskers) for (const s of both((x) => x)) for (let i = -1; i <= 1; i++) parts.push({ id: 'whisker', bone: 'head', shape: 'cylinder', size: [0.012, 0.012, 0.6], pos: [s * 0.55, 0.38 + i * 0.04, 0.6], rot: [0, 25 * s, 90 + i * 14 * s], color: '#2a1b22', outline: false });
  const tail = { long: { n: 4, len: 0.4, r: 0.13, color: P.fur, tip: P.belly, base: 40 }, fluffy: { n: 3, len: 0.4, r: 0.26, color: P.fur, tip: P.belly, base: 55 }, short: { n: 1, len: 0.3, r: 0.12, color: P.fur, base: 60 }, none: undefined }[P.tail];
  return {
    name: 'Animal', scale: 1,
    rig: { hipY: 0.85, legX: 0.3, shoulder: [0.58, 0.88], neck: [0, 1.0, 0.05], armLen: 0.7, ear: { pos: earSpec.pivot, base: earSpec.base }, dizzyY: 1.7, tail: tail ? { ...tail, pos: [0, 0.2, -0.42] } : undefined },
    face: { eyes: { x: 0.27, y: 0.7, z: 0.63, rx: 0.24, ry: 0.32, rz: 0.14 }, mouth: { pos: [0, 0.33, sn ? noseZ - 0.08 : 0.8], w: 0.2, color: '#2a0f18' } },
    parts, height: 3.1, radius: 0.7,
  };
}

export const TEMPLATES = { human, robot, creature, animal };
export const TEMPLATE_PARAMS = {
  human: {
    hairStyle: ['short', 'afro', 'long', 'ponytail', 'buns', 'braids', 'bald'],
    topStyle: ['tshirt', 'longsleeve', 'jacket', 'dress'],
    bottomStyle: ['pants', 'shorts', 'skirt'],
    build: ['slim', 'average', 'stocky', 'big'],
  },
  robot: {},
  creature: {},
  animal: { ears: ['pointy', 'round', 'long', 'floppy', 'none'], snout: ['short', 'long', 'none'], tail: ['long', 'fluffy', 'short', 'none'] },
};

// ------------------------------------------------------------------ presets (click to add)
export const PRESETS = {
  man:     { label: 'Man',     design: { name: 'Man', template: 'human', params: { skin: '#8d5a36', hair: '#141414', hairStyle: 'short', top: '#e9a23b', bottom: '#2b4c7e', build: 'stocky' } } },
  woman:   { label: 'Woman',   design: { name: 'Woman', template: 'human', params: { skin: '#a9693e', hair: '#1a1210', hairStyle: 'braids', top: '#d94f8c', bottom: '#5b3a8c', topStyle: 'dress', build: 'slim' } } },
  boy:     { label: 'Boy',     design: { name: 'Boy', scale: 0.7, template: 'human', params: { skin: '#7a4a2b', hair: '#0f0f0f', hairStyle: 'short', top: '#3aa655', bottom: '#2d3a55', bottomStyle: 'shorts', hat: '#e94b4b' } } },
  girl:    { label: 'Girl',    design: { name: 'Girl', scale: 0.7, template: 'human', params: { skin: '#b98055', hair: '#161010', hairStyle: 'buns', top: '#ffc233', bottom: '#e94b8c', bottomStyle: 'skirt', build: 'slim' } } },
  elder:   { label: 'Elder',   design: { name: 'Elder', template: 'human', params: { skin: '#7d4e2d', hair: '#d9d9d9', hairStyle: 'bald', top: '#2f7a5a', topStyle: 'longsleeve', bottom: '#4a4a4a', beard: '#e0e0e0', glasses: '#222222', build: 'average' } } },
  robot:   { label: 'Robot',   design: { name: 'Robot', template: 'robot', params: {} } },
  monster: { label: 'Monster', design: { name: 'Monster', template: 'creature', params: { teeth: true } } },
  rabbit:  { label: 'Rabbit',  design: { name: 'Rabbit', template: 'animal', params: { fur: '#e9e6ee', belly: '#ffffff', accent: '#f6a9bd', ears: 'long', snout: 'short', tail: 'fluffy' } } },
  bear:    { label: 'Bear',    design: { name: 'Bear', scale: 1.15, template: 'animal', params: { fur: '#8a5a35', belly: '#d9b48a', accent: '#3a2418', ears: 'round', snout: 'short', tail: 'short', nose: '#1d1518' } } },
};

// ------------------------------------------------------------------ expand
export function expandDesign(input, warnings = []) {
  const d = input || {};
  let base = {};
  if (d.template) {
    const f = TEMPLATES[d.template];
    if (!f) warnings.push(`unknown template "${d.template}" (use ${Object.keys(TEMPLATES).join(', ')})`);
    else base = f(d.params || {});
  }
  const remove = new Set(d.remove || []);
  const parts = [...(base.parts || []).filter((p) => !p.id || !remove.has(p.id)), ...(d.parts || [])];
  const face = { ...(base.face || {}), ...(d.face || {}) };
  if (base.face?.eyes && d.face?.eyes) face.eyes = { ...base.face.eyes, ...d.face.eyes };
  if (base.face?.mouth && d.face?.mouth) face.mouth = { ...base.face.mouth, ...d.face.mouth };
  if (d.face && d.face.eyes === null) face.eyes = null;
  if (d.face && d.face.mouth === null) face.mouth = null;
  const rig = { ...(base.rig || {}), ...(d.rig || {}) };
  return {
    name: d.name || base.name || 'Character',
    scale: d.scale ?? base.scale ?? 1,
    rig, face, parts,
    tail: d.tail || undefined,
    extraBones: [...(base.extraBones || []), ...(d.extraBones || [])],
    height: d.height ?? base.height, radius: d.radius ?? base.radius, shadow: d.shadow ?? base.shadow,
  };
}

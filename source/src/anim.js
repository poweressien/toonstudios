// Channels, easing, keyframe tracks.

export const EASE = {
  linear: (t) => t,
  ease: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  back: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  bounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
  elastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1),
  hold: (t) => (t < 1 ? 0 : 1),
  accel: (t) => t * t,
  decel: (t) => 1 - (1 - t) * (1 - t),
};
export const EASE_NAMES = Object.keys(EASE);

const C = (id, label, g, min, max, step, def = 0) => ({ id, label, g, min, max, step, def });

export const CRITTER_CH = [
  C('px', 'Position X', 'Move', -16, 16, 0.01),
  C('py', 'Height', 'Move', -1.5, 10, 0.01),
  C('pz', 'Position Z', 'Move', -16, 16, 0.01),
  C('ry', 'Facing', 'Move', -720, 720, 1),
  C('scale', 'Size', 'Move', 0.2, 3, 0.01, 1),
  C('stretch', 'Squash ↔ Stretch', 'Body', -0.75, 1, 0.01),
  C('smear', 'Speed smear', 'Body', -0.5, 1, 0.01),
  C('pitch', 'Flip / fall', 'Body', -200, 200, 1),
  C('lean', 'Lean', 'Body', -100, 100, 1),
  C('twist', 'Twist', 'Body', -90, 90, 1),
  C('roll', 'Side tilt', 'Body', -60, 60, 1),
  C('headRx', 'Nod', 'Head', -70, 70, 1),
  C('headRy', 'Turn', 'Head', -90, 90, 1),
  C('headRz', 'Tilt', 'Head', -60, 60, 1),
  C('armLx', 'L arm swing', 'Arms', -180, 180, 1),
  C('armLz', 'L arm out', 'Arms', -30, 180, 1),
  C('armRx', 'R arm swing', 'Arms', -180, 180, 1),
  C('armRz', 'R arm out', 'Arms', -30, 180, 1),
  C('legLx', 'L leg swing', 'Legs', -120, 120, 1),
  C('legRx', 'R leg swing', 'Legs', -120, 120, 1),
  C('tail', 'Tail swing', 'Tail & ears', -90, 90, 1),
  C('tailUp', 'Tail curl', 'Tail & ears', -90, 120, 1),
  C('earL', 'L ear', 'Tail & ears', -70, 70, 1),
  C('earR', 'R ear', 'Tail & ears', -70, 70, 1),
  C('lookX', 'Look X', 'Face', -1, 1, 0.01),
  C('lookY', 'Look Y', 'Face', -1, 1, 0.01),
  C('blink', 'Blink', 'Face', 0, 1, 0.01),
  C('bulge', 'Eye bulge', 'Face', 0, 1, 0.01),
  C('mouth', 'Mouth open', 'Face', 0, 1, 0.01),
  C('dizzy', 'Dizzy stars', 'Face', 0, 1, 0.01),
];

export const PROP_CH = [
  C('px', 'Position X', 'Move', -16, 16, 0.01),
  C('py', 'Height', 'Move', -1.5, 12, 0.01),
  C('pz', 'Position Z', 'Move', -16, 16, 0.01),
  C('rx', 'Rotate X', 'Rotate', -360, 360, 1),
  C('ry', 'Rotate Y', 'Rotate', -720, 720, 1),
  C('rz', 'Rotate Z', 'Rotate', -360, 360, 1),
  C('s', 'Size', 'Scale', 0, 4, 0.01, 1),
  C('sy', 'Squash ↔ Stretch', 'Scale', 0.2, 2.5, 0.01, 1),
];

export const CAM_CH = [
  C('cx', 'Cam X', 'Position', -40, 40, 0.01, 0),
  C('cy', 'Cam Y', 'Position', 0.2, 40, 0.01, 5),
  C('cz', 'Cam Z', 'Position', -40, 40, 0.01, 16),
  C('tx', 'Target X', 'Aim', -30, 30, 0.01, 0),
  C('ty', 'Target Y', 'Aim', -2, 20, 0.01, 1.6),
  C('tz', 'Target Z', 'Aim', -30, 30, 0.01, 0),
  C('fov', 'Lens (FOV)', 'Lens', 15, 90, 0.5, 40),
  C('shake', 'Shake', 'Lens', 0, 1, 0.01, 0),
];

export const PERSIST = new Set(['px', 'pz', 'ry', 'scale', 'rx', 'rz', 's', 'sy', 'cx', 'cy', 'cz', 'tx', 'ty', 'tz', 'fov']);

export function defsFor(kind) {
  return kind === 'critter' ? CRITTER_CH : kind === 'prop' ? PROP_CH : CAM_CH;
}

export function evalKeys(k, t) {
  const n = k.length;
  if (t <= k[0].t) return k[0].v;
  if (t >= k[n - 1].t) return k[n - 1].v;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (k[m].t <= t) lo = m; else hi = m;
  }
  const a = k[lo], b = k[hi];
  const u = (t - a.t) / (b.t - a.t);
  return a.v + (b.v - a.v) * (EASE[a.e] || EASE.ease)(u);
}

export function evalPose(project, id, kind, t) {
  const tr = project.tracks[id] || {};
  const p = {};
  for (const d of defsFor(kind)) {
    const k = tr[d.id];
    p[d.id] = k && k.length ? evalKeys(k, t) : d.def;
  }
  return p;
}

const r3 = (x) => Math.round(x * 1000) / 1000;
const EPS = 0.0006;

export function getKeys(project, id, ch, create = false) {
  let tr = project.tracks[id];
  if (!tr) { if (!create) return null; tr = project.tracks[id] = {}; }
  let k = tr[ch];
  if (!k && create) k = tr[ch] = [];
  return k || null;
}

export function setKey(project, id, ch, t, v, e) {
  t = Math.max(0, r3(t));
  const k = getKeys(project, id, ch, true);
  for (let i = 0; i < k.length; i++) {
    if (Math.abs(k[i].t - t) < EPS) { k[i].v = v; if (e) k[i].e = e; return k[i]; }
  }
  const key = { t, v, e: e || 'ease' };
  let i = 0;
  while (i < k.length && k[i].t < t) i++;
  k.splice(i, 0, key);
  return key;
}

export function keyAt(project, id, ch, t) {
  const k = getKeys(project, id, ch);
  if (!k) return null;
  return k.find((x) => Math.abs(x.t - t) < EPS) || null;
}

export function removeKeyAt(project, id, ch, t) {
  const k = getKeys(project, id, ch);
  if (!k) return false;
  const i = k.findIndex((x) => Math.abs(x.t - t) < EPS);
  if (i < 0) return false;
  k.splice(i, 1);
  if (!k.length) delete project.tracks[id][ch];
  return true;
}

export function removeAllKeysAt(project, id, t) {
  const tr = project.tracks[id];
  if (!tr) return;
  for (const ch of Object.keys(tr)) removeKeyAt(project, id, ch, t);
}

export function moveKeysAt(project, id, t0, t1) {
  const tr = project.tracks[id];
  if (!tr) return;
  t1 = Math.max(0, r3(t1));
  for (const ch of Object.keys(tr)) {
    const k = keyAt(project, id, ch, t0);
    if (!k) continue;
    const other = keyAt(project, id, ch, t1);
    if (other && other !== k) removeKeyAt(project, id, ch, t1);
    k.t = t1;
    tr[ch].sort((a, b) => a.t - b.t);
  }
}

export function keyTimes(project, id) {
  const tr = project.tracks[id];
  if (!tr) return [];
  const s = new Set();
  for (const ch of Object.keys(tr)) for (const k of tr[ch]) s.add(k.t);
  return [...s].sort((a, b) => a - b);
}

export function writePoseKeys(project, id, kind, t, pose, e) {
  for (const d of defsFor(kind)) setKey(project, id, d.id, t, pose[d.id], e);
}

export function removeKeysInRange(k, a, b) {
  for (let i = k.length - 1; i >= 0; i--) if (k[i].t >= a - EPS && k[i].t <= b + EPS) k.splice(i, 1);
}

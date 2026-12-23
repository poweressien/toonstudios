import { rampProfile } from './ramp.js';
// Motions for realistic (GLB) actors. They write px/pz/ry keys (so the normal timeline still works)
// plus clip entries into project.clips[id] and speech entries into project.speech[id].
import { setKey, evalPose, getKeys, removeKeysInRange } from './anim.js';
import { kit } from './kit.js';
import { ACTOR_SCALE, DEFAULT_IDLE } from './actor.js';
import { entryDur, estDur, cache, skey } from './speech.js';

const D = Math.PI / 180;

// Natural ground speed (metres/second) of the walk/run clips, used to keep feet from sliding.
const NAT = {
  walk_neutral_01: 1.3, walk_neutral_02: 1.3, walk_fast_01: 1.8, walk_slow_01: 0.9, walk_cool_01: 1.2, walk_drunk: 0.9,
  walk_injured: 0.8, walk_funny_01: 1.2, walk_stroll_01: 1.0, run_neutral_01: 3.2, run_fast_01: 4.2, run_slow_01: 2.6,
  run_funny_02: 3.0, run_injured: 2.2,
};

// The catalog's measured speeds run ahead of what the planted foot really covers, which shows as skating. Per-clip correction:
const REAL_RUN = 'cmu_run_run_09_01';          // real captured run: bent arms, knee lift, lean
const FOOT_CAL = { walk_neutral_01: 0.75, walk_cool_01: 0.78 };

// Friendly names -> [clip, default seconds, mood]
export const ALIAS = {
  wave: ['wave_01', 3], laugh: ['gestic_laugh_loud', 3, 'happy'], bigLaugh: ['gestic_laugh_extreme', 4, 'happy'], cheer: ['cheer_01', 3, 'happy'],
  clap: ['claphands_01', 3, 'happy'], shrug: ['gestic_shrug_01', 1.8], think: ['gestic_thoughtful_01', 4], nod: ['gestic_listen_accept_01', 2],
  shakeHead: ['gestic_listen_deny_01', 3], lookAround: ['idle_look_around_01', 4.5], yawn: ['idle_yawn_01', 6], cough: ['idle_cough_01', 3.5],
  scratchHead: ['idle_scratch_head_01', 4], stretch: ['idle_stretch_arms_01', 7], dance: ['dancing_neutral', 8, 'happy'], danceCool: ['dancing_cool', 8],
  danceSilly: ['dancing_silly', 8, 'happy'], textPhone: ['cell_phone_textmessage', 6], drink: ['drink_drinking', 6], knock: ['knock_door', 3],
  photo: ['take_picture', 6], present: ['gestic_presentation_left_01', 6], invite: ['invite_sit', 4], angry: ['idle_angry_01', 4, 'angry'],
  nervous: ['idle_nervous_01', 5, 'worried'], wait: ['idle_waiting_01', 6], sitIdle: ['sit_chair_idle_neutral_01', 6], crouch: ['crouch_idle', 5],
};
const TALK_FOR_MOOD = { happy: 'gestic_talk_relaxed_01', sad: 'gestic_talk_sad_01', worried: 'gestic_talk_nervous_01', surprised: 'gestic_talk_excited_01', angry: 'idle_angry_01', smug: 'gestic_talk_cool' };

const objOf = (p, id) => p.objects.find((o) => o.id === id);
export const clipInfo = (name, set = 'm') => {
  const a = kit.catalog && kit.catalog.animations[set];
  return a ? a.clips.find((c) => c.name === name) : null;
};
const setOf = (p, id) => { const o = objOf(p, id), i = o && kit.avatarInfo(o.avatar); return i ? i.anims : 'm'; };

export function putClip(p, id, e) {
  const list = (p.clips || (p.clips = {}))[id] || (p.clips[id] = []);
  p.clips[id] = list.filter((x) => Math.abs(x.t - e.t) > 1e-4);
  p.clips[id].push(e);
  p.clips[id].sort((a, b) => a.t - b.t);
}
export function dropClipsBetween(p, id, a, b) { if (p.clips && p.clips[id]) p.clips[id] = p.clips[id].filter((x) => x.t <= a + 1e-4 || x.t >= b - 1e-4); }
export function backToIdle(p, id, t, fade = 0.3) {
  const list = (p.clips && p.clips[id]) || [];
  if (!list.some((x) => Math.abs(x.t - t) < 1e-3)) putClip(p, id, { t, clip: DEFAULT_IDLE, loop: true, fade });
}

function turnKeys(p, id, t, dur, dx, dz) {
  const pose = evalPose(p, id, 'critter', t);
  const tgt = Math.atan2(dx, dz) / D;
  const d = ((((tgt - pose.ry) % 360) + 540) % 360) - 180;
  if (dur == null) dur = Math.min(0.5, 0.12 + Math.abs(d) / 600);
  removeKeysInRange(getKeys(p, id, 'ry', true), t, t + dur);
  setKey(p, id, 'ry', t, pose.ry, 'ease');
  setKey(p, id, 'ry', t + dur, pose.ry + d, 'ease');
  return dur;
}

// ---- collision-aware path planning: walk AROUND people and solid props instead of through them.
import { BODY_R, solidsAt } from './collide.js';
function obstaclesFor(p, id, t) {
  const out = [];
  for (const q of p.objects) {
    if (q.id === id || !q.avatar || q.phantom) continue;                 // other people, where they stand at time t
    const pose = evalPose(p, q.id, 'critter', t); out.push({ id: q.id, x: pose.px, z: pose.pz, r: BODY_R, hard: true });
  }
  for (const s of solidsAt(p, 0)) out.push(s);                            // props: marked ones and the ones that are solid by nature
  return out;
}
function segDist(ax, az, bx, bz, cx, cz) {                 // distance from point c to segment ab, plus the closest parameter
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
  const u = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / l2));
  return { d: Math.hypot(ax + dx * u - cx, az + dz * u - cz), u };
}
// returns waypoints [[x,z],...] from a to b (exclusive of a, inclusive of b), stopping short of a target that is itself an obstacle
export function planPath(a, b, obs, depth = 0) {
  const pad = BODY_R + 0.15;
  let to = b;
  for (const o of obs) if (o.hard !== false && Math.hypot(to[0] - o.x, to[1] - o.z) < o.r + pad * 0.6) {   // the destination is inside someone/something: stop at its edge
    const dx = a[0] - o.x, dz = a[1] - o.z, l = Math.hypot(dx, dz) || 1, R = o.r + pad;
    to = [o.x + (dx / l) * R, o.z + (dz / l) * R];
  }
  obs = obs.filter((o) => !(o.hard === false && Math.hypot(to[0] - o.x, to[1] - o.z) < o.r + pad));   // walking up to a table/chair/sofa: it is the goal, not an obstacle
  if (depth > 5) return [to];
  let worst = null;
  for (const o of obs) {
    const R = o.r + pad, sd = segDist(a[0], a[1], to[0], to[1], o.x, o.z);
    if (sd.d < R && sd.u > 0 && sd.u < 1 && Math.hypot(a[0] - o.x, a[1] - o.z) > R * 0.7) if (!worst || sd.u < worst.u) worst = { o, R, u: sd.u };
  }
  if (!worst) return [to];
  const { o } = worst, dx = to[0] - a[0], dz = to[1] - a[1], l = Math.hypot(dx, dz) || 1;
  const nx = -dz / l, nz = dx / l, ux = dx / l, uz = dz / l;                 // left normal, and the walking direction
  const group = o.id ? obs.filter((q) => q.id === o.id) : [o];                // every circle of the same wall/house/car
  let lo = 1e9, hi = -1e9, along = 0;
  for (const g of group) {
    const s = (g.x - a[0]) * nx + (g.z - a[1]) * nz, R = g.r + pad;
    lo = Math.min(lo, s - R); hi = Math.max(hi, s + R); along += (g.x - a[0]) * ux + (g.z - a[1]) * uz;
  }
  along /= group.length;
  const side = hi + lo > 0 ? -1 : 1;                                          // go round the shorter way (the side the thing is NOT mostly on)
  const off = side > 0 ? hi + 0.12 : lo - 0.12;
  const wp = [a[0] + ux * along + nx * off, a[1] + uz * along + nz * off];
  const rest = obs.filter((q) => q.id !== o.id || !o.id && q !== o);
  return [...planPath(a, wp, rest, depth + 1), ...planPath(wp, to, rest, depth + 1)];
}

export function locomotion(p, id, t0, o, def) {
  const pose = evalPose(p, id, 'critter', t0);
  const [tx0, tz0] = o.to || [pose.px, pose.pz];
  const obs = o.avoid === false ? [] : obstaclesFor(p, id, t0);
  const wps = planPath([pose.px, pose.pz], [tx0, tz0], obs);
  const [tx, tz] = wps[wps.length - 1];
  const dx = wps[0][0] - pose.px, dz = wps[0][1] - pose.pz;
  let total = 0, px = pose.px, pz = pose.pz; for (const w of wps) { total += Math.hypot(w[0] - px, w[1] - pz); px = w[0]; pz = w[1]; }
  if (total < 0.05) return t0 + 0.1;
  const clip = o.clip || def.clip;
  const ci = clipInfo(clip, setOf(p, id));
  const nat = ((ci && ci.speed_mps) || NAT[clip] || 1.3) * ACTOR_SCALE * (FOOT_CAL[clip] || 1);   // measured from the clip's foot travel (catalog), else table
  const speed = o.speed || nat;
  const turn = turnKeys(p, id, t0, null, dx, dz);
  const prof = rampProfile(total, speed, 0.45);
  const ts = t0 + turn, te = ts + prof.T;   // start moving only after the body has turned to face the way it walks (no sideways sliding)
  removeKeysInRange(getKeys(p, id, 'px', true), ts, te + 1e-3); removeKeysInRange(getKeys(p, id, 'pz', true), ts, te + 1e-3);
  setKey(p, id, 'px', ts, pose.px, 'linear'); setKey(p, id, 'pz', ts, pose.pz, 'linear');
  // position follows the speed profile along the planned route; heading eases round each corner
  const pts = [[pose.px, pose.pz], ...wps], cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const n = Math.max(2, Math.ceil(prof.T * 12));
  for (let k = 1; k <= n; k++) {
    const tt = prof.T * k / n, d = prof.dist(tt); let i = 1; while (i < pts.length - 1 && cum[i] < d) i++;
    const u = Math.min(1, (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]));
    setKey(p, id, 'px', ts + tt, pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, 'linear'); setKey(p, id, 'pz', ts + tt, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u, 'linear');
  }
  const timeAt = (d) => { let lo = 0, hi = prof.T; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (prof.dist(m) < d) lo = m; else hi = m; } return ts + hi; };
  let hd = Math.atan2(dx, dz) / D;
  for (let i = 1; i < pts.length - 1; i++) {
    const nh = Math.atan2(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) / D, dd = ((((nh - hd) % 360) + 540) % 360) - 180, at = timeAt(cum[i]), ct = Math.min(0.45, (at - ts) * 0.5 + 0.05);
    setKey(p, id, 'ry', at - ct / 2, hd, 'ease'); hd += dd; setKey(p, id, 'ry', at + ct / 2, hd, 'ease');
  }
  dropClipsBetween(p, id, t0, te);
  putClip(p, id, { t: ts, clip, loop: true, speed: Math.max(0.4, Math.min(2, speed / nat)), fade: 0.2, ramp: { R: prof.R, T: prof.T, v: speed } });
  backToIdle(p, id, te, 0.3);
  if (p.footsteps) {   // automatic footsteps: surface sound under the whole walk (trimmed to the walk length)
    const run = /^run/.test(clip), sid = run ? 'footsteps-run' : 'footsteps-' + p.footsteps, seg = run ? 2.5 : 3.3, vol = Math.min(1, (o.stepVol ?? 0.55) * (run ? 1.1 : 1));
    for (let tt = ts; tt < te - 0.05; tt += seg) (p.audio = p.audio || []).push({ t: +tt.toFixed(3), id: sid, vol, dur: +Math.min(seg, te - tt).toFixed(3) });
  }
  void tx; void tz;
  return te + 0.1;
}

function playClip(p, id, t0, o) {
  let clip = o.clip, dur = o.dur, mood = null;
  const al = ALIAS[o.do || ''];
  if (!clip && al) { clip = al[0]; dur = dur || al[1]; mood = al[2] || null; }
  if (!clip) throw new Error('play needs "clip" (see the clip list in the Asset Kit catalog)');
  const info = clipInfo(clip, setOf(p, id));
  if (!dur) dur = info ? Math.min(info.dur, 6) : 3;
  dropClipsBetween(p, id, t0, t0 + dur);
  putClip(p, id, { t: t0, clip, loop: o.loop !== false, speed: o.speed || 1, fade: o.fade ?? 0.25 });
  if (o.mood || mood) addSpeechLess(p, id, t0, dur, o.mood || mood);
  if (o.then !== 'hold') backToIdle(p, id, t0 + dur);
  return t0 + dur;
}

// a face-only mood (no words)
function addSpeechLess(p, id, t, dur, mood) {
  const l = (p.speech || (p.speech = {}))[id] || (p.speech[id] = []);
  l.push({ t, text: '', dur, mood }); l.sort((a, b) => a.t - b.t);
}

function say(p, id, t0, o) {
  if (!o.text && !o.file) throw new Error('say needs "text" (or "file")');
  const e = { t: t0, text: o.text || '', voice: o.file ? 'file' : o.voice || 'browser', voiceName: o.voiceName || o.voice_name || '', speed: o.speed, mood: o.mood || null, volume: o.volume };
  if (o.file) e.file = o.file;
  if (o.dur) e.dur = o.dur;
  for (const k of Object.keys(e)) if (e[k] === undefined || e[k] === null || e[k] === '') delete e[k];
  if (e.text === undefined) e.text = '';
  const dur = entryDur(e) || estDur(e.text);
  const l = (p.speech || (p.speech = {}))[id] || (p.speech[id] = []);
  l.push(e); l.sort((a, b) => a.t - b.t);
  let moving = false;                                  // someone speaking while walking keeps the walk: a talk gesture would make them glide
  const a = evalPose(p, id, 'critter', t0);
  for (let s = t0 + 0.1; s <= t0 + dur && !moving; s += 0.2) { const b = evalPose(p, id, 'critter', s); moving = Math.hypot(b.px - a.px, b.pz - a.pz) > 0.15; }
  if (!moving && o.gesture !== 'none' && o.gesture !== false) {
    const clip = (o.gesture && o.gesture !== true && o.gesture !== 'talk') ? o.gesture : (TALK_FOR_MOOD[o.mood] || 'gestic_talk_neutral_0' + (1 + Math.floor((t0 * 7 + id.length) % 3)));
    dropClipsBetween(p, id, t0, t0 + dur);
    putClip(p, id, { t: t0, clip, loop: true, speed: 1, fade: 0.3 });
    backToIdle(p, id, t0 + dur + 0.1, 0.4);
  }
  return t0 + dur + 0.15;
}

function face(p, id, t0, o) {
  const pose = evalPose(p, id, 'critter', t0);
  const [tx, tz] = o.to || [pose.px, pose.pz + 1];
  turnKeys(p, id, t0, o.dur || 0.5, tx - pose.px, tz - pose.pz);
  return t0 + (o.dur || 0.5);
}

export const ACTOR_MOTIONS = {
  idle: { label: 'Idle (breathe)', fn: (p, id, t, o) => playClip(p, id, t, { clip: o.clip || DEFAULT_IDLE, dur: o.dur || 2, then: 'hold' }) },
  walk: { label: 'Walk to…', target: true, fn: (p, id, t, o) => locomotion(p, id, t, o, { clip: 'walk_neutral_01' }) },
  sneak: { label: 'Sneak to…', target: true, fn: (p, id, t, o) => locomotion(p, id, t, o, { clip: 'walk_slow_01' }) },
  run: { label: 'Run to…', target: true, fn: (p, id, t, o) => locomotion(p, id, t, o, { clip: clipInfo(REAL_RUN, setOf(p, id)) ? REAL_RUN : 'run_neutral_01' }) },
  face: { label: 'Turn to face…', target: true, fn: face },
  play: { label: 'Play clip…', fn: playClip },
  say: { label: 'Say…', fn: say },
};
for (const k of Object.keys(ALIAS)) ACTOR_MOTIONS[k] = { label: k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()), fn: (p, id, t, o) => playClip(p, id, t, { ...o, do: k }) };

export const applyActorMotion = (p, id, name, t0, o = {}) => {
  const m = ACTOR_MOTIONS[name];
  if (!m) throw new Error(`Realistic actors have no motion "${name}". Use: ${Object.keys(ACTOR_MOTIONS).join(', ')}`);
  return m.fn(p, id, t0, o);
};
export const isActor = (p, id) => { const o = objOf(p, id); return !!(o && o.avatar); };
export { cache, skey };

// Getting up after a knockdown: the body blends from the floor into a low crouch, then pushes up (a straight blend looks like a spring-up).
export function addGetUps(p) {
  p.crouches = [];
  for (const r of p.ragdolls || []) {
    if (!r.recover || !r.dur) continue;
    if (r.blend == null) r.blend = 1.3;
    p.crouches.push({ who: r.who, t: r.t, hold: r.t + r.dur + r.blend * 0.75, up: 1.3 });
  }
}

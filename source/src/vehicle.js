// Script commands for the body/attachment layer: pose, carry, pickup, put_down, give, enter_car, exit_car, drive.
// Each is (p, o, cmd, t, warnings) -> end time.
import { setKey, evalPose, getKeys, removeKeysInRange } from './anim.js';
import { putClip, locomotion, backToIdle, dropClipsBetween, applyActorMotion } from './amotions.js';
import { DEFAULT_IDLE } from './actor.js';
import { findObject } from './model.js';
import { propDims } from './collide.js';
import { POSES, CARRY } from './rigfx.js';
import { SEATS, rotXZ } from './attach.js';

const D = Math.PI / 180;
const arr = (p, k) => p[k] || (p[k] = []);
const sfx = (p, t, id, vol = 0.5, extra = {}) => arr(p, 'audio').push({ t: +t.toFixed(3), id, vol, ...extra });
const need = (p, id, what) => { const q = findObject(p, id); if (!q) throw new Error(`${what}: unknown object "${id}"`); return q; };

function pose(p, o, cmd, t) {
  const name = cmd.pose ?? cmd.name ?? null;
  if (name && !POSES[name]) throw new Error(`unknown pose "${name}" (have: ${Object.keys(POSES).join(', ')})`);
  const dur = cmd.dur ?? 0.5;
  arr(p, 'poses').push({ who: o.id, t, dur, target: name, w: cmd.weight ?? 1 });
  return t + dur;
}
function carry(p, o, cmd, t) {
  const prop = need(p, cmd.prop, 'carry'); if (cmd.style && !CARRY[cmd.style]) throw new Error(`unknown carry style "${cmd.style}" (have: ${Object.keys(CARRY).join(', ')})`);
  prop.solid = false;
  const e = { who: o.id, prop: prop.id, t, t1: null, hand: cmd.hand === 'both' || cmd.hand === 'l' || cmd.hand === 'left' ? (cmd.hand === 'left' ? 'l' : cmd.hand) : 'r', style: cmd.style || (cmd.hand === 'both' ? 'chest' : 'side'), blend: cmd.blend ?? 0.45, off: cmd.off, rot: cmd.rot };
  arr(p, 'carries').push(e);
  return t + e.blend;
}
function putDown(p, o, cmd, t) {
  const open = arr(p, 'carries').filter((e) => e.who === o.id && e.t1 == null && (!cmd.prop || e.prop === cmd.prop)).pop();
  if (!open) throw new Error(`put_down: ${o.id} is not carrying ${cmd.prop || 'anything'}`);
  const ap = evalPose(p, o.id, 'critter', t), a = ap.ry * D;
  open.t1 = t; open.blend = cmd.blend ?? open.blend ?? 0.45;
  open.put = cmd.put ? [cmd.put[0], cmd.put[1], cmd.put[2] ?? 0] : [ap.px + Math.sin(a) * 1.3, ap.pz + Math.cos(a) * 1.3, 0];
  if (cmd.sound !== false) sfx(p, t + open.blend * 0.85, cmd.sound || 'thud', 0.35);
  return t + open.blend;
}
function pickup(p, o, cmd, t) {
  const prop = need(p, cmd.prop, 'pickup'), hand = cmd.hand === 'l' || cmd.hand === 'left' ? 'l' : 'r', low = cmd.low !== false;
  if (low) arr(p, 'poses').push({ who: o.id, t, dur: 0.35, target: 'crouch', w: 1 });
  arr(p, 'iks').push({ who: o.id, t, dur: 0.45, hand, target: prop.id, hold: null, w: 1 });
  const tc = t + 0.65;
  carry(p, o, { ...cmd, hand: cmd.hand === 'both' ? 'both' : hand, blend: 0.35 }, tc);
  arr(p, 'iks').push({ who: o.id, t: tc, dur: 0.3, hand, target: null, hold: null, w: 1 });
  if (low) arr(p, 'poses').push({ who: o.id, t: tc + 0.05, dur: 0.45, target: null });
  return tc + 0.6;
}
function give(p, o, cmd, t) {
  const to = need(p, cmd.to, 'give'), open = arr(p, 'carries').filter((e) => e.who === o.id && e.t1 == null && (!cmd.prop || e.prop === cmd.prop)).pop();
  if (!open) throw new Error(`give: ${o.id} is not carrying ${cmd.prop || 'anything'}`);
  const bl = cmd.blend ?? 0.6, tb = t + 0.5;
  arr(p, 'iks').push({ who: o.id, t, dur: 0.4, hand: open.hand === 'l' ? 'l' : 'r', target: to.id, w: 0.8 }, { who: o.id, t: tb + bl, dur: 0.4, hand: open.hand === 'l' ? 'l' : 'r', target: null });
  arr(p, 'iks').push({ who: to.id, t: t + 0.2, dur: 0.4, hand: 'r', target: o.id, w: 0.8 }, { who: to.id, t: tb + bl, dur: 0.4, hand: 'r', target: null });
  open.t1 = tb + bl + 0.05; open.put = null;
  carry(p, to, { prop: open.prop, hand: 'r', style: cmd.style || 'side', blend: bl }, tb);
  return tb + bl + 0.3;
}

// ---- vehicles
const doorSpot = (p, car, seat, t) => {
  const cp = evalPose(p, car.id, 'prop', t), d = propDims(car), [side, zf] = SEATS[seat] || SEATS.driver, sc = cp.s ?? 1;
  const [dx, dz] = rotXZ(side * (d.hx + 1.2) * sc, 2 * d.hz * zf * sc, cp.ry || 0);
  return { x: cp.px + dx, z: cp.pz + dz, side, face: (cp.ry || 0) + (side > 0 ? -90 : 90), out: (cp.ry || 0) + (side > 0 ? 90 : -90) };
};
function enterCar(p, o, cmd, t) {
  if (!o.avatar) throw new Error('enter_car: "who" must be a person');
  const car = need(p, cmd.car, 'enter_car'), seat = cmd.seat || 'driver', ds = doorSpot(p, car, seat, t);
  let te = t;
  const here = evalPose(p, o.id, 'critter', t);
  if (Math.hypot(here.px - ds.x, here.pz - ds.z) > 0.4) te = locomotion(p, o.id, t, { to: [ds.x, ds.z], avoid: false, clip: cmd.clip }, { clip: 'walk_neutral_01' });
  removeKeysInRange(getKeys(p, o.id, 'ry', true), te - 0.001, te + 0.7);
  const ry0 = evalPose(p, o.id, 'critter', te).ry; setKey(p, o.id, 'ry', te, ry0, 'ease'); setKey(p, o.id, 'ry', te + 0.4, ry0 + ((((ds.face - ry0) % 360) + 540) % 360 - 180), 'ease');
  const pp = evalPose(p, o.id, 'critter', te); setKey(p, o.id, 'px', te, pp.px, 'hold'); setKey(p, o.id, 'pz', te, pp.pz, 'hold');
  const ta = te + 0.45, ts = ta + 0.5, side = ds.side > 0 ? 'l' : 'r';
  if (cmd.door !== false) { arr(p, 'vdoors').push({ car: car.id, side, t: ta, tc: ta + 1.55 }); sfx(p, ta, 'car-door', 0.5); sfx(p, ta + 1.5, 'car-door', 0.6); }
  dropClipsBetween(p, o.id, te, ts + 0.2); putClip(p, o.id, { t: ts, clip: cmd.sit || 'sit_chair_idle_neutral_01', loop: true, fade: 0.5 });
  arr(p, 'vseats').push({ who: o.id, car: car.id, seat, t0: ts, t1: null });
  if (seat === 'driver' && cmd.hands !== false) arr(p, 'poses').push({ who: o.id, t: ts + 0.5, dur: 0.5, target: 'drive', w: 1 });
  if (seat === 'driver' && cmd.start !== false) sfx(p, ts + 0.9, 'car-start', 0.5);
  return ts + 1.3;
}
function exitCar(p, o, cmd, t) {
  const s = arr(p, 'vseats').filter((x) => x.who === o.id && x.t1 == null).pop(); if (!s) throw new Error(`exit_car: ${o.id} is not in a car`);
  const car = need(p, s.car, 'exit_car'), ds = doorSpot(p, car, s.seat, t), side = ds.side > 0 ? 'l' : 'r';
  arr(p, 'vdoors').push({ car: car.id, side, t, tc: t + 1.6 }); sfx(p, t, 'car-door', 0.5); sfx(p, t + 1.55, 'car-door', 0.6);
  const t1 = t + 0.9;
  s.t1 = t1;
  for (const q of arr(p, 'poses')) if (q.who === o.id && q.target === 'drive' && q.t < t) { /* ended below */ }
  arr(p, 'poses').push({ who: o.id, t, dur: 0.4, target: null });
  setKey(p, o.id, 'px', t1 - 0.7, ds.x, 'hold'); setKey(p, o.id, 'pz', t1 - 0.7, ds.z, 'hold'); setKey(p, o.id, 'ry', t1 - 0.7, ds.out, 'hold');
  setKey(p, o.id, 'px', t1, ds.x, 'linear'); setKey(p, o.id, 'pz', t1, ds.z, 'linear'); setKey(p, o.id, 'ry', t1, ds.out, 'ease');
  dropClipsBetween(p, o.id, t, t1); putClip(p, o.id, { t: t + 0.3, clip: DEFAULT_IDLE, loop: true, fade: 0.5 });
  let te = t1 + 0.3;
  if (cmd.to) te = locomotion(p, o.id, t1 + 0.3, { to: cmd.to, clip: cmd.clip }, { clip: 'walk_neutral_01' });
  return te;
}
function drive(p, o, cmd, t) {
  let path = cmd.path || (cmd.to ? [cmd.to] : null); if (!path || !path.length) throw new Error('drive needs "path":[[x,z],...] (or "to")');
  // A drive that starts (almost) as the previous one ends, in the same gear, is ONE journey: rebuild it as a single curve so the car does not brake to a stop between commands.
  const log = p._drives || (p._drives = {}), prev = log[o.id];
  if (prev && !!prev.reverse === !!cmd.reverse && t <= prev.end + 0.75 && cmd.stop !== true) {
    for (const ch of ['px', 'pz', 'ry']) removeKeysInRange(getKeys(p, o.id, ch, true), prev.t - 1e-3, prev.end + 1e-3);
    if (p.audio) p.audio = p.audio.filter((x) => x !== prev.sound);
    for (const ch of ['px', 'pz', 'ry']) setKey(p, o.id, ch, prev.t, prev.from[ch], 'linear');
    path = [...prev.path, ...path]; t = prev.t; cmd = { ...cmd, speed: cmd.speed || prev.speed };
  }
  const c0 = evalPose(p, o.id, 'prop', t), pts = [[c0.px, c0.pz], ...path.map((q) => [q[0], q[1]])].filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.05);   // repeated points make the curve double back
  // Catmull-Rom through the points, sampled by arc length
  const cr = (a, b, c, d, u) => a.map((_, i) => 0.5 * ((2 * b[i]) + (-a[i] + c[i]) * u + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * u * u + (-a[i] + 3 * b[i] - 3 * c[i] + d[i]) * u * u * u));
  const poly = [];
  for (let i = 0; i < pts.length - 1; i++) { const A = pts[Math.max(0, i - 1)], B = pts[i], C = pts[i + 1], Dd = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < 24; k++) poly.push(cr(A, B, C, Dd, k / 24)); }
  poly.push(pts[pts.length - 1]);
  const cum = [0]; for (let i = 1; i < poly.length; i++) cum.push(cum[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
  const total = cum[cum.length - 1]; if (total < 0.05) return t + 0.1;
  // speed profile: smooth pull-away, steady cruise, smooth braking
  const speed = cmd.speed || 7, R = cmd.ease === false ? 0 : Math.min(1.2, total / speed), T = total / speed + R, dt = 0.125, n = Math.ceil(T / dt);
  const ramp = (x) => speed * R * (x * x * x - x * x * x * x / 2);          // distance covered after fraction x of a ramp
  const dist = (tm) => (!R ? Math.min(total, speed * tm) : tm < R ? ramp(tm / R) : tm > T - R ? total - ramp((T - tm) / R) : speed * R / 2 + speed * (tm - R));
  const at = (s) => { let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const u = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); return [poly[i - 1][0] + (poly[i][0] - poly[i - 1][0]) * u, poly[i - 1][1] + (poly[i][1] - poly[i - 1][1]) * u, Math.atan2(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]) / D]; };
  for (const ch of ['px', 'pz', 'ry']) removeKeysInRange(getKeys(p, o.id, ch, true), t - 1e-3, t + T + 1e-3);
  let ry = c0.ry || 0;
  for (let k = 0; k <= n; k++) {
    const tt = Math.min(T, k * dt), d = dist(tt), s = at(d);
    let h = s[2] + (cmd.reverse ? 180 : 0); h = ry + ((((h - ry) % 360) + 540) % 360 - 180);
    if (k === 0 && d < 0.01) h = ry; ry = h;
    setKey(p, o.id, 'px', t + tt, s[0], 'linear'); setKey(p, o.id, 'pz', t + tt, s[1], 'linear'); setKey(p, o.id, 'ry', t + tt, h, 'linear');
  }
  let sound = null;
  if (cmd.sound !== false) { sfx(p, t, 'oc-car-engine-slow', 0.3, { loop: true, dur: +T.toFixed(2) }); sound = (p.audio || [])[p.audio.length - 1]; }
  log[o.id] = { t, end: t + T, path, speed, reverse: cmd.reverse, from: { px: c0.px, pz: c0.pz, ry: c0.ry || 0 }, sound };
  return t + T;
}

export const EXTRA = { pose, carry, pickup, put_down: putDown, give, enter_car: enterCar, exit_car: exitCar, drive };
export { applyActorMotion, backToIdle };

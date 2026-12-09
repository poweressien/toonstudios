// Cartoon motion library. Each motion writes keyframes onto an object's tracks.
import { applyActorMotion } from './amotions.js';
import { evalPose, setKey, getKeys, removeKeysInRange, defsFor, PERSIST } from './anim.js';

const D = Math.PI / 180;
const EPS = 0.0006;

export class MB {
  constructor(project, id, kind, t0) {
    this.project = project; this.id = id; this.kind = kind; this.t0 = t0;
    this.pose0 = evalPose(project, id, kind, t0);
    this.keys = {};
    this.dur = 0;
  }
  k(ch, dt, v, e = 'ease') {
    (this.keys[ch] || (this.keys[ch] = [])).push({ dt, v, e });
    if (dt > this.dur) this.dur = dt;
  }
  commit(dur) {
    const { project, id, kind, t0, pose0 } = this;
    dur = Math.max(dur, this.dur);
    const tEnd = t0 + dur;
    const defs = defsFor(kind);
    for (const ch of Object.keys(this.keys)) {
      const list = this.keys[ch].sort((a, b) => a.dt - b.dt);
      const keys = getKeys(project, id, ch, true);
      removeKeysInRange(keys, t0, tEnd);
      if (list[0].dt > EPS) setKey(project, id, ch, t0, pose0[ch], 'ease');
      for (const k of list) setKey(project, id, ch, t0 + k.dt, k.v, k.e);
      const last = list[list.length - 1];
      if (last.dt < dur - EPS) {
        const def = (defs.find((d) => d.id === ch) || { def: 0 }).def;
        setKey(project, id, ch, tEnd, PERSIST.has(ch) ? last.v : def, 'ease');
      }
    }
    return dur;
  }
}

function turnTo(b, dx, dz, t = 0, dur = 0.14) {
  const tgt = Math.atan2(dx, dz) / D;
  const cur = b.pose0.ry;
  const d = ((((tgt - cur) % 360) + 540) % 360) - 180;
  b.k('ry', 0, cur, 'ease');
  b.k('ry', t + dur, cur + d, 'ease');
  return cur + d;
}

// ---------------------------------------------------------------- locomotion
function stepCycle(b, t0, t1, h, A, B, bounce, lean) {
  const n = Math.max(2, Math.round((t1 - t0) / h));
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    const s = i % 2 ? 1 : -1;
    b.k('legLx', t, s * A, 'ease'); b.k('legRx', t, -s * A, 'ease');
    b.k('armLx', t, -s * B, 'ease'); b.k('armRx', t, s * B, 'ease');
    b.k('py', t, 0, 'out');
    if (i < n) b.k('py', t + (t1 - t0) / n / 2, bounce, 'in');
  }
  if (lean != null) { b.k('lean', t0, lean, 'ease'); b.k('lean', t1, lean, 'ease'); }
}

function walkLike(b, o, st) {
  const p0 = b.pose0;
  const [tx, tz] = o.to || [p0.px, p0.pz];
  const dx = tx - p0.px, dz = tz - p0.pz;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return 0.2;
  const speed = o.speed || st.speed;
  turnTo(b, dx, dz, 0, 0.15);
  const t0 = 0.15, travel = dist / speed, t1 = t0 + travel;
  b.k('px', t0, p0.px, 'linear'); b.k('px', t1, tx, 'linear');
  b.k('pz', t0, p0.pz, 'linear'); b.k('pz', t1, tz, 'linear');
  stepCycle(b, t0, t1, st.h, st.leg, st.arm, st.bounce, st.lean);
  b.k('stretch', t0, st.stretch, 'ease'); b.k('stretch', t1, st.stretch, 'ease');
  if (st.sneak) {
    for (let t = t0 + 0.3; t < t1; t += 0.9) { b.k('lookX', t, 0.9, 'ease'); b.k('lookX', t + 0.45, -0.9, 'ease'); b.k('headRy', t, 25, 'ease'); b.k('headRy', t + 0.45, -25, 'ease'); }
    b.k('blink', t0, 0.35, 'ease'); b.k('blink', t1, 0.35, 'ease');
  }
  b.k('tail', t0, 0, 'ease');
  for (let t = t0; t < t1; t += 0.5) { b.k('tail', t, 14, 'ease'); b.k('tail', t + 0.25, -14, 'ease'); }
  return t1 + 0.25;
}

const walk = (b, o) => walkLike(b, o, { speed: 3.4, h: 0.3, leg: 34, arm: 26, bounce: 0.1, lean: 4, stretch: 0 });
const sneak = (b, o) => walkLike(b, o, { speed: 1.4, h: 0.42, leg: 24, arm: 14, bounce: 0.05, lean: 14, stretch: -0.2, sneak: true });

function run(b, o) {
  const p0 = b.pose0;
  const [tx, tz] = o.to || [p0.px, p0.pz];
  const dx = tx - p0.px, dz = tz - p0.pz;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.1) return 0.2;
  const ux = dx / dist, uz = dz / dist;
  const turn = 0.12, wind = o.wind ?? 0.26, accel = 0.28, skid = o.noStop ? 0 : (o.skid ?? 0.26);
  let speed = o.speed || 11;
  const accD = speed * accel * 0.5, skD = speed * skid * 0.5;
  let cruise = (dist - accD - skD) / speed;
  if (cruise < 0.08) { speed = dist / (0.5 * accel + 0.5 * skid + 0.08); cruise = 0.08; }
  const aD = speed * accel * 0.5, sD = speed * skid * 0.5;
  const t0 = turn, t1 = t0 + wind, t2 = t1 + accel, t3 = t2 + cruise, t4 = t3 + skid;
  turnTo(b, dx, dz, 0, turn);

  // wind-up: crouch, lean back, arms back
  b.k('stretch', t0, 0, 'ease'); b.k('stretch', t0 + wind * 0.7, -0.34, 'out'); b.k('stretch', t1, -0.3, 'ease');
  b.k('lean', t0, 0, 'ease'); b.k('lean', t1, -24, 'out');
  b.k('armLx', t0, 0, 'ease'); b.k('armLx', t1, -80, 'out');
  b.k('armRx', t0, 0, 'ease'); b.k('armRx', t1, -80, 'out');
  b.k('legLx', t0, 0, 'ease'); b.k('legRx', t0, 0, 'ease');
  b.k('tailUp', t0, 0, 'ease'); b.k('tailUp', t1, 50, 'out');
  b.k('mouth', t0, 0, 'ease'); b.k('mouth', t1, 0.5, 'ease');

  // launch
  b.k('stretch', t2, 0.1, 'out'); b.k('smear', t1, 0, 'ease'); b.k('smear', t2, 0.6, 'out');
  b.k('lean', t2, 30, 'ease');
  stepCycle(b, t1, t3, 0.1, 82, 66, 0.3, null);
  b.k('stretch', t3, 0.1, 'ease');
  b.k('tailUp', t2, -5, 'ease');

  // position
  b.k('px', t1, p0.px, 'accel'); b.k('pz', t1, p0.pz, 'accel');
  b.k('px', t2, p0.px + ux * aD, 'linear'); b.k('pz', t2, p0.pz + uz * aD, 'linear');
  b.k('px', t3, tx - ux * sD, 'decel'); b.k('pz', t3, tz - uz * sD, 'decel');
  b.k('px', t4, tx, 'ease'); b.k('pz', t4, tz, 'ease');

  if (o.noStop) return t3;
  // skid
  b.k('lean', t3 + 0.01, 30, 'ease'); b.k('lean', t4, -26, 'out');
  b.k('smear', t3, 0.6, 'ease'); b.k('smear', t4, -0.2, 'out');
  b.k('stretch', t4, -0.22, 'out');
  b.k('legLx', t4, 55, 'out'); b.k('legRx', t4, 60, 'out');
  b.k('armLx', t4, 95, 'out'); b.k('armRx', t4, 95, 'out');
  b.k('py', t4, 0, 'ease');
  return t4 + 0.34;
}

// ---------------------------------------------------------------- actions
function idle(b, o) {
  const d = o.dur || 1.5;
  b.k('stretch', 0, 0, 'ease'); b.k('stretch', d / 2, 0.035, 'ease'); b.k('stretch', d, 0, 'ease');
  b.k('blink', d * 0.5, 0, 'linear'); b.k('blink', d * 0.5 + 0.06, 1, 'linear'); b.k('blink', d * 0.5 + 0.14, 0, 'linear');
  b.k('lookX', d * 0.3, 0.45, 'ease'); b.k('lookX', d * 0.7, -0.35, 'ease'); b.k('lookX', d, 0, 'ease');
  b.k('tail', d * 0.5, 14, 'ease'); b.k('tail', d, 0, 'ease');
  return d;
}

function jump(b, o) {
  const p0 = b.pose0, h = o.height ?? 2.6;
  const hasTo = !!o.to;
  const [tx, tz] = o.to || [p0.px, p0.pz];
  const dx = tx - p0.px, dz = tz - p0.pz;
  let t = 0;
  if (hasTo && Math.hypot(dx, dz) > 0.1) { turnTo(b, dx, dz, 0, 0.1); t = 0.1; }
  const A = 0.2, ha = o.air ?? 0.3 * Math.sqrt(h / 2.4);
  const tL = t + A, tA = tL + ha, tD = tL + 2 * ha;
  b.k('stretch', t, 0, 'ease'); b.k('stretch', tL, -0.4, 'out');
  b.k('lean', t, 0, 'ease'); b.k('lean', tL, 14, 'out'); b.k('lean', tL + 0.04, -6, 'out');
  b.k('armLx', t, 0, 'ease'); b.k('armRx', t, 0, 'ease');
  b.k('armLx', tL, -75, 'out'); b.k('armRx', tL, -75, 'out');
  b.k('armLx', tL + 0.06, 165, 'out'); b.k('armRx', tL + 0.06, 165, 'out');
  b.k('armLx', tD - 0.05, 90, 'ease'); b.k('armRx', tD - 0.05, 90, 'ease');
  b.k('py', tL, 0, 'out'); b.k('py', tA, h, 'in'); b.k('py', tD, 0, 'linear');
  b.k('stretch', tL + 0.05, 0.38, 'ease'); b.k('stretch', tA, 0, 'ease'); b.k('stretch', tD - 0.06, 0.28, 'in');
  b.k('stretch', tD, -0.5, 'out'); b.k('stretch', tD + 0.13, 0.14, 'ease'); b.k('stretch', tD + 0.3, 0, 'ease');
  b.k('legLx', tL, 0, 'ease'); b.k('legRx', tL, 0, 'ease');
  b.k('legLx', tA, 60, 'ease'); b.k('legRx', tA, 28, 'ease'); b.k('legLx', tD, 8, 'ease'); b.k('legRx', tD, 8, 'ease');
  b.k('mouth', tL, 0.7, 'ease'); b.k('mouth', tD - 0.05, 0.2, 'ease');
  b.k('lean', tD, 8, 'ease');
  if (hasTo) {
    b.k('px', tL, p0.px, 'linear'); b.k('px', tD, tx, 'linear');
    b.k('pz', tL, p0.pz, 'linear'); b.k('pz', tD, tz, 'linear');
  }
  return tD + 0.34;
}

function slip(b, o) {
  const p0 = b.pose0;
  const D0 = o.slide ?? 3.2;
  const dx = Math.sin(p0.ry * D), dz = Math.cos(p0.ry * D);
  b.k('px', 0, p0.px, 'decel'); b.k('pz', 0, p0.pz, 'decel');
  b.k('px', 1.5, p0.px + dx * D0, 'ease'); b.k('pz', 1.5, p0.pz + dz * D0, 'ease');
  // feet fly out
  b.k('pitch', 0, 0, 'out'); b.k('pitch', 0.34, -88, 'ease'); b.k('pitch', 0.58, -90, 'ease');
  b.k('pitch', 1.62, -90, 'ease'); b.k('pitch', 2.05, 0, 'back');
  b.k('py', 0, 0, 'out'); b.k('py', 0.3, 1.5, 'in'); b.k('py', 0.56, -0.32, 'ease'); b.k('py', 1.62, -0.32, 'ease'); b.k('py', 2.05, 0, 'ease');
  b.k('armLx', 0, 0, 'ease'); b.k('armRx', 0, 0, 'ease');
  b.k('armLx', 0.12, 160, 'out'); b.k('armRx', 0.12, 160, 'out');
  b.k('armLz', 0.12, 45, 'out'); b.k('armRz', 0.12, 45, 'out');
  b.k('armLx', 0.34, 130, 'ease'); b.k('armRx', 0.34, 70, 'ease');
  b.k('armLz', 0.6, 70, 'ease'); b.k('armRz', 0.6, 70, 'ease');
  b.k('armLz', 1.62, 70, 'ease');
  b.k('legLx', 0.1, 50, 'out'); b.k('legRx', 0.1, -25, 'out');
  for (let i = 0; i < 4; i++) { b.k('legLx', 0.7 + i * 0.22, i % 2 ? 40 : 75, 'ease'); b.k('legRx', 0.7 + i * 0.22, i % 2 ? 80 : 35, 'ease'); }
  b.k('legLx', 1.62, 50, 'ease'); b.k('legRx', 1.62, 50, 'ease');
  b.k('bulge', 0.05, 0, 'ease'); b.k('bulge', 0.12, 1, 'back'); b.k('bulge', 0.55, 0.8, 'ease'); b.k('bulge', 1.0, 0, 'ease');
  b.k('mouth', 0.1, 1, 'ease'); b.k('mouth', 0.6, 0.3, 'ease'); b.k('mouth', 1.62, 0.2, 'ease');
  b.k('stretch', 0, 0, 'ease'); b.k('stretch', 0.3, 0.3, 'ease'); b.k('stretch', 0.58, -0.5, 'out');
  b.k('stretch', 0.8, 0.1, 'ease'); b.k('stretch', 1.0, 0, 'ease');
  b.k('stretch', 1.62, 0, 'ease'); b.k('stretch', 1.85, -0.3, 'out'); b.k('stretch', 2.2, 0, 'elastic');
  b.k('dizzy', 0.9, 0, 'ease'); b.k('dizzy', 1.0, 1, 'ease'); b.k('dizzy', 1.62, 1, 'ease'); b.k('dizzy', 1.9, 0, 'ease');
  b.k('lookY', 0.55, 0, 'ease'); b.k('lookY', 0.7, -0.7, 'ease'); b.k('lookY', 1.62, -0.7, 'ease'); b.k('lookY', 2.0, 0, 'ease');
  b.k('smear', 0, 0, 'ease');
  b.k('lean', 0, 0, 'ease');
  return 2.35;
}

function bonk(b, o) {
  const d = o.dur || 1.7;
  b.k('stretch', 0, -0.58, 'out'); b.k('stretch', 0.16, 0.3, 'ease'); b.k('stretch', 0.32, -0.14, 'ease'); b.k('stretch', 0.5, 0.07, 'ease'); b.k('stretch', 0.7, 0, 'ease');
  b.k('mouth', 0, 1, 'ease'); b.k('mouth', 0.5, 0.3, 'ease'); b.k('mouth', d - 0.4, 0.1, 'ease');
  b.k('bulge', 0, 1, 'ease'); b.k('bulge', 0.4, 0.2, 'ease'); b.k('bulge', d, 0, 'ease');
  b.k('dizzy', 0, 0, 'ease'); b.k('dizzy', 0.25, 1, 'ease'); b.k('dizzy', d - 0.35, 1, 'ease'); b.k('dizzy', d, 0, 'ease');
  let s = 1;
  for (let t = 0.0; t < d - 0.4; t += 0.16) { b.k('headRz', t, s * 16 * Math.max(0.25, 1 - t / d), 'ease'); s = -s; }
  for (let t = 0.3; t < d - 0.3; t += 0.2) { b.k('lookX', t, s * 0.8, 'ease'); b.k('lookY', t, -s * 0.5, 'ease'); s = -s; }
  b.k('armLz', 0, 55, 'out'); b.k('armRz', 0, 55, 'out'); b.k('armLz', 0.6, 25, 'ease'); b.k('armRz', 0.6, 25, 'ease');
  b.k('earL', 0, 40, 'out'); b.k('earR', 0, 40, 'out'); b.k('earL', 0.7, 0, 'ease'); b.k('earR', 0.7, 0, 'ease');
  b.k('py', 0, 0, 'ease');
  return d;
}

function take(b, o) {
  const d = o.dur || 1.3;
  b.k('stretch', 0, 0, 'ease'); b.k('stretch', 0.18, -0.36, 'back');
  b.k('stretch', 0.27, 0.62, 'ease');
  for (let i = 0, t = 0.33; t < d - 0.4; t += 0.06, i++) b.k('stretch', t, i % 2 ? 0.5 : 0.58, 'linear');
  b.k('stretch', d - 0.28, 0.5, 'ease'); b.k('stretch', d, 0, 'ease');
  b.k('lean', 0.18, -12, 'out'); b.k('lean', 0.27, 7, 'ease'); b.k('lean', d, 0, 'ease');
  b.k('bulge', 0.18, 0, 'ease'); b.k('bulge', 0.27, 1, 'back'); b.k('bulge', d - 0.3, 1, 'ease'); b.k('bulge', d, 0, 'ease');
  b.k('mouth', 0.2, 0, 'ease'); b.k('mouth', 0.27, 1, 'ease'); b.k('mouth', d - 0.3, 0.9, 'ease'); b.k('mouth', d, 0, 'ease');
  b.k('armLz', 0.18, 0, 'ease'); b.k('armRz', 0.18, 0, 'ease'); b.k('armLz', 0.27, 62, 'back'); b.k('armRz', 0.27, 62, 'back'); b.k('armLz', d - 0.3, 62, 'ease'); b.k('armRz', d - 0.3, 62, 'ease');
  b.k('py', 0.18, 0, 'out'); b.k('py', 0.32, 0.55, 'in'); b.k('py', 0.5, 0, 'ease');
  b.k('earL', 0.27, -35, 'out'); b.k('earR', 0.27, -35, 'out'); b.k('earL', d, 0, 'ease'); b.k('earR', d, 0, 'ease');
  b.k('tailUp', 0.27, 80, 'out'); b.k('tailUp', d, 0, 'ease');
  return d;
}

function wave(b, o) {
  const d = o.dur || 1.6;
  b.k('armRz', 0, 0, 'ease'); b.k('armRz', 0.22, 140, 'out');
  for (let i = 0, t = 0.38; t < d - 0.25; t += 0.17, i++) b.k('armRz', t, i % 2 ? 130 : 172, 'ease');
  b.k('armRz', d - 0.2, 140, 'ease'); b.k('armRz', d, 0, 'ease');
  b.k('headRz', 0.2, 9, 'ease'); b.k('headRz', d - 0.2, 9, 'ease'); b.k('headRz', d, 0, 'ease');
  b.k('mouth', 0.2, 0.4, 'ease'); b.k('mouth', d - 0.2, 0.4, 'ease'); b.k('mouth', d, 0, 'ease');
  b.k('stretch', 0, 0, 'ease'); b.k('stretch', d / 2, 0.05, 'ease'); b.k('stretch', d, 0, 'ease');
  return d;
}

function laugh(b, o) {
  const d = o.dur || 1.6;
  b.k('lean', 0, 0, 'ease'); b.k('lean', 0.15, -14, 'out'); b.k('lean', d - 0.2, -14, 'ease'); b.k('lean', d, 0, 'ease');
  b.k('headRx', 0.15, -24, 'out'); b.k('headRx', d - 0.2, -24, 'ease'); b.k('headRx', d, 0, 'ease');
  b.k('mouth', 0.1, 1, 'ease'); b.k('mouth', d - 0.2, 1, 'ease'); b.k('mouth', d, 0, 'ease');
  b.k('blink', 0.1, 0.75, 'ease'); b.k('blink', d - 0.2, 0.75, 'ease'); b.k('blink', d, 0, 'ease');
  for (let i = 0, t = 0.15; t < d - 0.2; t += 0.12, i++) { b.k('stretch', t, i % 2 ? -0.1 : 0.12, 'linear'); b.k('mouth', t, i % 2 ? 0.7 : 1, 'linear'); }
  b.k('stretch', d, 0, 'ease');
  b.k('armLx', 0.15, 55, 'out'); b.k('armRx', 0.15, 55, 'out'); b.k('armLz', 0.15, 20, 'out'); b.k('armRz', 0.15, 20, 'out');
  b.k('armLx', d - 0.2, 55, 'ease'); b.k('armRx', d - 0.2, 55, 'ease'); b.k('armLz', d - 0.2, 20, 'ease'); b.k('armRz', d - 0.2, 20, 'ease');
  for (let i = 0, t = 0.2; t < d - 0.2; t += 0.2, i++) b.k('tail', t, i % 2 ? -25 : 25, 'ease');
  return d;
}

function spin(b, o) {
  const d = o.dur || 0.9, turns = o.turns ?? 2;
  const cur = b.pose0.ry;
  b.k('ry', 0, cur, 'ease'); b.k('ry', 0.14, cur - 28, 'out'); b.k('ry', d, cur + 360 * turns, 'ease');
  b.k('stretch', 0, 0, 'ease'); b.k('stretch', 0.14, -0.28, 'out'); b.k('stretch', 0.24, 0.35, 'out'); b.k('stretch', d - 0.12, 0.2, 'ease'); b.k('stretch', d, -0.2, 'out');
  b.k('armLz', 0.24, 85, 'out'); b.k('armRz', 0.24, 85, 'out'); b.k('armLz', d - 0.1, 85, 'ease'); b.k('armRz', d - 0.1, 85, 'ease');
  b.k('mouth', 0.2, 0.7, 'ease'); b.k('mouth', d - 0.1, 0.7, 'ease');
  b.k('py', 0.2, 0, 'out'); b.k('py', 0.4, 0.5, 'ease'); b.k('py', d - 0.12, 0.5, 'ease'); b.k('py', d, 0, 'in');
  return d + 0.3;
}

function face(b, o) {
  const p0 = b.pose0;
  const [tx, tz] = o.to || [p0.px, p0.pz + 1];
  turnTo(b, tx - p0.px, tz - p0.pz, 0, o.dur || 0.22);
  return (o.dur || 0.22) + 0.05;
}

export const MOTIONS = {
  idle:  { label: 'Idle', fn: idle },
  walk:  { label: 'Walk to…', target: true, fn: walk },
  sneak: { label: 'Sneak to…', target: true, fn: sneak },
  run:   { label: 'Run to…', target: true, fn: run },
  jump:  { label: 'Jump', fn: jump },
  jumpTo: { label: 'Jump to…', target: true, fn: jump },
  slip:  { label: 'Slip & pratfall', fn: slip },
  bonk:  { label: 'Bonk! (dizzy)', fn: bonk },
  take:  { label: 'Surprise take', fn: take },
  wave:  { label: 'Wave', fn: wave },
  laugh: { label: 'Laugh', fn: laugh },
  spin:  { label: 'Spin', fn: spin },
  face:  { label: 'Turn to face…', target: true, fn: face },
};

// ---------------------------------------------------------------- props
function pMove(b, o) {
  const p0 = b.pose0;
  const [tx, tz] = o.to || [p0.px, p0.pz];
  const dist = Math.hypot(tx - p0.px, tz - p0.pz);
  const d = o.dur || Math.max(0.3, dist / (o.speed || 5));
  b.k('px', 0, p0.px, o.ease || 'ease'); b.k('px', d, tx, 'ease');
  b.k('pz', 0, p0.pz, o.ease || 'ease'); b.k('pz', d, tz, 'ease');
  return d;
}

function pDrop(b, o) {
  const d = o.dur || 0.45, from = o.from ?? 7, land = o.land ?? 0;
  b.k('py', 0, from, 'accel'); b.k('py', d, land, 'ease');
  b.k('sy', 0, 1.15, 'ease'); b.k('sy', d - 0.02, 1.15, 'ease'); b.k('sy', d, 0.55, 'out'); b.k('sy', d + 0.25, 1, 'elastic');
  return d;
}

function pBounce(b, o) {
  const n = o.n ?? 3, h0 = o.height ?? 2.6, [tx, tz] = o.to || [b.pose0.px, b.pose0.pz];
  let t = 0, h = h0;
  const p0 = b.pose0;
  const total = Array.from({ length: n }, (_, i) => 0.55 * Math.pow(0.7, i)).reduce((a, c) => a + c, 0);
  b.k('px', 0, p0.px, 'linear'); b.k('px', total, tx, 'linear'); b.k('pz', 0, p0.pz, 'linear'); b.k('pz', total, tz, 'linear');
  for (let i = 0; i < n; i++) {
    const dt = 0.55 * Math.pow(0.7, i);
    b.k('py', t, 0, 'out'); b.k('py', t + dt / 2, h, 'in');
    b.k('sy', t, 0.6, 'out'); b.k('sy', t + 0.1, 1.1, 'ease'); b.k('sy', t + dt / 2, 1, 'ease');
    t += dt; h *= 0.5;
  }
  b.k('py', t, 0, 'ease'); b.k('sy', t, 0.7, 'out'); b.k('sy', t + 0.2, 1, 'ease');
  return t + 0.25;
}

function pSpin(b, o) {
  const d = o.dur || 0.8, cur = b.pose0.ry;
  b.k('ry', 0, cur, 'ease'); b.k('ry', d, cur + 360 * (o.turns ?? 2), 'ease');
  return d;
}

function pShake(b, o) {
  const d = o.dur || 0.6, p = b.pose0.rz;
  for (let t = 0, i = 0; t < d; t += 0.05, i++) b.k('rz', t, p + (i % 2 ? -1 : 1) * 9 * (1 - t / d), 'linear');
  b.k('rz', d, p, 'ease');
  return d;
}

function pPop(b, o) {
  const d = o.dur || 1.0;
  if (b.t0 > 0.002) {
    const ks = getKeys(b.project, b.id, 's');
    if (!ks || ks[0].t > 0.002) setKey(b.project, b.id, 's', 0, 0, 'hold');
  }
  b.k('s', 0, 0, 'back'); b.k('s', 0.14, 1.15, 'ease'); b.k('s', 0.28, 1, 'ease'); b.k('s', d - 0.15, 1, 'in'); b.k('s', d, 0, 'ease');
  b.k('rz', 0, -10, 'ease'); b.k('rz', 0.2, 6, 'ease'); b.k('rz', d - 0.1, 4, 'ease');
  b.k('py', 0, b.pose0.py, 'ease'); b.k('py', d, b.pose0.py + 0.6, 'out');
  return d;
}

export const PROP_MOTIONS = {
  move:   { label: 'Slide to…', target: true, fn: pMove },
  drop:   { label: 'Drop from above', fn: pDrop },
  bounce: { label: 'Bounce', fn: pBounce },
  spin:   { label: 'Spin', fn: pSpin },
  shake:  { label: 'Shake', fn: pShake },
  pop:    { label: 'Pop in / out', fn: pPop },
};

export function applyMotion(project, id, kind, name, t0, opts = {}) {
  const ob = project.objects.find((x) => x.id === id);
  if (ob && ob.avatar) return applyActorMotion(project, id, name, t0, opts);
  const reg = kind === 'critter' ? MOTIONS : PROP_MOTIONS;
  const m = reg[name];
  if (!m) throw new Error(`Unknown motion "${name}" for ${kind}`);
  const b = new MB(project, id, kind, t0);
  const dur = m.fn(b, opts) || b.dur;
  return t0 + b.commit(dur);
}

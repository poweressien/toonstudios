// Two-person fight moves. One command drives BOTH people so the blow lands: the attacker closes to arm's length, the fist is aimed at the
// victim's head bone, and the victim reacts on the same frame.
//   {"who":"a","do":"punch","target":"b","t":2}                      (b goes down and gets up; "result":"stagger" keeps him standing)
//   {"who":"a","do":"tackle","target":"b","t":2}                     (a runs in and both fall together)
import { setKey, evalPose, getKeys, removeKeysInRange } from './anim.js';
import { locomotion, dropClipsBetween, backToIdle, clipInfo } from './amotions.js';
import { findObject } from './model.js';

const REACH = 1.2;          // world units between the two bodies when a straight punch lands
const D = Math.PI / 180;

const holdAt = (p, id, t) => {            // cancel any travel after t and stay where the body is at t
  const q = evalPose(p, id, 'critter', t);
  for (const [ch, v] of [['px', q.px], ['pz', q.pz]]) { removeKeysInRange(getKeys(p, id, ch, true), t - 1e-4, 1e9); setKey(p, id, ch, t, v, 'linear'); }
  return q;
};
const faceTo = (p, id, t, dur, dx, dz) => {
  const cur = evalPose(p, id, 'critter', t).ry || 0, want = Math.atan2(dx, dz) / D, d = ((((want - cur) % 360) + 540) % 360) - 180;
  setKey(p, id, 'ry', t, cur, 'linear'); setKey(p, id, 'ry', t + dur, cur + d, 'ease');
};
const slide = (p, id, t0, t1, dx, dz) => {
  const q = holdAt(p, id, t0);
  setKey(p, id, 'px', t1, q.px + dx, 'out'); setKey(p, id, 'pz', t1, q.pz + dz, 'out');
};
const face = (p, id, t, dur, mood) => { const l = (p.speech || (p.speech = {}))[id] || (p.speech[id] = []); l.push({ t, text: '', dur, mood }); l.sort((a, b) => a.t - b.t); };

export function fight(p, o, cmd, t, warnings) {
  const v = findObject(p, cmd.target);
  if (!v || !v.avatar) { warnings.push(`t=${t}: ${cmd.do} needs "target": the id of another person`); return t; }
  const push = (rec) => (p.ragdolls = p.ragdolls || []).push(rec);
  const sfx = (at, id, vol) => (p.audio = p.audio || []).push({ t: +at.toFixed(3), id, vol });
  const a0 = evalPose(p, o.id, 'critter', t), b0 = evalPose(p, v.id, 'critter', t);
  let dx = b0.px - a0.px, dz = b0.pz - a0.pz; const dist = Math.hypot(dx, dz) || 1; dx /= dist; dz /= dist;

  if (cmd.do === 'tackle') {
    const clip = cmd.clip || (clipInfo('cmu_run_run_09_01') ? 'cmu_run_run_09_01' : 'run_neutral_01');
    const end = locomotion(p, o.id, t, { to: [b0.px + dx * 1.5, b0.pz + dz * 1.5], footsteps: cmd.footsteps, speed: cmd.speed, avoid: false }, { clip });
    let tc = null;                                   // the frame the two bodies meet
    for (let s = t; s <= end; s += 1 / 48) { const q = evalPose(p, o.id, 'critter', s); if (Math.hypot(b0.px - q.px, b0.pz - q.pz) <= 1.05) { tc = s; break; } }
    if (tc === null) { warnings.push(`t=${t}: tackle: "${o.id}" never reaches "${v.id}" (something is in the way)`); return end; }
    holdAt(p, o.id, tc); holdAt(p, v.id, tc);
    dropClipsBetween(p, o.id, tc, 1e9); backToIdle(p, o.id, tc, 0.15);
    const force = cmd.force ?? 4.2;
    push({ who: v.id, t: tc, dur: cmd.dur ?? 2.6, push: [dx, dz], force, recover: cmd.recover ?? true });
    push({ who: o.id, t: tc, dur: cmd.dur ?? 2.6, push: [dx, dz], force: force * 0.85, recover: cmd.recover ?? true });
    face(p, v.id, tc, 1.5, 'surprised'); face(p, o.id, t, tc - t, 'angry');
    sfx(tc, cmd.hitSound || 'oc-punch-heavy', 0.9); sfx(tc + 0.45, 'body-fall', 0.9);
    setKey(p, 'camera', 'shake', tc, 0.6, 'out'); setKey(p, 'camera', 'shake', tc + 0.5, 0, 'ease');
    return tc + (cmd.dur ?? 2.6) + 0.8;
  }

  // punch: step in to arm's length first
  let ts = t;
  const near = REACH - 0.2;          // walk right up to striking distance, so nobody has to glide in afterwards
  if (dist > near + 0.15) ts = locomotion(p, o.id, t, { to: [b0.px - dx * near, b0.pz - dz * near], footsteps: cmd.footsteps, avoid: false }, { clip: 'walk_fast_01' });
  faceTo(p, o.id, ts, 0.2, dx, dz); if (cmd.blind !== true) faceTo(p, v.id, ts, 0.25, -dx, -dz);
  const wind = 0.28, tc = ts + wind + 0.13;
  const hand = cmd.hand === 'l' || cmd.hand === 'left' ? 'l' : 'r', other = hand === 'r' ? 'l' : 'r';
  const ik = (at, side, dur, target) => (p.iks = p.iks || []).push({ who: o.id, t: at, dur, hand: side, target, hold: null, w: 1 });
  const chin = (x) => ({ id: o.id, bone: 'head', off: [x, -0.14, 0.22] });
  ik(ts, other, 0.25, chin(other === 'l' ? 0.1 : -0.1));                              // guard hand stays up
  ik(ts, hand, wind, chin(hand === 'r' ? -0.22 : 0.22));                              // wind up
  ik(ts + wind, hand, 0.13, { id: v.id, bone: 'head', off: [0, -0.04, 0] });          // strike
  ik(tc + 0.1, hand, 0.3, null); ik(tc + 0.45, other, 0.35, null);
  const now = evalPose(p, o.id, 'critter', ts + wind), gap = Math.hypot(b0.px - now.px, b0.pz - now.pz);
  if (gap > near + 0.15) slide(p, o.id, ts + wind, tc, dx * (gap - near), dz * (gap - near));                  // only lunge if still short
  (p.fists = p.fists || []).push({ who: o.id, hand, t: ts, end: tc + 0.45 }, { who: o.id, hand: other, t: ts, end: tc + 0.7 });
  face(p, o.id, ts, 1.2, 'angry'); face(p, v.id, tc, 1.6, 'sad');
  sfx(tc, cmd.hitSound || 'oc-punch-regular', 0.95);
  setKey(p, 'camera', 'shake', tc, 0.8, 'out'); setKey(p, 'camera', 'shake', tc + 0.4, 0, 'ease'); (p.fx = p.fx || []).push({ type: 'impactframe', t: tc, dur: 0.12 }); sfx(tc, 'kn-impactpunch-heavy', 1);
  if (cmd.result === 'stagger') {
    (p.flinches = p.flinches || []).push({ who: v.id, t: tc });
    slide(p, v.id, tc, tc + 0.45, dx * 1.1, dz * 1.1);
    return tc + 0.9;
  }
  push({ who: v.id, t: tc, dur: cmd.dur ?? 2.4, push: [dx, dz], force: cmd.force ?? 2.8, recover: cmd.recover ?? true });
  sfx(tc + 0.5, 'body-fall', 0.8);
  return tc + 0.9;
}

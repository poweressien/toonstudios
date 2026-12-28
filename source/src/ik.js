// Head look-at and arm reach (two-bone IK) for realistic actors. Pure functions of time: project.looks / project.iks.
// look:  {who, t, dur, target:<id>|[x,y,z]|null, w}     reach: {who, t, dur, hand:'r'|'l', target:<id>|[x,y,z]|null, w}
import * as THREE from 'three';
import { evalPose } from './anim.js';
import { findObject } from './model.js';
import { bindTargetPos, seatFeet } from './bind.js';
import { findBone } from './bodies.js';

const ACTOR_H = 1.75;                       // keep in step with actor.js ACTOR_SCALE
export const bonesOf = (model) => {
  if (model.__ik) return model.__ik;
  // names look like "Bip01 R UpperArm" or "bip01_r_upperarm": normalise to lower_snake, then match whole words
  const all = {}; model.traverse((n) => { if (n.isBone) all[n.name.replace(/^(AK|AA_VI)_\d+_/, '').toLowerCase().replace(/[\s.]+/g, '_')] = n; });
  const keys = Object.keys(all);
  const f = (...alts) => { for (const re of alts) { const k = keys.find((x) => re.test(x)); if (k) return all[k]; } return null; };
  const arm = (s) => ({ u: f(new RegExp(`(^|_)${s}_upperarm$`)), f: f(new RegExp(`(^|_)${s}_forearm$`)), h: f(new RegExp(`(^|_)${s}_hand$`)) });
  const b = {
    head: f(/(^|_)head$/), neck: f(/(^|_)neck$/), sp1: f(/(^|_)spine1$/), sp2: f(/(^|_)spine2$/),
    r: arm('r'), l: arm('l'),
    footL: f(/(^|_)l_foot$/), toeL: f(/(^|_)l_toe0?$/), footR: f(/(^|_)r_foot$/), toeR: f(/(^|_)r_toe0?$/),
    pelvis: f(/(^|_)pelvis$/), spine: f(/(^|_)spine$/),
    legL: { t: f(/(^|_)l_thigh$/), c: f(/(^|_)l_calf$/), f: f(/(^|_)l_foot$/), toe: f(/(^|_)l_toe0?$/) },
    legR: { t: f(/(^|_)r_thigh$/), c: f(/(^|_)r_calf$/), f: f(/(^|_)r_foot$/), toe: f(/(^|_)r_toe0?$/) },
  };
  model.__ik = b; return b;
};

// state of a look/reach channel list at time t -> {target, w}
export function channel(list, time) {
  let w0 = 0, wT = 0, tgt = null, tS = 0, dur = 0.01;
  for (const e of list) {
    if (e.t > time) break;
    const cur = w0 + (wT - w0) * Math.max(0, Math.min(1, (e.t - tS) / dur));
    w0 = cur; if (e.target != null) tgt = e.target; wT = e.target != null ? (e.w ?? 1) : 0; tS = e.t; dur = Math.max(0.01, e.dur ?? 0.4); if (e.dur === 0) w0 = wT;      // "dur":0 = already there
  }
  const w = w0 + (wT - w0) * Math.max(0, Math.min(1, (time - tS) / dur));
  const s = w * w * (3 - 2 * w);
  return { target: tgt, w: s };
}
function targetPos(project, target, time, part) {
  if (target === 'camera') { const c = evalPose(project, 'camera', 'camera', time); return new THREE.Vector3(c.cx, c.cy, c.cz); }
  if (target && typeof target === 'object' && !Array.isArray(target)) return bindTargetPos(project, target, time);   // {id, bone?, off?}
  if (Array.isArray(target)) return new THREE.Vector3(target[0], target[1] ?? 2, target[2] ?? 0);
  const o = findObject(project, target); if (!o) return null;
  const q = evalPose(project, o.id, o.kind, time);
  const h = o.kind === 'critter' ? (part === 'hand' ? 1.9 : 2.75) * (q.scale ?? 1) * (o.avatar ? (/child/.test(o.avatar) ? 0.82 : 1) : 0.4) : 0.6 * (q.s ?? 1);   // children's heads are lower
  return new THREE.Vector3(q.px, (q.py || 0) + h, q.pz);
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _pq = new THREE.Quaternion();
// rotate `bone` by the world-space rotation dq
export function rotateWorld(bone, dq) {
  bone.getWorldQuaternion(_q); _q.premultiply(dq);
  bone.parent.getWorldQuaternion(_pq); bone.quaternion.copy(_pq.invert().multiply(_q));
  bone.updateWorldMatrix(false, true);
}
export function facing(bones, root) {
  const v = new THREE.Vector3();
  if (bones.footL && bones.toeL && bones.footR && bones.toeR) {
    bones.toeL.getWorldPosition(_a); bones.footL.getWorldPosition(_b); bones.toeR.getWorldPosition(_c); bones.footR.getWorldPosition(_d);
    v.set(_a.x - _b.x + _c.x - _d.x, 0, _a.z - _b.z + _c.z - _d.z);
  }
  if (v.lengthSq() < 1e-6) { v.set(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y)); }
  return v.normalize();
}

// Which way does a bone's own frame point when the person faces forward? Measured from the BIND pose (toes show "forward"),
// so it is right for every rig and does not depend on what the current clip is doing with the feet or head.
function aimAxes(model, bones) {
  if (model.__aim !== undefined) return model.__aim;
  model.__aim = null;
  let sk = null; model.traverse((n) => { if (!sk && n.isSkinnedMesh && n.skeleton.bones.includes(bones.head)) sk = n.skeleton; });
  if (!sk) return null;
  const bind = (bone) => { const i = sk.bones.indexOf(bone); if (i < 0) return null; const m = sk.boneInverses[i].clone().invert(), p = new THREE.Vector3(), q = new THREE.Quaternion(); m.decompose(p, q, new THREE.Vector3()); return { p, q }; };
  const fl = bind(bones.footL), tl = bind(bones.toeL), fr = bind(bones.footR), tr = bind(bones.toeR), head = bind(bones.head), pelvis = bind(bones.pelvis);
  if (!fl || !tl || !fr || !tr || !head || !pelvis) return null;
  const up = head.p.clone().sub(pelvis.p).normalize();
  const fwd = tl.p.clone().sub(fl.p).add(tr.p.clone().sub(fr.p)); fwd.addScaledVector(up, -fwd.dot(up)).normalize();
  if (fwd.lengthSq() < 0.5) return null;
  const local = (bone) => { const b = bone && bind(bone); return b ? fwd.clone().applyQuaternion(b.q.invert()) : null; };
  model.__aim = { head: local(bones.head), chest: local(bones.sp2 || bones.sp1) };
  return model.__aim;
}
const _hq = new THREE.Quaternion();
const boneDir = (bone, axis) => axis.clone().applyQuaternion(bone.getWorldQuaternion(_hq)).normalize();

// drivers keep their eyes mostly on the road unless the scene says where to look ("act": false on the seat turns it off)
function roadTarget(project, id, time) {
  const e = (project.seats || []).filter((x) => x.who === id && x.t <= time && (x.t1 == null || time < x.t1)).pop();
  if (!e || e.seat !== 'driver' || e.act === false) return null;
  return { id: e.car, off: [e.pos[0], e.pos[1] + 1.05, e.pos[2] + 14] };
}

export function applyLook(model, root, project, id, time) {
  const list = project.looks ? project.looks.filter((e) => e.who === id) : [];
  const ch = list.length ? channel(list, time) : { target: null, w: 0 };
  const road = roadTarget(project, id, time);
  if (!road && (ch.w < 0.002 || ch.target == null)) return;
  const bones = bonesOf(model); if (!bones.head || !bones.head.parent) return;
  const aim = aimAxes(model, bones); if (!aim || !aim.head) return;
  root.updateMatrixWorld(true);
  const fw = aim.chest && (bones.sp2 || bones.sp1) ? boneDir(bones.sp2 || bones.sp1, aim.chest) : new THREE.Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
  const bodyYaw = Math.atan2(fw.x, fw.z);
  const turn = (target, w) => {
    const tp = targetPos(project, target, time, 'head'); if (!tp || w < 0.002) return;
    bones.head.getWorldPosition(_a);
    const dir = _b.copy(tp).sub(_a); if (dir.lengthSq() < 1e-6) return; dir.normalize();
    let yaw = Math.atan2(dir.x, dir.z) - bodyYaw; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const y = bodyYaw + Math.max(-1.25, Math.min(1.25, yaw)), pitch = Math.max(-0.55, Math.min(0.55, Math.asin(Math.max(-1, Math.min(1, dir.y)))));
    const want = new THREE.Vector3(Math.sin(y) * Math.cos(pitch), Math.sin(pitch), Math.cos(y) * Math.cos(pitch));
    const step = (bone, k) => { const q = new THREE.Quaternion().setFromUnitVectors(boneDir(bones.head, aim.head), want); rotateWorld(bone, new THREE.Quaternion().slerp(q, k)); };
    if (bones.neck && bones.neck.parent) { step(bones.neck, 0.45 * w); step(bones.head, w < 1 ? w * 0.9 : 1); } else step(bones.head, w);
  };
  if (road) turn(road, 0.7 * (1 - ch.w));            // eyes on the road...
  if (ch.target != null) turn(ch.target, ch.w);      // ...until the scene asks for something else
}

// two-bone arm IK: pull the hand of chain `ch` toward world point p with weight w
function reachArm(root, ch, p, w) {
  root.updateMatrixWorld(true);
  const A = ch.u.getWorldPosition(new THREE.Vector3()), B = ch.f.getWorldPosition(new THREE.Vector3()), C = ch.h.getWorldPosition(new THREE.Vector3());
  const goal = C.clone().lerp(p, w);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  const toGoal = goal.clone().sub(A); let d = toGoal.length(); if (d < 1e-5) return;
  const u = toGoal.clone().divideScalar(d); d = Math.min(Math.max(d, Math.abs(l1 - l2) + 0.05), (l1 + l2) * 0.93);   // never lock the elbow straight
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let pole = B.clone().sub(A); pole.addScaledVector(u, -pole.dot(u)); if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0); pole.normalize();
  const B2 = A.clone().addScaledVector(u, x).addScaledVector(pole, hgt);
  const q1 = new THREE.Quaternion().setFromUnitVectors(B.clone().sub(A).normalize(), B2.clone().sub(A).normalize());
  rotateWorld(ch.u, q1);
  ch.f.getWorldPosition(_a); ch.h.getWorldPosition(_b);                    // forearm/hand after the shoulder moved
  const goalE = A.clone().add(u.clone().multiplyScalar(d));
  const q2 = new THREE.Quaternion().setFromUnitVectors(_b.clone().sub(_a).normalize(), goalE.clone().sub(_a).normalize());
  rotateWorld(ch.f, q2);
}

export function applyReach(model, root, project, id, time) {
  const all = project.iks && project.iks.filter((e) => e.who === id); if (!all || !all.length) return;
  const bones = bonesOf(model);
  for (const side of ['r', 'l']) {
    const list = all.filter((e) => e.hand === side); if (!list.length) continue;
    const { target, w } = channel(list, time); if (w < 0.002 || target == null) continue;
    const ch = bones[side]; if (!ch.u || !ch.f || !ch.h) continue;
    const p = targetPos(project, target, time, 'hand'); if (!p) continue;
    root.updateMatrixWorld(true);
    // turn the upper body toward the target first (people do not reach with the arm alone)
    const onSelf = target && typeof target === 'object' && !Array.isArray(target) && target.id === id;     // pocket / ear / own body: no need to turn
    if (bones.sp1 && bones.sp2 && !onSelf) {
      ch.u.getWorldPosition(_a); const fw0 = facing(bones, root);
      let yaw = Math.atan2(p.x - _a.x, p.z - _a.z) - Math.atan2(fw0.x, fw0.z); yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      const tw = Math.max(-0.9, Math.min(0.9, yaw)) * w * 0.8, dq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tw * 0.5);
      if (Math.abs(tw) > 0.01) { rotateWorld(bones.sp1, dq); rotateWorld(bones.sp2, dq); }
    }
    reachArm(root, ch, p, w);
  }
}

// CARRY POSE: an arm holding something that hangs from the hand (a briefcase) does not pump like a free arm.
// It hangs beside the hip and only sways a little, in proportion to how fast the person walks. The other arm keeps its mocap swing.
const CARRY = { r: [-0.27, -0.2, 0], l: [0.27, -0.2, 0] };           // hand rest point from the pelvis, metres in the actor's frame (x = actor's left)
export function applyCarry(model, root, project, id, time, free = 1) {
  const list = project.attach; if (!list || !list.length || free <= 0.001) return;
  const bones = bonesOf(model), pel = findBone(model, 'pelvis'); if (!pel) return;
  const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const by = {}; for (const e of list) (by[e.who] || (by[e.who] = [])).push(e);
  for (const who of Object.keys(by)) {
    const arr = by[who]; let i = -1;
    for (let k = 0; k < arr.length; k++) if (arr[k].t <= time + 1e-6 && arr[k].to === id) i = k;
    if (i < 0) continue;
    const e = arr[i], next = arr[i + 1], end = next ? next.t : Infinity;
    const carries = e.carry != null ? !!e.carry : (e.anchor === 'top' && e.mode !== 'bone');
    const side = /^l/i.test(e.bone || 'rhand') ? 'l' : 'r';
    const ch = bones[side]; if (!carries || !ch.u || !ch.f || !ch.h) continue;
    const w = sm((time - e.t) / 0.4) * (time < end ? 1 : 1 - sm((time - end) / 0.3)) * free; if (w < 0.002) continue;
    // walking speed (units/s) from the actor's own motion, so a standing person holds still and a walker sways
    const q0 = evalPose(project, id, 'critter', Math.max(0, time - 0.06)), q1 = evalPose(project, id, 'critter', time + 0.06);
    const sp = Math.hypot(q1.px - q0.px, q1.pz - q0.pz) / 0.12, k = Math.min(1, sp / 2.1);
    const swing = 0.06 * k * Math.sin(time * Math.PI * 2 * 0.95 * Math.max(0.4, k) + (side === 'r' ? 0 : Math.PI));
    const rest = CARRY[side], sc = root.scale.x, yaw = root.rotation.y;
    root.updateMatrixWorld(true);
    pel.getWorldPosition(_a);
    const c = Math.cos(yaw), s = Math.sin(yaw), lx = rest[0] * sc, lz = (rest[2] + swing) * sc;
    const goal = new THREE.Vector3(_a.x + lx * c + lz * s, _a.y + rest[1] * sc, _a.z - lx * s + lz * c);
    reachArm(root, ch, goal, w);
  }
}

// SEATED LEGS: put the feet on the footwell / pedals so legs bend like a driver's instead of hanging through the floor.
export function applySeatLegs(model, root, project, o, time) {
  const f = seatFeet(project, o, time); if (!f || f.w < 0.01) return;
  for (const side of ['r', 'l']) {
    const ch = { u: findBone(model, side + ' thigh'), f: findBone(model, side + ' calf'), h: findBone(model, side + ' foot') };
    if (!ch.u || !ch.f || !ch.h) continue;
    reachArm(root, ch, f[side], Math.min(1, f.w * 1.2));
  }
}

// Generic two-bone solver: bend `upper`/`lower` so `end` reaches `goal`. pole = direction the middle joint should bulge toward (optional).
export function twoBone(upper, lower, end, goal, pole, maxFrac = 0.93, minGap = 0.05) {
  const A = upper.getWorldPosition(new THREE.Vector3()), B = lower.getWorldPosition(new THREE.Vector3()), C = end.getWorldPosition(new THREE.Vector3());
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  const toGoal = goal.clone().sub(A); let d = toGoal.length(); if (d < 1e-5) return;
  const u = toGoal.clone().divideScalar(d); d = Math.min(Math.max(d, Math.abs(l1 - l2) + minGap), (l1 + l2) * maxFrac);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let pl = pole ? pole.clone() : B.clone().sub(A); pl.addScaledVector(u, -pl.dot(u));
  if (pl.lengthSq() < 1e-8) { pl = B.clone().sub(A); pl.addScaledVector(u, -pl.dot(u)); }
  if (pl.lengthSq() < 1e-8) pl.set(0, -1, 0); pl.normalize();
  const B2 = A.clone().addScaledVector(u, x).addScaledVector(pl, hgt);
  const q1 = new THREE.Quaternion().setFromUnitVectors(B.clone().sub(A).normalize(), B2.clone().sub(A).normalize());
  rotateWorld(upper, q1);
  const B3 = lower.getWorldPosition(new THREE.Vector3()), C3 = end.getWorldPosition(new THREE.Vector3());
  const goalE = A.clone().add(u.multiplyScalar(d));
  const q2 = new THREE.Quaternion().setFromUnitVectors(C3.sub(B3).normalize(), goalE.sub(B3).normalize());
  rotateWorld(lower, q2);
}

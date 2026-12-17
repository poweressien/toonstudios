// Head look-at and arm reach (two-bone IK) for realistic actors. Pure functions of time: project.looks / project.iks.
// look:  {who, t, dur, target:<id>|[x,y,z]|null, w}     reach: {who, t, dur, hand:'r'|'l', target:<id>|[x,y,z]|null, w}
import * as THREE from 'three';
import { evalPose } from './anim.js';
import { findObject } from './model.js';

const ACTOR_H = 1.75;                       // keep in step with actor.js ACTOR_SCALE
const bonesOf = (model) => {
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
  };
  model.__ik = b; return b;
};

// state of a look/reach channel list at time t -> {target, w}
function channel(list, time) {
  let w0 = 0, wT = 0, tgt = null, tS = 0, dur = 0.01;
  for (const e of list) {
    if (e.t > time) break;
    const cur = w0 + (wT - w0) * Math.max(0, Math.min(1, (e.t - tS) / dur));
    w0 = cur; if (e.target != null) tgt = e.target; wT = e.target != null ? (e.w ?? 1) : 0; tS = e.t; dur = Math.max(0.01, e.dur ?? 0.4);
  }
  const w = w0 + (wT - w0) * Math.max(0, Math.min(1, (time - tS) / dur));
  const s = w * w * (3 - 2 * w);
  return { target: tgt, w: s };
}
function targetPos(project, target, time, part) {
  if (Array.isArray(target)) return new THREE.Vector3(target[0], target[1] ?? 2, target[2] ?? 0);
  const o = findObject(project, target); if (!o) return null;
  const q = evalPose(project, o.id, o.kind, time);
  const h = o.kind === 'critter' ? (part === 'hand' ? 1.9 : 2.75) * (q.scale ?? 1) * (o.avatar ? 1 : 0.4) : 0.6 * (q.s ?? 1);
  return new THREE.Vector3(q.px, (q.py || 0) + h, q.pz);
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _pq = new THREE.Quaternion();
// rotate `bone` by the world-space rotation dq
function rotateWorld(bone, dq) {
  bone.getWorldQuaternion(_q); _q.premultiply(dq);
  bone.parent.getWorldQuaternion(_pq); bone.quaternion.copy(_pq.invert().multiply(_q));
  bone.updateWorldMatrix(false, true);
}
function facing(bones, root) {
  const v = new THREE.Vector3();
  if (bones.footL && bones.toeL && bones.footR && bones.toeR) {
    bones.toeL.getWorldPosition(_a); bones.footL.getWorldPosition(_b); bones.toeR.getWorldPosition(_c); bones.footR.getWorldPosition(_d);
    v.set(_a.x - _b.x + _c.x - _d.x, 0, _a.z - _b.z + _c.z - _d.z);
  }
  if (v.lengthSq() < 1e-6) { v.set(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y)); }
  return v.normalize();
}

export function applyLook(model, root, project, id, time) {
  const list = project.looks && project.looks.filter((e) => e.who === id); if (!list || !list.length) return;
  const { target, w } = channel(list, time); if (w < 0.002 || target == null) return;
  const bones = bonesOf(model); if (!bones.head || !bones.head.parent) return;
  const tp = targetPos(project, target, time, 'head'); if (!tp) return;
  root.updateMatrixWorld(true);
  bones.head.getWorldPosition(_a);
  const dir = _b.copy(tp).sub(_a); if (dir.lengthSq() < 1e-6) return; dir.normalize();
  const fw = facing(bones, root);
  let yaw = Math.atan2(dir.x, dir.z) - Math.atan2(fw.x, fw.z);
  yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const pitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
  const cy = Math.max(-1.2, Math.min(1.2, yaw)), cp = Math.max(-0.6, Math.min(0.6, -pitch));
  const right = _c.set(Math.cos(Math.atan2(fw.x, fw.z) + cy), 0, -Math.sin(Math.atan2(fw.x, fw.z) + cy));   // pitch axis after yaw
  const dq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cy * w);
  const dp = new THREE.Quaternion().setFromAxisAngle(right.clone().normalize(), cp * w);
  const total = dp.multiply(dq);
  if (bones.neck && bones.neck.parent) rotateWorld(bones.neck, new THREE.Quaternion().slerp(total, 0.4));
  rotateWorld(bones.head, new THREE.Quaternion().slerp(total, bones.neck ? 0.7 : 1));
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
    if (bones.sp1 && bones.sp2) {
      ch.u.getWorldPosition(_a); const fw0 = facing(bones, root);
      let yaw = Math.atan2(p.x - _a.x, p.z - _a.z) - Math.atan2(fw0.x, fw0.z); yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      const tw = Math.max(-0.9, Math.min(0.9, yaw)) * w * 0.8, dq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tw * 0.5);
      if (Math.abs(tw) > 0.01) { rotateWorld(bones.sp1, dq); rotateWorld(bones.sp2, dq); }
    }
    const A = ch.u.getWorldPosition(new THREE.Vector3()), B = ch.f.getWorldPosition(new THREE.Vector3()), C = ch.h.getWorldPosition(new THREE.Vector3());
    const goal = C.clone().lerp(p, w);
    const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
    const toGoal = goal.clone().sub(A); let d = toGoal.length(); if (d < 1e-5) continue;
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
}

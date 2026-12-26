// Body layer for realistic actors, applied AFTER the animation clip, as a pure function of time:
//  - legs: foot-ground contact + straighter legs (two-bone leg IK, pelvis height adjusted, feet stay planted)
//  - poses: named full-body poses built from IK goals (hands_up, aim, guard, cower, crouch, lie...), blended in and out
//  - carrying: arm positions while holding something (the prop itself is attached by stage.js)
// project.poses  = [{who,t,dur,target:'hands_up'|null,w}]      project.carries = [{who,prop,t,t1,hand,style,blend,off,rot,put}]
import * as THREE from 'three';
import { bonesOf, rotateWorld, facing, twoBone, channel } from './ik.js';

const UP = new THREE.Vector3(0, 1, 0);
const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

// hands: [side-offset (outward +), up, forward] measured from the shoulder in ARM LENGTHS, in the actor's frame
export const POSES = {
  hands_up:   { hands: [0.38, 0.95, 0.35], head: -0.05 },
  surrender:  { hands: [0.30, 0.90, 0.30], head: 0.18, drop: 0.04 },
  aim:        { hands: [-0.05, 0.02, 1.0], spine: 0.0 },
  guard:      { hands: [-0.05, 0.42, 0.62] },
  hands_hips: { hands: [0.52, -0.55, 0.02] },
  arms_crossed: { hands: [-0.42, -0.30, 0.50] },
  cower:      { hands: [-0.05, 0.50, 0.42], spine: 0.55, head: 0.45, drop: 0.30 },
  crouch:     { drop: 0.34, spine: 0.30 },
  bow:        { spine: 0.75, head: 0.1 },
  lie:        { lie: true, hands: [0.45, -0.3, 0.0] },
  stand_tall: { straight: 1 },
  drive:      { hands: [-0.12, -0.32, 0.62] },
};
// where the hands go while holding something
export const CARRY = {
  chest:    { hands: [-0.25, -0.50, 0.62], both: true },
  low:      { hands: [-0.10, -0.80, 0.50], both: true },
  side:     { hands: [0.12, -0.95, 0.10] },
  up:       { hands: [-0.10, -0.25, 0.60] },
  shoulder: { hands: [-0.05, 0.12, 0.05] },
  wheel:    { hands: [-0.12, -0.30, 0.62], both: true },
};

export function poseState(project, id, time) {
  const list = project.poses && project.poses.filter((e) => e.who === id); if (!list || !list.length) return null;
  const { target, w } = channel(list, time); if (w < 0.002 || !target || !POSES[target]) return null;
  return { name: target, spec: POSES[target], w };
}
export function carryState(project, id, time) {
  const list = project.carries && project.carries.filter((e) => e.who === id); if (!list || !list.length) return null;
  let best = null;
  for (const e of list) {
    const bl = e.blend ?? 0.4, a = sm((time - e.t) / bl), b = e.t1 != null ? 1 - sm((time - (e.t1 - 0.05)) / bl) : 1, w = Math.min(a, b);
    if (w > 0.002 && (!best || w > best.w)) best = { e, w, spec: CARRY[e.style || 'chest'] || CARRY.chest };
  }
  return best;
}

const _v = new THREE.Vector3();
function basis(bones, root) {
  const fw = facing(bones, root).clone(), right = new THREE.Vector3().crossVectors(fw, UP).normalize();
  return { fw, right };
}

// ---- legs
// If the clip does not animate the pelvis position, our last offset is still there: take it back off before measuring again.
function restorePelvis(p) {
  const ud = p.userData;
  if (ud.fxLast && ud.fxBase && p.position.distanceToSquared(ud.fxLast) < 1e-10) { p.position.copy(ud.fxBase); p.updateWorldMatrix(false, true); }
  ud.fxLast = null;
}
export function applyLegs(bones, root, strength, dropFrac) {
  const L = bones.legL, R = bones.legR; if (!bones.pelvis || !L.t || !L.c || !L.f || !R.t || !R.c || !R.f) return;
  const s = root.scale.x || 1;
  restorePelvis(bones.pelvis);
  const pel = bones.pelvis.getWorldPosition(new THREE.Vector3());
  if ((pel.y - root.position.y) / s < 0.74 && !dropFrac) return;           // seated / kneeling / lying: clip owns the legs
  const wp = (b) => b.getWorldPosition(new THREE.Vector3());
  const info = [L, R].map((l) => {
    const h = wp(l.t), k = wp(l.c), a = wp(l.f), len = h.distanceTo(k) + k.distanceTo(a);
    const low = Math.min(a.y, l.toe ? wp(l.toe).y : a.y);
    return { l, h, a, len, low };
  });
  const ground = root.position.y + 0.006 * s;                              // lowest point of a foot may touch, not sink
  for (const i of info) { const lift = Math.max(0, ground - i.low); i.goal = i.a.clone(); i.goal.y += lift; }
  // pelvis height: straighten the supporting leg (the lower foot) toward ~98% of its length, or drop for a crouch
  let dy = 0;
  if (dropFrac) dy = -dropFrac * info[0].len;
  else if (strength > 0) {
    const sup = info[0].goal.y <= info[1].goal.y ? info[0] : info[1];
    const hv = sup.h.clone().sub(sup.goal), horiz = Math.hypot(hv.x, hv.z), want = sup.len * 0.985;
    const need = Math.sqrt(Math.max(0, want * want - horiz * horiz)) - hv.y;
    dy = Math.max(0, Math.min(need, sup.len * 0.12)) * strength;
  }
  if (Math.abs(dy) > 1e-5 && bones.pelvis.parent) {
    bones.pelvis.parent.updateWorldMatrix(true, false);
    const np = bones.pelvis.getWorldPosition(new THREE.Vector3()); np.y += dy;
    const ud = bones.pelvis.userData; ud.fxBase = bones.pelvis.position.clone();
    bones.pelvis.position.copy(bones.pelvis.parent.worldToLocal(np)); ud.fxLast = bones.pelvis.position.clone();
    bones.pelvis.updateWorldMatrix(false, true);
  }
  const { fw } = basis(bones, root);
  for (const i of info) {
    const foot = i.l.f, fq = foot.getWorldQuaternion(new THREE.Quaternion());
    { const k = Math.min(1, Math.max(0, i.goal.distanceTo(foot.getWorldPosition(new THREE.Vector3())) / s - 0.002) / 0.05); if (k > 0) { const qt = i.l.t.quaternion.clone(), qc = i.l.c.quaternion.clone(); twoBone(i.l.t, i.l.c, foot, i.goal, fw, 0.985, 0.05); i.l.t.quaternion.slerp(qt, 1 - k); i.l.c.quaternion.slerp(qc, 1 - k); } }
    if (typeof window !== 'undefined' && window.__legdbg) { const fa = foot.getWorldPosition(new THREE.Vector3()); (window.__legdbg.log = window.__legdbg.log || []).push({ goal: i.goal.toArray().map((x) => +x.toFixed(2)), a0: i.a.toArray().map((x) => +x.toFixed(2)), got: fa.toArray().map((x) => +x.toFixed(2)), len: +i.len.toFixed(2), h: i.h.toArray().map((x) => +x.toFixed(2)), dy: +dy.toFixed(3) }); }
    foot.getWorldQuaternion(_q0); rotateWorld(foot, fq.multiply(_q0.invert()));   // keep the foot flat as the clip had it
  }
}
const _q0 = new THREE.Quaternion();

// ---- hands to IK goals relative to the shoulder
function handsTo(bones, root, spec, w) {
  const { fw, right } = basis(bones, root);
  for (const side of ['r', 'l']) {
    const ch = bones[side]; if (!ch.u || !ch.f || !ch.h) continue;
    const sgn = side === 'r' ? 1 : -1;
    const A = ch.u.getWorldPosition(new THREE.Vector3()), B = ch.f.getWorldPosition(new THREE.Vector3()), C = ch.h.getWorldPosition(new THREE.Vector3());
    const arm = A.distanceTo(B) + B.distanceTo(C), h = spec.hands;
    const goal = A.clone().addScaledVector(right, sgn * h[0] * arm).addScaledVector(UP, h[1] * arm).addScaledVector(fw, h[2] * arm);
    const pole = new THREE.Vector3().addScaledVector(UP, -0.7).addScaledVector(right, sgn * 0.7);
    twoBone(ch.u, ch.f, ch.h, C.clone().lerp(goal, w), pole, 0.97, 0.08);
  }
}

export function applyPose(bones, root, ps) {
  const { spec, w } = ps, { right } = basis(bones, root);
  if (spec.spine && bones.sp1) { const q = new THREE.Quaternion().setFromAxisAngle(right, spec.spine * w * 0.5); rotateWorld(bones.sp1, q); if (bones.sp2) rotateWorld(bones.sp2, q); }
  if (spec.head && bones.head) rotateWorld(bones.head, new THREE.Quaternion().setFromAxisAngle(right, spec.head * w));
  if (spec.hands) handsTo(bones, root, spec, w);
}
export function applyCarryArms(bones, root, cs) {
  const bothHands = cs.spec.both || cs.e.hand === 'both';
  const sub = { hands: cs.spec.hands };
  if (bothHands) { handsTo(bones, root, sub, cs.w); return; }
  // one hand only
  const { fw, right } = basis(bones, root), side = cs.e.hand === 'l' ? 'l' : 'r', ch = bones[side]; if (!ch.u) return;
  const sgn = side === 'r' ? 1 : -1, A = ch.u.getWorldPosition(new THREE.Vector3()), B = ch.f.getWorldPosition(new THREE.Vector3()), C = ch.h.getWorldPosition(new THREE.Vector3());
  const arm = A.distanceTo(B) + B.distanceTo(C), h = cs.spec.hands;
  const goal = A.clone().addScaledVector(right, sgn * h[0] * arm).addScaledVector(UP, h[1] * arm).addScaledVector(fw, h[2] * arm);
  twoBone(ch.u, ch.f, ch.h, C.clone().lerp(goal, cs.w), new THREE.Vector3().addScaledVector(UP, -0.7).addScaledVector(right, sgn * 0.7), 0.985, 0.08);
}

// the whole layer. returns the root-level adjustments the caller must know about
export function applyBody(model, root, project, id, time, opts = {}) {
  const bones = bonesOf(model); if (!bones.pelvis) return;
  restorePelvis(bones.pelvis);
  const ps = poseState(project, id, time), cs = carryState(project, id, time);
  const drop = ps && ps.spec.drop ? ps.spec.drop * ps.w : 0;
  const legs = opts.legs ?? (project.body && project.body.legs) ?? 0.9;
  if (!(ps && ps.spec.lie)) { try { applyLegs(bones, root, ps && ps.spec.straight ? 1 : legs, drop); } catch (e) { /* optional */ } }
  if (ps) applyPose(bones, root, ps);
  if (cs) applyCarryArms(bones, root, cs);
}
// hand frame for attaching things: {pos}
export function handPos(model, root, hand) {
  const b = bonesOf(model); const get = (s) => (b[s] && b[s].h ? b[s].h.getWorldPosition(new THREE.Vector3()) : null);
  if (hand === 'both') { const a = get('r'), c = get('l'); return a && c ? a.add(c).multiplyScalar(0.5) : a || c; }
  return get(hand === 'l' ? 'l' : 'r');
}
export { _v };

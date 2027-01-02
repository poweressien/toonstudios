// LIVELY: the engine-wide cartoon life pass. On for EVERY scene and film unless "lively": false.
//  - cartoon look (ink lines, soft cel shading) when the scene names no "style"
//  - cartoon proportions: bigger head and hands (never feet or legs, so nobody slides or sinks)
//  - every person breathes, shifts weight, holds their own posture, raises brows and half-smiles
//  - people notice whoever walks past them (head turn + smile)
//  - background blur on close and medium shots, a little motion blur on export
// Everything is a pure function of time, so scrubbing and export match.
import { evalPose } from './anim.js';
import { rotateWorld, bonesOf } from './ik.js';
import * as THREE from 'three';

export const isLively = (p) => !!p && p.lively !== false;
export const styleOf = (p) => (p && p.style) || (isLively(p) ? 'storybook' : null);
export const blurOf = (p) => (p.motionBlur != null ? p.motionBlur : isLively(p) ? 0.25 : 0);
export const HEAD = 1.22, HAND = 1.12, CHILD_HEAD = 1.08;

const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
const wave = (t, f, ph) => Math.sin(t * f * Math.PI * 2 + ph);

// Small offsets in radians, different for every id. still = 0..1 (1 = standing), so walking keeps its own motion.
export function lifeAt(id, t, still = 1) {
  const h = hash(id), a = (h % 97) / 97 * 6.283, b = (h % 53) / 53 * 6.283, k = 0.8 + (h % 5) * 0.1;
  return {
    breathe: 0.022 * wave(t, 0.24 * k, a),
    sway: still * 0.03 * (wave(t, 0.11 * k, b) + 0.4 * wave(t, 0.29, a)),
    twist: still * 0.035 * wave(t, 0.085 * k, a + b),
    nod: 0.035 * wave(t, 0.19 * k, b) + 0.02 * wave(t, 0.47, a),
    tilt: ((h % 7) - 3) * 0.018 + 0.03 * wave(t, 0.13 * k, a),
    chin: ((h % 11) - 5) * 0.012,          // posture that stays theirs
    smile: 0.14 + (h % 4) * 0.04,
    brow: Math.max(0, wave(t, 0.17 * k, b) - 0.8) * 2.5,
  };
}

const _q = new THREE.Quaternion(), _ax = new THREE.Vector3();
const turn = (bone, x, y, z, ang) => { if (bone && bone.parent && ang) rotateWorld(bone, _q.setFromAxisAngle(_ax.set(x, y, z), ang)); };

// Called after clips and IK: sets proportions, adds the life offsets.
export function applyLively(model, root, project, o, pose, time, child) {
  const on = isLively(project) && o.lively !== false && !o.mannequin;
  const B = o.body || {}, hs = on ? (child ? CHILD_HEAD : HEAD) : 1, ha = on ? HAND : 1;
  if (!model.userData.cartoon) {
    const heads = [], hands = [];
    model.traverse((n) => { if (!n.isBone) return; if (/head$/i.test(n.name)) heads.push(n); else if (/[ _]?[lr][ _]?hand$|(left|right)hand$/i.test(n.name)) hands.push(n); });
    model.userData.cartoon = { heads, hands };
  }
  for (const n of model.userData.cartoon.heads) n.scale.setScalar(hs * (B.head || 1));
  for (const n of model.userData.cartoon.hands) n.scale.setScalar(ha);
  if (!on || time == null) return;
  const bones = bonesOf(model); if (!bones.head) return;
  const q = evalPose(project, o.id, o.kind, Math.max(0, time - 0.15)), moved = Math.hypot(pose.px - q.px, pose.pz - q.pz) / 0.15;
  const L = lifeAt(o.id, time, Math.max(0, 1 - moved) * (1 - Math.min(1, pose.seated || 0)));
  const h = root.rotation.y, rx = Math.cos(h), rz = -Math.sin(h), fx = Math.sin(h), fz = Math.cos(h);
  root.updateMatrixWorld(true);
  const chest = bones.sp2 || bones.sp1;
  turn(chest, rx, 0, rz, L.breathe); turn(chest, fx, 0, fz, L.sway); turn(chest, 0, 1, 0, L.twist);
  turn(bones.head, rx, 0, rz, L.nod + L.chin); turn(bones.head, fx, 0, fz, L.tilt - L.sway * 0.8);
}

// Build time: people turn to look at somebody who walks past, unless the script already directs their eyes.
export function addGlances(p, cast, duration) {
  if (!isLively(p)) return;
  const ids = cast.filter((c) => c.avatar && c.acting !== false).map((c) => c.id);
  const at = (id, t) => ({ ...evalPose(p, id, 'critter', t) });
  for (const id of ids) {
    if ((p.looks || []).some((l) => l.who === id && !l.auto)) continue;
    const taken = (p.looks || []).filter((l) => l.who === id).map((l) => l.t);
    let next = 0.6 + (hash(id) % 10) / 10;
    for (let t = next; t < duration - 1.4; t += 0.3) {
      if (t < next) continue;
      const me = at(id, t), ry = (me.ry || 0) * Math.PI / 180;
      let best = null, bd = 6.5;
      for (const other of ids) {
        if (other === id) continue;
        const a = at(other, t), b = at(other, t + 0.3), dx = a.px - me.px, dz = a.pz - me.pz, d = Math.hypot(dx, dz);
        if (d < 0.5 || d >= bd || Math.hypot(b.px - a.px, b.pz - a.pz) < 0.25) continue;
        if ((dx * Math.sin(ry) + dz * Math.cos(ry)) / d < 0.25) continue;      // only someone in front: no twisted necks
        best = other; bd = d;
      }
      if (!best || taken.some((x) => Math.abs(x - t) < 2.5)) continue;
      (p.looks = p.looks || []).push({ who: id, t, dur: 0.45, target: best, w: 0.75, auto: true }, { who: id, t: t + 1.3, dur: 0.6, target: null, w: 0.75, auto: true });
      (p.moods = p.moods || []).push({ who: id, t: t + 0.15, dur: 1.1, mood: 'smile', w: 0.5 });
      next = t + 3.5;
    }
  }
  if (p.looks) p.looks.sort((a, b) => a.t - b.t);
}

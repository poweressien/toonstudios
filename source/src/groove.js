// GROOVE: dance to a beat without leaving the spot or the seat. Adds sway and bounce to the spine, shoulders and head on
// top of whatever clip is playing, and pumps a free hand. {"who":"a","do":"groove","t":10,"dur":5,"bpm":112,"hands":"left"}
import * as THREE from 'three';
import { bonesOf, rotateWorld, twoBone } from './ik.js';

const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

export function applyGroove(model, root, project, id, time, seated = 0) {
  const list = project.grooves; if (!list || !list.length) return;
  const e = list.filter((g) => g.who === id && time >= g.t && time <= g.t + g.dur).pop(); if (!e) return;
  const w = sm((time - e.t) / 0.5) * sm((e.t + e.dur - time) / 0.5) * e.amount; if (w < 0.002) return;
  const bones = bonesOf(model); if (!bones.sp1 || !bones.head) return;
  const beat = ((time - e.t) * e.bpm) / 60, sway = Math.sin(Math.PI * beat), bounce = Math.sin(Math.PI * 2 * beat);
  const yaw = root.rotation.y, fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), side = new THREE.Vector3(fwd.z, 0, -fwd.x), up = new THREE.Vector3(0, 1, 0);
  const turn = (b, axis, a) => { if (b && b.parent) rotateWorld(b, new THREE.Quaternion().setFromAxisAngle(axis, a * w)); };
  root.updateMatrixWorld(true);
  turn(bones.sp1, fwd, 0.11 * sway); turn(bones.sp2, up, 0.16 * sway); turn(bones.sp2, side, 0.06 * bounce);
  turn(bones.neck, fwd, -0.08 * sway); turn(bones.head, side, 0.11 * bounce); turn(bones.head, fwd, -0.06 * sway);
  const hands = e.hands || (seated > 0.5 ? 'left' : 'both');
  const sc = root.scale.x;
  for (const s of ['l', 'r']) {
    if (hands === 'none' || (hands !== 'both' && !hands.startsWith(s))) continue;
    const ch = bones[s]; if (!ch.u || !ch.f || !ch.h) continue;
    root.updateMatrixWorld(true);
    const out = s === 'l' ? 1 : -1, sh = ch.u.getWorldPosition(new THREE.Vector3()), pump = s === 'l' ? bounce : -bounce;
    const goal = sh.clone().addScaledVector(side, out * (0.22 + 0.04 * sway) * sc).addScaledVector(fwd, 0.2 * sc).addScaledVector(up, (0.04 + 0.13 * pump) * sc);
    const hand = ch.h.getWorldPosition(new THREE.Vector3()).lerp(goal, sm(w));
    twoBone(ch.u, ch.f, ch.h, hand, side.clone().multiplyScalar(out).addScaledVector(up, -1.2));
  }
}

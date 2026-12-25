// Gunfight acting: recoil through the body, ducking from near misses, flinching when hit, crouching behind cover
// and peeking out to shoot. Pure functions of time, so scrubbing and export match.
import * as THREE from 'three';
import { bonesOf } from './ik.js';

const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const turn = (bone, axis, angle) => {          // rotate a bone about a WORLD axis
  if (!bone || Math.abs(angle) < 1e-4) return;
  bone.updateWorldMatrix(true, false);
  const world = bone.getWorldQuaternion(new THREE.Quaternion()), parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  world.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  bone.quaternion.copy(parent.invert().multiply(world)); bone.updateMatrixWorld(true);
};

// 0 = standing, 1 = crouched behind cover; rises to "peek" around the shooter's own shots
export function coverAmount(project, id, time) {
  let k = 0;
  for (const c of project.covers || []) {
    if (c.who !== id || time < c.t || time > c.end + 0.5) continue;
    k = Math.max(k, Math.min(sm((time - c.t) / 0.35), sm((c.end + 0.5 - time) / 0.5)));
  }
  if (!k) return 0;
  const g = (project.guns || []).find((x) => x.who === id);
  let peek = 0;
  for (const s of (g && g.shots) || []) peek = Math.max(peek, Math.min(sm((time - (s - 0.55)) / 0.3), sm((s + 0.6 - time) / 0.3)));
  return k * (1 - 0.85 * peek);
}

export function applyImpact(model, root, project, id, time) {
  const b = bonesOf(model); if (!b.sp1) return;
  root.updateMatrixWorld(true);
  const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
  const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
  const g = (project.guns || []).find((x) => x.who === id);
  for (const s of (g && g.shots) || []) {                         // recoil: shoulders and head jolt back
    const a = time - s; if (a < 0 || a > 0.35) continue;
    const e = Math.sin(Math.min(1, a / 0.05) * Math.PI / 2) * Math.exp(-a * 11);
    turn(b.sp1, right, -0.16 * e); turn(b.head, right, 0.09 * e);
  }
  for (const r of project.reacts || []) {
    const a = time - r.t; if (r.who !== id || a < 0 || a > 0.9) continue;
    const e = Math.min(1, a / 0.07) * Math.exp(-Math.max(0, a - 0.07) * 4.5);
    const along = new THREE.Vector3(r.dir[0], 0, r.dir[1]).normalize(), axis = new THREE.Vector3().crossVectors(up, along).normalize();
    if (r.kind === 'hit') {                                        // thrown along the bullet's path
      turn(r.part === 'legs' ? b.pelvis : b.sp1, axis, (r.part === 'legs' ? -0.25 : 0.55) * e);
      turn(b.head, axis, (r.part === 'head' ? 0.7 : 0.2) * e);
      if (r.part === 'left' || r.part === 'right') turn(b.sp1, up, (r.part === 'left' ? 0.6 : -0.6) * e);
    } else {                                                       // near miss: duck the head
      turn(b.sp1, right, 0.22 * e); turn(b.head, right, 0.3 * e);
    }
  }
}

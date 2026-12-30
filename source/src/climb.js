// Stair climbing. The script lists the tread points (project.climbs: {who, t, rate, pts:[[x,y,z],…]}), pts[0] being
// the floor at the bottom. Feet are planted on the treads with leg IK, alternating; hips rise between them.
import * as THREE from 'three';
import { bonesOf, facing, twoBone, rotateWorld } from './ik.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (u) => u * u * (3 - 2 * u);
const at = (pts, s, out = new THREE.Vector3()) => {
  s = clamp(s, 0, pts.length - 1); const i = Math.min(pts.length - 2, Math.floor(s)), f = s - i, a = pts[i], b = pts[i + 1];
  return out.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
};
const heading = (pts, s) => { const a = at(pts, s - 0.5), b = at(pts, s + 1.5); return Math.atan2(b.x - a.x, b.z - a.z); };

export function climbState(project, id, time) {
  let c = null;
  for (const e of project.climbs || []) if (e.who === id && time >= e.t && (e.end == null || time < e.end)) c = e;
  if (!c || !c.pts || c.pts.length < 2) return null;
  const N = c.pts.length - 1;
  return { c, N, s: Math.min(N + 1, (time - c.t) * (c.rate || 2)) };            // one extra beat brings the second foot up
}

const _pq = new THREE.Quaternion();
export function applyClimb(model, root, project, id, time) {
  const st = climbState(project, id, time); if (!st) return;
  const { c, N, s } = st, pts = c.pts, b = bonesOf(model); if (!b.pelvis || !b.legL.t || !b.legR.t) return;
  // ankle height and foot direction come from the standing pose, before anything moves
  root.updateMatrixWorld(true);
  const ankle = Math.max(0.05, (b.legL.f.getWorldPosition(new THREE.Vector3()).y + b.legR.f.getWorldPosition(new THREE.Vector3()).y) / 2 - root.position.y);
  const moving = clamp(Math.min(s, N + 1 - s) * 2, 0, 1);
  const body = at(pts, s - 0.45), up = at(pts, s - 0.75);
  root.position.set(body.x, up.y - 0.07 * moving, body.z);
  root.rotation.set(0, heading(pts, Math.min(s, N)), 0, 'YXZ');
  root.updateMatrixWorld(true);
  const fw = facing(b, root), right = new THREE.Vector3().crossVectors(fw, new THREE.Vector3(0, 1, 0)).normalize();
  const spread = 0.09 * root.scale.y;
  const k = Math.min(N, Math.floor(s)), u = ease(clamp((s - k - 0.08) / 0.84, 0, 1));
  // step k: one foot stands on tread k while the other swings from tread k-1 to tread k+1
  const feet = [b.legL, b.legR].map((l, i) => {
    const q = l.f.getWorldQuaternion(new THREE.Quaternion()), swing = i === k % 2;
    const from = clamp(swing ? k - 1 : k, 0, N), to = clamp(swing ? k + 1 : k, 0, N);
    const p0 = pts[from], p1 = pts[to], hu = swing ? u : 0, vu = swing ? ease(clamp((s - k) * 1.7, 0, 1)) : 0;
    const p = new THREE.Vector3(p0[0] + (p1[0] - p0[0]) * hu, p0[1] + (p1[1] - p0[1]) * vu, p0[2] + (p1[2] - p0[2]) * hu);
    if (swing && to > from) p.y += 0.16 * Math.sin(Math.PI * u);
    const dir = heading(pts, from + (to - from) * hu), side = i === 0 ? 1 : -1;
    p.x += Math.cos(dir) * spread * side; p.z -= Math.sin(dir) * spread * side; p.y += ankle;
    return { l, p, q };
  });
  for (const n of [b.sp1, b.sp2]) if (n) rotateWorld(n, new THREE.Quaternion().setFromAxisAngle(right, -0.07 * moving));
  // arms swing against the legs
  const swing = 0.32 * Math.sin(Math.PI * s) * moving;
  if (b.l.u) rotateWorld(b.l.u, new THREE.Quaternion().setFromAxisAngle(right, -swing));
  if (b.r.u) rotateWorld(b.r.u, new THREE.Quaternion().setFromAxisAngle(right, swing));
  for (const { l, p, q } of feet) {
    twoBone(l.t, l.c, l.f, p, fw, 0.995, 0.02);
    l.f.parent.getWorldQuaternion(_pq); l.f.quaternion.copy(_pq.invert().multiply(q)); l.f.updateWorldMatrix(false, true);
  }
}

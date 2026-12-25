// Reliable shots: the camera never sits inside a prop, and a seated person's hands stay inside the vehicle.
import * as THREE from 'three';
import { twoBone, bonesOf } from './ik.js';
export function escapeSolids(stage, project, v) {
  if (!v) return v;
  const pos = new THREE.Vector3().copy(v.pos), dir = pos.clone().sub(v.look);
  if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); dir.normalize();
  // walls of the set: if one is between the subject and the camera, stand in front of it
  let top = null; const roots = new Set();
  for (const r of stage.rigs.values()) { roots.add(r.root); top = r.root; }
  while (top && top.parent) top = top.parent;
  if (top) {
    const walls = [];
    const walk = (n) => { if (!n.visible || roots.has(n)) return; if (n.isMesh && !n.isSkinnedMesh && n.material && !n.material.transparent) walls.push(n); n.children.forEach(walk); };
    walk(top);
    for (const o of project.objects) { const r = o.glb === 'proc-shape' && stage.rigs.get(o.id); if (r) r.root.traverse((n) => { if (n.isMesh) walls.push(n); }); }   // walls built from shapes
    const hit = new THREE.Raycaster(new THREE.Vector3().copy(v.look), dir, 0.3, pos.distanceTo(v.look)).intersectObjects(walls, false)[0];
    if (hit) pos.copy(v.look).addScaledVector(dir, Math.max(1.2, hit.distance - 0.5));
  }
  const boxes = [];
  for (const o of project.objects) {
    const rig = stage.rigs.get(o.id); if (o.kind !== 'prop' || !rig || /bridge|tunnel|road|floor|warehouse|room/.test(o.glb || '')) continue;
    const b = new THREE.Box3().setFromObject(rig.root);
    if (b.max.y - b.min.y > 1.5 && b.max.x - b.min.x < 30 && b.max.z - b.min.z < 30) boxes.push(b.expandByScalar(0.3));
  }
  for (let i = 0; i < 120 && boxes.some((b) => b.containsPoint(pos)); i++) pos.addScaledVector(dir, 0.2);
  if (!v.close) {
    const pts = [];
    for (const o of project.objects) { const rig = stage.rigs.get(o.id); if (!rig || !(o.avatar || o.kind === 'critter')) continue;
      const b = rig.root.children.length && bonesOf(rig.root); for (const n of [b.head, b.pelvis, b.footL]) if (n) pts.push(n.getWorldPosition(new THREE.Vector3())); }
    const d = pos.clone().sub(v.look).normalize(), min = 4.5;
    if (pos.distanceTo(v.look) < min) pos.copy(v.look).addScaledVector(d, min);
    pos.y = Math.max(pos.y, 1.6);
    for (let i = 0; i < 60 && pts.some((p) => p.distanceTo(pos) < 2.6); i++) pos.addScaledVector(d, 0.3);
  }
  return { ...v, pos };
}
export function keepHandsIn(model, root, project, id, time, seated) {
  if (!(seated > 0.5) || !project.stageRigs) return;
  const seat = (project.seats || []).filter((s) => s.who === id && s.t <= time).pop();
  const car = seat && project.stageRigs.get(seat.car); if (!car) return;
  const c = car.root;
  if (!c.userData.local) { const q = c.quaternion.clone(), p = c.position.clone(); c.quaternion.identity(); c.position.set(0, 0, 0); c.updateMatrixWorld(true);
    c.userData.local = new THREE.Box3().setFromObject(c); c.quaternion.copy(q); c.position.copy(p); }
  c.updateMatrixWorld(true); root.updateMatrixWorld(true);
  const b = c.userData.local, ax = b.max.x - b.min.x < b.max.z - b.min.z ? 'x' : 'z', mid = (b.max[ax] + b.min[ax]) / 2, lim = (b.max[ax] - b.min[ax]) * 0.36;
  const bones = bonesOf(model);
  for (const ch of [bones.r, bones.l]) {
    if (!ch || !ch.h) continue;
    const l = c.worldToLocal(ch.h.getWorldPosition(new THREE.Vector3())); l.divide(new THREE.Vector3(1, 1, 1));
    const s = c.scale[ax] || 1, off = l[ax] - mid / s;
    if (Math.abs(off) <= lim / s) continue;
    l[ax] = mid / s + Math.sign(off) * lim / s;
    twoBone(ch.u, ch.f, ch.h, c.localToWorld(l));
  }
}

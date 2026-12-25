// Gun action. Everything is a pure function of time, so scrubbing and export match. Colour, size and kind are editable per gun.
import * as THREE from 'three';
import { twoBone, bonesOf } from './ik.js';
const V = () => new THREE.Vector3();
function makeGun(g) {
  const grp = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: g.color || '#22252b', metalness: 0.6, roughness: 0.4 });
  const box = (w, h, d, y, z, m = mat) => { const x = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); x.position.set(0, y, z); grp.add(x); return x; };
  const long = g.kind === 'rifle' ? 0.6 : 0.22;
  box(0.035, 0.055, long, 0.05, long / 2 - 0.04); box(0.03, 0.11, 0.045, -0.02, -0.01);
  const glow = new THREE.MeshBasicMaterial({ color: '#ffd45a' });
  const flash = box(0.09, 0.09, 0.16, 0.05, long + 0.05, glow), tracer = box(0.008, 0.008, 1, 0.05, long, glow);
  grp.scale.setScalar(g.size || 1); grp.userData = { flash, tracer, long };
  return grp;
}
function aimPoint(project, target, from) {
  if (Array.isArray(target)) return new THREE.Vector3(...target);
  const r = target && project.stageRigs && project.stageRigs.get(target);
  return r ? r.root.position.clone().add(new THREE.Vector3(0, 2.3, 0)) : from;
}
export function applyGun(model, root, project, id, time) {
  const g = (project.guns || []).find((x) => x.who === id);
  let mesh = root.userData.gun;
  if (mesh) mesh.visible = false;
  if (!g || time < g.t) return;
  if (!mesh) { mesh = root.userData.gun = makeGun(g); root.add(mesh); }
  mesh.visible = true;
  const bones = bonesOf(model), R = bones.r, L = bones.l; if (!R || !R.h) return;
  const now = g.aims.filter((x) => x.target && time >= x.t && time < x.t + x.dur).pop();
  if (now) { const to = aimPoint(project, now.target, root.position), yaw = Math.atan2(to.x - root.position.x, to.z - root.position.z);
    const d = Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y)); root.rotation.y += d * Math.min(1, (time - now.t) / 0.2); }
  root.updateMatrixWorld(true);
  const sh = R.u.getWorldPosition(V()), len = sh.distanceTo(R.f.getWorldPosition(V())) + R.f.getWorldPosition(V()).distanceTo(R.h.getWorldPosition(V()));
  const aim = g.aims.filter((a) => time >= a.t && time < a.t + a.dur).pop();
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
  let dir = fwd.clone().add(new THREE.Vector3(0, -2.5, 0)).normalize(), dist = 12;
  const shot = g.shots.filter((s) => s <= time).pop(), age = shot === undefined ? 9 : time - shot, kick = Math.exp(-age * 14);
  if (aim) {
    const to = aimPoint(project, aim.target, sh.clone().addScaledVector(fwd, 12)), w = Math.min(1, (time - aim.t) / 0.18);
    dist = to.distanceTo(sh); dir.lerp(to.sub(sh).normalize(), w).normalize();
    const goal = sh.clone().addScaledVector(dir, len * (0.92 - 0.2 * kick)); goal.y += 0.25 * kick;
    twoBone(R.u, R.f, R.h, R.h.getWorldPosition(V()).lerp(goal, w));
    const rl = g.reloads.find((t) => time >= t && time < t + 1.2);
    if (L && L.h) { root.updateMatrixWorld(true); const hand = R.h.getWorldPosition(V());
      if (rl !== undefined) hand.lerp(root.getWorldPosition(V()).add(new THREE.Vector3(0, 1.7, 0)), Math.sin((time - rl) / 1.2 * Math.PI));
      if (g.kind === 'rifle' || rl !== undefined) hand.addScaledVector(dir, 0.3);
      twoBone(L.u, L.f, L.h, L.h.getWorldPosition(V()).lerp(hand, w)); }
  }
  root.updateMatrixWorld(true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  if (kick > 0.05) q.premultiply(new THREE.Quaternion().setFromAxisAngle(V().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), kick * 0.5));
  mesh.position.copy(root.worldToLocal(R.h.getWorldPosition(V())));
  mesh.quaternion.copy(root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
  const u = mesh.userData, s = root.scale.x * (g.size || 1);
  u.flash.visible = age < 0.07; u.tracer.visible = age < 0.05;
  u.tracer.scale.z = dist / s; u.tracer.position.z = u.long + dist / s / 2;
}
export function applyRoll(model, project, id, time) {
  const list = (project.rolls || []).filter((r) => r.who === id); if (!list.length) return;
  if (!model.userData.base) model.userData.base = { p: model.position.clone(), x: model.rotation.x };
  const b = model.userData.base, r = list.find((x) => time >= x.t && time < x.t + x.dur);
  const u = r ? (time - r.t) / r.dur : 0, a = u * Math.PI * 2, c = 0.6;
  model.rotation.x = b.x + a;
  model.position.set(b.p.x, b.p.y + c - c * Math.cos(a) - 0.25 * Math.sin(u * Math.PI), b.p.z - c * Math.sin(a));
}

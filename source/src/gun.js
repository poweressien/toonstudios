// Gun action. Everything is a pure function of time, so scrubbing and export match. Colour, size and kind are editable per gun.
import * as THREE from 'three';
import { twoBone, bonesOf } from './ik.js';
import { coverAmount } from './combat.js';
const V = () => new THREE.Vector3();
function makeGun(g) {
  const grp = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: g.color || '#22252b', metalness: 0.6, roughness: 0.4 });
  const box = (w, h, d, y, z, m = mat) => { const x = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); x.position.set(0, y, z); grp.add(x); return x; };
  const long = g.kind === 'rifle' ? 0.6 : 0.22;
  box(0.035, 0.055, long, 0.05, long / 2 - 0.04); box(0.03, 0.11, 0.045, -0.02, -0.01).rotation.x = -0.25; box(0.022, 0.022, 0.05, 0.05, long - 0.02); box(0.008, 0.008, 0.06, -0.008, 0.045); box(0.008, 0.035, 0.008, 0.005, 0.075);
  if (g.kind === 'rifle') { box(0.035, 0.08, 0.2, 0.02, -0.14); box(0.025, 0.14, 0.05, -0.05, 0.16); }
  const glow = new THREE.MeshBasicMaterial({ color: '#ffd45a' });
  const hot = new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const flash = new THREE.Group(); flash.position.set(0, 0.05, long + 0.02); grp.add(flash);
  const cone = (r, h) => { const g2 = new THREE.ConeGeometry(r, h, 7); g2.rotateX(Math.PI / 2); g2.translate(0, 0, h / 2); return new THREE.Mesh(g2, hot); };
  flash.add(cone(0.09, 0.42));
  for (let i = 0; i < 4; i++) { const spike = cone(0.045, 0.24); spike.rotation.set(0, 1.25, 0); const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2 + 0.4; arm.add(spike); flash.add(arm); }
  flash.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff6c0' })));
  const lamp = new THREE.PointLight('#ffb04a', 0, 9, 1.6); lamp.position.set(0, 0.1, long + 0.2); grp.add(lamp);   // lights the shooter and the room
  const tracer = box(0.012, 0.012, 1, 0.05, long, glow);
  grp.scale.setScalar(g.size || 1); grp.userData = { flash, tracer, long, lamp };
  return grp;
}
function aimPoint(project, target, from, time = 0) {
  if (Array.isArray(target)) return new THREE.Vector3(...target);
  const r = target && project.stageRigs && project.stageRigs.get(target);
  return r ? r.root.position.clone().add(new THREE.Vector3(0, 2.3 - 0.8 * coverAmount(project, target, time), 0)) : from;
}
export function applyGun(model, root, project, id, time) {
  const g = (project.guns || []).find((x) => x.who === id);
  let mesh = root.userData.gun;
  if (mesh) { mesh.visible = false; mesh.userData.lamp.intensity = 0; }
  if (!g || time < g.t || time >= (g.dead ?? Infinity)) return;
  if (!mesh) { mesh = root.userData.gun = makeGun(g); root.add(mesh); }
  mesh.visible = true;
  const bones = bonesOf(model), R = bones.r, L = bones.l; if (!R || !R.h) return;
  const now = g.aims.filter((x) => x.target && time >= x.t && time < x.t + x.dur).pop();
  if (now) { const to = aimPoint(project, now.target, root.position, time), yaw = Math.atan2(to.x - root.position.x, to.z - root.position.z);
    const d = Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y)); root.rotation.y += d * Math.max(0, Math.min(1, (time - now.t) / 0.25, (now.t + now.dur - time) / 0.3)); }
  root.updateMatrixWorld(true);
  const sh = R.u.getWorldPosition(V()), len = sh.distanceTo(R.f.getWorldPosition(V())) + R.f.getWorldPosition(V()).distanceTo(R.h.getWorldPosition(V()));
  const aim = g.aims.filter((a) => time >= a.t && time < a.t + a.dur).pop();
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
  let dir = fwd.clone().add(new THREE.Vector3(0, -2.5, 0)).normalize();
  const shot = g.shots.filter((s) => s <= time).pop(), age = shot === undefined ? 9 : time - shot, kick = Math.exp(-age * 14);
  let hit = null;
  if (aim) {
    const miss = (g.misses || []).find((m) => time >= m.t - 0.02 && time < m.t + 0.12);
    const to = miss ? new THREE.Vector3(...miss.at) : aimPoint(project, aim.target, sh.clone().addScaledVector(fwd, 12), time), w = Math.max(0, Math.min(1, (time - aim.t) / 0.25, (aim.t + aim.dur - time) / 0.3));
    hit = to.clone(); dir.lerp(to.sub(sh).normalize(), w).normalize();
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
  const u = mesh.userData;
  u.flash.visible = age < 0.09; u.tracer.visible = age < 0.06;
  u.flash.rotation.z = (shot || 0) * 37; u.flash.scale.setScalar(u.flash.visible ? 0.8 - age * 3 : 1);
  u.lamp.intensity = u.flash.visible ? 14 * (1 - age / 0.09) : 0;
  // the tracer runs from the muzzle to the target in world space, so recoil tilts the gun but never the bullet
  u.tracer.quaternion.identity(); u.tracer.scale.z = 0.001; u.tracer.position.set(0, 0.05, u.long);
  if (u.tracer.visible && hit) {
    mesh.updateWorldMatrix(true, false);
    const from = new THREE.Vector3(0, 0.05, u.long), line = mesh.worldToLocal(hit.clone()).sub(from), reach = line.length();
    u.tracer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), line.clone().normalize());
    u.tracer.scale.z = reach; u.tracer.position.copy(from).addScaledVector(line, 0.5);
  } else u.tracer.visible = false;
}

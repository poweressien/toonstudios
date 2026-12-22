// Rigid-body physics for props (Rapier). Deterministic and derived from the scene each time it changes, so exports repeat exactly.
// Any prop with  "phys": {"mode":"dynamic"|"static", "mass":10, "release":0, "velocity":[x,y,z], "restitution":0.15, "friction":0.7, "shape":"box|ball|cylinder", "size":[x,y,z]}
// falls, stacks, tumbles and is thrown by explosions (project.fx entries of type "explosion").
import * as THREE from 'three';
import RAPIER from './vendor/rapier.es.js';
import { evalPose } from './anim.js';

let ready = null;
export const physicsReady = () => (ready || (ready = RAPIER.init().then(() => true).catch((e) => { ready = null; throw e; })));

const q4 = (yawDeg) => { const h = (yawDeg * Math.PI) / 360; return { x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }; };

export function collectBodies(stage, project) {
  const bodies = [];
  for (const o of project.objects) {
    if (!o.phys || o.kind !== 'prop') continue;
    const rig = stage.rigs.get(o.id); if (!rig) continue;
    const pose = evalPose(project, o.id, 'prop', 0);
    rig.apply(pose, 0, project); rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.root), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const sz = (o.phys.size && o.phys.size.length === 3) ? o.phys.size : [Math.max(0.05, size.x), Math.max(0.05, size.y), Math.max(0.05, size.z)];
    if (o.phys.mode === 'kinematic') {                 // a car/prop that follows its own animation but shoves dynamic props out of the way
      const th = (pose.ry || 0) * Math.PI / 180, dx = c.x - pose.px, dz = c.z - pose.pz, lx = dx * Math.cos(th) - dz * Math.sin(th), lz = dx * Math.sin(th) + dz * Math.cos(th), swap = Math.abs(Math.sin(th)) > 0.7;
      const size = o.phys.size && o.phys.size.length === 3 ? o.phys.size : (swap ? [sz[2], sz[1], sz[0]] : sz);
      bodies.push({ id: o.id, mode: 'kinematic', shape: 'box', size, position: [c.x, c.y, c.z], yaw: pose.ry || 0, kin: { lx, lz, cy: c.y, pose: (t) => evalPose(project, o.id, 'prop', t) } });
      continue;
    }
    bodies.push({
      id: o.id, shape: o.phys.shape || 'box', size: sz, position: [c.x, c.y, c.z], yaw: pose.ry || 0,
      mode: o.phys.mode === 'static' ? 'static' : 'dynamic', mass: o.phys.mass ?? 10, velocity: o.phys.velocity, release: o.phys.release || 0,
      restitution: o.phys.restitution, friction: o.phys.friction,
      offset: (() => { const iq = new THREE.Quaternion(0, Math.sin(((pose.ry || 0) * Math.PI) / 360), 0, Math.cos(((pose.ry || 0) * Math.PI) / 360)).invert(); const v = new THREE.Vector3(rig.root.position.x - c.x, rig.root.position.y - c.y, rig.root.position.z - c.z).applyQuaternion(iq); return [v.x, v.y, v.z]; })(),
    });
  }
  return bodies;
}

export function simulate({ bodies, explosions = [], duration, fps = 24, substeps = 3 }) {
  const R = RAPIER;
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / (fps * substeps);
  try {
    world.createCollider(R.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0).setFriction(0.8));
    const live = bodies.map((b) => {
      const desc = b.mode === 'static' ? R.RigidBodyDesc.fixed() : b.mode === 'kinematic' ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.dynamic().setCcdEnabled(true);
      desc.setTranslation(...b.position).setRotation(q4(b.yaw));
      const body = world.createRigidBody(desc);
      const [x, y, z] = b.size;
      const col = b.shape === 'ball' ? R.ColliderDesc.ball(Math.max(x, z) / 2) : b.shape === 'cylinder' ? R.ColliderDesc.cylinder(y / 2, Math.max(x, z) / 2) : R.ColliderDesc.cuboid(x / 2, y / 2, z / 2);
      col.setRestitution(b.restitution ?? 0.15).setFriction(b.friction ?? 0.7);
      if (b.mode === 'dynamic') col.setMass(Math.max(0.05, b.mass));
      if (b.mode === 'kinematic') col.setFriction(0.4).setRestitution(0.1);
      world.createCollider(col, body);
      const held = b.mode === 'dynamic' && b.release > 0;
      if (held) body.setEnabled(false); else if (b.mode === 'dynamic' && b.velocity) body.setLinvel({ x: b.velocity[0], y: b.velocity[1], z: b.velocity[2] }, true);
      return { b, body, held, frames: [] };
    });
    const total = Math.round(duration * fps), fired = new Set(), hits = [], lastHit = new Map();
    const record = () => { for (const l of live) { if (l.b.mode === 'kinematic') continue; const p = l.body.translation(), q = l.body.rotation(); l.frames.push([p.x, p.y, p.z, q.x, q.y, q.z, q.w]); } };
    record();
    for (let f = 0; f < total; f++) {
      for (let s = 0; s < substeps; s++) {
        const t = (f + (s + 1) / substeps) / fps;
        for (const l of live) if (l.b.mode === 'kinematic') {          // drive the kinematic body to where its animation puts it at this instant
          const k = l.b.kin, ps = k.pose(t), th = (ps.ry || 0) * Math.PI / 180, h = th / 2;
          l.body.setNextKinematicTranslation({ x: ps.px + k.lx * Math.cos(th) + k.lz * Math.sin(th), y: k.cy, z: ps.pz - k.lx * Math.sin(th) + k.lz * Math.cos(th) });
          l.body.setNextKinematicRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) });
        }
        for (const l of live) if (l.held && t >= l.b.release) { l.held = false; l.body.setEnabled(true); const v = l.b.velocity || [0, 0, 0]; l.body.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); if (l.b.angvel) l.body.setAngvel({ x: l.b.angvel[0], y: l.b.angvel[1], z: l.b.angvel[2] }, true); }
        explosions.forEach((e, i) => {
          if (fired.has(i) || t < e.t) return; fired.add(i);
          for (const l of live) {
            if (l.b.mode !== 'dynamic' || l.b.frag) continue;      // fragments are launched by their own break, not by explosions
            const p = l.body.translation(), ax = p.x - e.position[0], ay = p.y - e.position[1], az = p.z - e.position[2], d = Math.hypot(ax, ay, az), radius = e.radius ?? 5;
            if (d >= radius) continue;
            l.held = false; l.body.setEnabled(true);
            const k = ((e.strength ?? 9) * (1 - d / radius) * l.body.mass()) / (d || 1);
            const ix = ax * k, iy = ay * k + 0.7 * (e.strength ?? 9) * (1 - d / radius) * l.body.mass(), iz = az * k;
            l.body.applyImpulse({ x: ix, y: iy, z: iz }, true); l.body.applyTorqueImpulse({ x: iz * 0.06, y: ix * 0.03, z: -ix * 0.06 }, true);
          }
        });
        const pre = live.map((l) => { if (l.b.mode !== 'dynamic' || l.held) return null; const v = l.body.linvel(); return [v.x, v.y, v.z]; });
        world.step();
        live.forEach((l, i) => {   // an impact = a sudden change of velocity (contact), debounced per body
          const a = pre[i]; if (!a || l.held) return; const v = l.body.linvel(), dv = Math.hypot(v.x - a[0], v.y - a[1], v.z - a[2]);
          if (dv > 2.5 && t - (lastHit.get(l.b.id) ?? -9) > 0.3) { lastHit.set(l.b.id, t); const p = l.body.translation(); hits.push({ t: +t.toFixed(3), id: l.b.id, strength: +dv.toFixed(2), position: [p.x, p.y, p.z], ground: p.y < (l.b.size[1] || 1) * 0.75 }); }
        });
      }
      record();
    }
    return { fps, hits, frames: Object.fromEntries(live.filter((l) => l.b.mode !== 'kinematic').map((l) => [l.b.id, l.frames])), bodies: Object.fromEntries(bodies.map((b) => [b.id, b])) };
  } finally { world.free(); }
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();
// write the simulated transform of one prop into its rig
export function applySim(sim, id, t, root) {
  const fr = sim.frames[id]; if (!fr) return false;
  const k = Math.max(0, Math.min(fr.length - 1, t * sim.fps)), i = Math.floor(k), j = Math.min(fr.length - 1, i + 1), a = k - i, A = fr[i], B = fr[j];
  _q.set(A[3], A[4], A[5], A[6]); _q2.set(B[3], B[4], B[5], B[6]); _q.slerp(_q2, a);
  _v.set(A[0] + (B[0] - A[0]) * a, A[1] + (B[1] - A[1]) * a, A[2] + (B[2] - A[2]) * a);
  const off = sim.bodies[id].offset; const o = new THREE.Vector3(off[0], off[1], off[2]).applyQuaternion(_q);
  root.position.copy(_v).add(o); root.quaternion.copy(_q); return true;
}

import { actionTime } from './timewarp.js';
// RAGDOLL + HIT REACTIONS for realistic actors (Rapier). Deterministic and baked, like props physics, so exports repeat exactly.
//   {"who":"tunde","do":"ragdoll","t":2.0,"push":[1,0],"force":7,"lift":2,"dur":3,"recover":true,"blend":0.9}
//   {"who":"tunde","do":"hit","t":2.0,"push":[1,0]}            // short knock-down: ragdoll for 2.2 s then gets back up (recover:true)
//     push    [x,z] world direction the actor is thrown (default: backwards from where he faces)
//     force   launch speed in metres/second (default 6)      lift  upward speed in m/s (default 0.25 * force)
//     dur     seconds the ragdoll runs (default: to the end of the scene)
//     recover true = after dur the body blends back to the animation over "blend" seconds (default 0.9) and stands where it fell
//     sound   false = no impact sound
// How it works: at time t the actor's CURRENT animated pose is read (bone world positions), an 11-part capsule skeleton is built
// at those exact places, joined with ball joints at the real joints, launched, simulated on the ground, and every frame the real
// bones are rotated to follow their capsule. Limb lengths never change (only rotations are written, plus the pelvis position).
import * as THREE from 'three';
import RAPIER from './vendor/rapier.es.js';
import { physicsReady } from './physics.js';
import { evalPose } from './anim.js';
import { bonesOf } from './ik.js';

const U = 1.75;                                   // engine units per metre
const G = 9.81 * U;                               // gravity in engine units: falls take the same real time as in life
const registry = new WeakMap();                   // project -> Map(actorId -> [baked ragdoll...])
export const setRagdolls = (project, map) => { if (map) registry.set(project, map); else registry.delete(project); };
export const ragdollObstacles = (project, id) => { const l = registry.get(project) && registry.get(project).get(id); return l ? l.flatMap((b) => b.obstacles || []) : []; };
export const hasRagdolls = (project) => !!(project && project.ragdolls && project.ragdolls.length);

// segment table: where each capsule starts/ends (bone keys from ik.js bonesOf), its radius (engine units) and which bones it drives.
// parent: segment it is jointed to (at the capsule's start point).
const SEGS = (b) => [
  { n: 'pelvis', a: b.pelvis, z: b.spine, r: 0.36, drive: [b.pelvis], root: true, m: 1.4 },
  { n: 'torso', a: b.spine, z: b.neck, r: 0.38, drive: [b.spine, b.sp1, b.sp2], parent: 'pelvis', m: 2.2 },
  { n: 'head', a: b.neck, z: null, r: 0.27, drive: [b.neck, b.head], parent: 'torso', m: 0.7 },
  { n: 'uarmL', a: b.l.u, z: b.l.f, r: 0.12, drive: [b.l.u], parent: 'torso', m: 0.3 }, { n: 'farmL', a: b.l.f, z: b.l.h, r: 0.1, drive: [b.l.f], parent: 'uarmL', m: 0.25 },
  { n: 'uarmR', a: b.r.u, z: b.r.f, r: 0.12, drive: [b.r.u], parent: 'torso', m: 0.3 }, { n: 'farmR', a: b.r.f, z: b.r.h, r: 0.1, drive: [b.r.f], parent: 'uarmR', m: 0.25 },
  { n: 'thighL', a: b.legL.t, z: b.legL.c, r: 0.19, drive: [b.legL.t], parent: 'pelvis', m: 1.1 }, { n: 'calfL', a: b.legL.c, z: b.legL.f, r: 0.14, drive: [b.legL.c], parent: 'thighL', m: 0.7 },
  { n: 'thighR', a: b.legR.t, z: b.legR.c, r: 0.19, drive: [b.legR.t], parent: 'pelvis', m: 1.1 }, { n: 'calfR', a: b.legR.c, z: b.legR.f, r: 0.14, drive: [b.legR.c], parent: 'thighR', m: 0.7 },
];
const SCENERY = /^proc-(tunnel|bridge|water)|road|floor|ground|tile|terrain|grass|sidewalk|pavement/i;       // never solid for a falling body (flat or huge)
const PUSH_SHARE = { pelvis: 0.8, torso: 1, head: 1, uarmL: 0.9, farmL: 0.9, uarmR: 0.9, farmR: 0.9, thighL: 0.4, calfL: 0.25, thighR: 0.4, calfR: 0.25 };   // chest takes the hit, feet stay planted -> he topples

// share of the push per body part, by where the bullet lands
const HIT_SHARE = {
  head: { pelvis: 0.25, torso: 0.8, head: 2.6, thighL: 0.1, calfL: 0, thighR: 0.1, calfR: 0 },
  chest: { pelvis: 0.8, torso: 1.5, head: 0.7, uarmL: 0.5, farmL: 0.3, uarmR: 0.5, farmR: 0.3, thighL: 0.2, calfL: -0.2, thighR: 0.2, calfR: -0.2 },
  legs: { pelvis: 0.1, torso: -0.15, head: -0.15, thighL: 1.2, calfL: 1.8, thighR: 0.6, calfR: 0.9 },
  left: { pelvis: 0.5, torso: 0.7, head: 0.4, uarmL: 2.4, farmL: 1.8, uarmR: -0.4, farmR: -0.4, thighL: 0.3, calfL: 0, thighR: 0, calfR: 0 },
  right: { pelvis: 0.5, torso: 0.7, head: 0.4, uarmR: 2.4, farmR: 1.8, uarmL: -0.4, farmL: -0.4, thighR: 0.3, calfR: 0, thighL: 0, calfL: 0 },
};

const wp = (n) => n.getWorldPosition(new THREE.Vector3());
const Y = new THREE.Vector3(0, 1, 0);

// ---- bake one ragdoll for actor `o` at command `c`. Returns { t0, t1, n, fps, segs:[{...}], frames: Float32Array, hits:[t...] }
function bakeOne(stage, project, o, c, rig) {
  const R = RAPIER, fps = project.fps, model = rig.model, bones = bonesOf(model);
  setRagdolls(project, null);                      // the actor must be read in its pure animated pose (no old ragdoll on top)
  const t0 = c.t, tEnd = Math.min(actionTime(project, project.duration), c.dur != null ? c.t + c.dur : project.duration), frames = Math.max(1, Math.round((tEnd - t0) * fps));
  // 1. put the actor in its animated pose at t0 and read the world-space skeleton
  rig.apply(evalPose(project, o.id, 'critter', t0), t0, project); rig.root.updateMatrixWorld(true);
  const head = bones.head, neck = bones.neck;
  const headTip = head && neck ? wp(head).add(wp(head).sub(wp(neck)).multiplyScalar(1.1)) : null;
  const defs = SEGS(bones).filter((s) => s.a && (s.z || (s.n === 'head' && headTip)));
  const segs = defs.map((s) => {
    const A = wp(s.a), Z = s.z ? wp(s.z) : headTip.clone(), d = Z.clone().sub(A), len = Math.max(0.05, d.length());
    const q = new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize()), mid = A.clone().add(Z).multiplyScalar(0.5);
    return { ...s, A, Z, len, q, mid, half: Math.max(0.01, len / 2 - s.r), drive: s.drive.filter(Boolean) };
  });
  // bone offsets relative to their capsule (so a bone keeps its exact orientation relative to the capsule)
  for (const s of segs) s.bone = s.drive.map((b) => { const bq = b.getWorldQuaternion(new THREE.Quaternion()), bp = wp(b); return { bone: b, rq: s.q.clone().invert().multiply(bq), rp: bp.sub(s.mid).applyQuaternion(s.q.clone().invert()) }; });
  // launch velocity: animation velocity of the actor + the push
  const p0 = evalPose(project, o.id, 'critter', t0), p1 = evalPose(project, o.id, 'critter', t0 + 1 / fps);
  const v0 = new THREE.Vector3((p1.px - p0.px) * fps, 0, (p1.pz - p0.pz) * fps);
  const dir = c.push && (c.push[0] || c.push[1]) ? new THREE.Vector3(c.push[0], 0, c.push[1]).normalize() : new THREE.Vector3(Math.sin((p0.ry * Math.PI) / 180), 0, Math.cos((p0.ry * Math.PI) / 180)).multiplyScalar(-1);
  const force = (c.force ?? 6) * U, lift = (c.lift ?? (c.force ?? 6) * 0.25) * U;
  // 2. Rapier world
  const world = new R.World({ x: 0, y: -G, z: 0 }); const sub = 3; world.timestep = 1 / (fps * sub);
  world.createCollider(R.ColliderDesc.cuboid(300, 0.5, 300).setTranslation(0, -0.5, 0).setFriction(0.9).setRestitution(0.05).setCollisionGroups((1 << 16) | 0x0002));
  // props the body can hit: walls, furniture, crates, cars (static ones are fixed colliders, moving ones are driven along their keyed path every sub-step)
  const solids = [];
  { const pelW = wp(bones.pelvis);
    for (const x of project.objects) {
      if (x.kind !== 'prop' || x.id === o.id || String(x.id).startsWith('frag:') || (x.glb && SCENERY.test(x.glb))) continue;
      const pr = stage.rigs.get(x.id); if (!pr) continue;
      const dyn = x.phys && x.phys.mode === 'dynamic' && stage.sim && stage.sim.frames[x.id];
      let hx, hy, hz, offY = 0, offXZ = new THREE.Vector3(), poseAt;
      if (dyn) { const b = stage.sim.bodies[x.id]; [hx, hy, hz] = [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2]; poseAt = (t) => { const fr = stage.sim.frames[x.id], i = Math.max(0, Math.min(fr.length - 1, Math.round(t * stage.sim.fps))), a = fr[i]; return { p: new THREE.Vector3(a[0], a[1], a[2]), q: new THREE.Quaternion(a[3], a[4], a[5], a[6]) }; }; }
      else {
        const p0 = evalPose(project, x.id, 'prop', t0); pr.apply({ ...p0, ry: 0 }, t0, project); pr.root.updateMatrixWorld(true);
        const bx = new THREE.Box3().setFromObject(pr.root), sz = bx.getSize(new THREE.Vector3()), ct = bx.getCenter(new THREE.Vector3());
        pr.apply(p0, t0, project); pr.root.updateMatrixWorld(true);
        if (!(sz.y > 0.35 && sz.x > 0.05 && sz.z > 0.05) || sz.x > 120 || sz.z > 120) continue;
        [hx, hy, hz] = [sz.x / 2, sz.y / 2, sz.z / 2]; offY = ct.y - p0.py; offXZ.set(ct.x - p0.px, 0, ct.z - p0.pz);
        poseAt = (t) => { const q = evalPose(project, x.id, 'prop', t), yaw = ((q.ry || 0) * Math.PI) / 180; return { p: new THREE.Vector3(q.px, q.py + offY, q.pz).add(offXZ.clone().applyAxisAngle(Y, yaw)), q: new THREE.Quaternion().setFromAxisAngle(Y, yaw) }; };
      }
      const A = poseAt(t0), B = poseAt(tEnd), near = Math.min(Math.hypot(A.p.x - pelW.x, A.p.z - pelW.z), Math.hypot(B.p.x - pelW.x, B.p.z - pelW.z));
      if (near > 45 + Math.max(hx, hz)) continue;
      // a prop the body starts inside (a car he is sitting in, a chair) is not an obstacle
      const inv = A.q.clone().invert(), m = 0.3 * U;
      if (segs.some((sg) => { const l = sg.mid.clone().sub(A.p).applyQuaternion(inv); return Math.abs(l.x) < hx + m && Math.abs(l.y) < hy + m && Math.abs(l.z) < hz + m; })) continue;
      const moving = A.p.distanceTo(B.p) > 0.02 || A.q.angleTo(B.q) > 0.01 || (() => { const M = poseAt((t0 + tEnd) / 2); return M.p.distanceTo(A.p) > 0.02; })();
      solids.push({ id: x.id, hx, hy, hz, poseAt, moving, A, dist: near });
    }
    solids.sort((a, b) => a.dist - b.dist); solids.length = Math.min(solids.length, 40);
  }
  const body = new Map();
  for (const s of segs) {
    const rb = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(s.mid.x, s.mid.y, s.mid.z).setRotation({ x: s.q.x, y: s.q.y, z: s.q.z, w: s.q.w }).setLinearDamping(0.25).setAngularDamping(1.6).setCcdEnabled(true));
    world.createCollider(R.ColliderDesc.capsule(s.half, s.r).setMass(s.m).setFriction(0.9).setRestitution(0.05).setCollisionGroups((2 << 16) | 0x0007), rb);
    const sh = (HIT_SHARE[c.part] || PUSH_SHARE)[s.n] ?? 0.8;
    rb.setLinvel({ x: v0.x + dir.x * force * sh, y: lift * Math.max(0, sh), z: v0.z + dir.z * force * sh }, true);
    body.set(s.n, rb);
  }
  const kin = [];
  for (const sd of solids) {
    const desc = sd.moving ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.fixed();
    desc.setTranslation(sd.A.p.x, sd.A.p.y, sd.A.p.z).setRotation({ x: sd.A.q.x, y: sd.A.q.y, z: sd.A.q.z, w: sd.A.q.w });
    const rb = world.createRigidBody(desc);
    world.createCollider(R.ColliderDesc.cuboid(sd.hx, sd.hy, sd.hz).setFriction(0.7).setRestitution(0.1).setCollisionGroups((4 << 16) | 0x0002), rb);
    if (sd.moving) kin.push({ sd, rb });
  }
  for (const s of segs) if (s.parent && body.has(s.parent)) {                      // ball joint at the capsule's start point, contacts between the two jointed parts off
    const P = segs.find((x) => x.n === s.parent), pa = body.get(s.parent), ca = body.get(s.n), at = s.A;
    const loc = (sg, pt) => pt.clone().sub(sg.mid).applyQuaternion(sg.q.clone().invert());
    const a1 = loc(P, at), a2 = loc(s, at);
    const j = world.createImpulseJoint(R.JointData.spherical({ x: a1.x, y: a1.y, z: a1.z }, { x: a2.x, y: a2.y, z: a2.z }), pa, ca, true);
    if (j.setContactsEnabled) j.setContactsEnabled(false);
  }
  // 3. step and record
  const out = new Float32Array((frames + 1) * segs.length * 7), hits = []; let touched = false;
  const rec = (f) => segs.forEach((s, i) => { const b = body.get(s.n), p = b.translation(), q = b.rotation(), k = (f * segs.length + i) * 7; out.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], k); });
  rec(0);
  for (let f = 1; f <= frames; f++) {
    for (let k = 0; k < sub; k++) {
      if (kin.length) { const tt = t0 + (f - 1 + (k + 1) / sub) / fps; for (const e of kin) { const st = e.sd.poseAt(tt); e.rb.setNextKinematicTranslation({ x: st.p.x, y: st.p.y, z: st.p.z }); e.rb.setNextKinematicRotation({ x: st.q.x, y: st.q.y, z: st.q.z, w: st.q.w }); } }
      world.step();
    }
    rec(f);
    if (!touched) { const t = body.get('torso'), pel = body.get('pelvis'); if (t && pel && (t.translation().y < 0.8 || pel.translation().y < 0.55) && f > 2) { touched = true; hits.push(+(t0 + f / fps).toFixed(3)); } }
  }
  world.free();
  const pelIdx = segs.findIndex((s) => s.n === 'pelvis');
  return { id: o.id, obstacles: solids.map((x) => x.id), t0, t1: t0 + frames / fps, fps, frames, recover: !!c.recover, blend: c.blend ?? 0.9, segs: segs.map((s) => ({ n: s.n, bone: s.bone })), out, pelIdx, hits, sound: c.sound !== false };
}

// ---- bake every ragdoll command of the project (called from stage.ensurePhysics). Returns { map, pending, hits }
export async function bakeRagdolls(stage, project) {
  await physicsReady();
  const map = new Map(), hits = []; let pending = false;
  const cmds = [...(project.ragdolls || [])].sort((a, b) => a.t - b.t);
  for (const c of cmds) {
    const o = project.objects.find((x) => x.id === c.who), rig = o && stage.rigs.get(o.id);
    if (!o || !rig || !rig.actor) continue;
    let nb = 0; rig.model && rig.model.traverse((n) => { if (n.isBone) nb++; });
    const bones = nb > 15 ? bonesOf(rig.model) : null;                                   // (a placeholder model has no bones; do not let bonesOf cache that)
    if (!bones || !bones.pelvis || !bones.legL.t) { pending = true; continue; }          // model still loading: try again shortly
    const b = bakeOne(stage, project, o, c, rig); (map.get(o.id) || map.set(o.id, []).get(o.id)).push(b);
    if (b.sound && b.hits.length) hits.push({ t: b.hits[0], id: c.land || 'body-fall', vol: 0.8 });
  }
  setRagdolls(project, map);
  return { map, pending, hits };
}

// ---- state for actor `id` at `time`: { b, w, f } or null.  w = 1 while simulated, fades to 0 after t1 when recover is set
function state(project, id, time) {
  const list = registry.get(project) && registry.get(project).get(id); if (!list) return null;
  let cur = null; for (const b of list) if (time >= b.t0 - 1e-6) cur = b; if (!cur) return null;
  const f = Math.max(0, Math.min(cur.frames, Math.round((time - cur.t0) * cur.fps)));
  if (time <= cur.t1) return { b: cur, w: 1, f };
  if (!cur.recover) return { b: cur, w: 1, f: cur.frames };
  const w = 1 - Math.min(1, (time - cur.t1) / Math.max(0.05, cur.blend));
  return w > 0 ? { b: cur, w: w * w * (3 - 2 * w), f: cur.frames } : { b: cur, w: 0, f: cur.frames, done: true };
}

// where the actor ended up (after recover he stands where he fell): { dx, dz } to add to his keyframed position from t1 on
export function ragdollOffset(project, id, time) {
  const s = state(project, id, time); if (!s || !s.b.recover || time <= s.b.t1) return null;
  const k = (s.b.frames * s.b.segs.length + s.b.pelIdx) * 7; return { x: s.b.out[k], z: s.b.out[k + 2] };
}

const tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tq3 = new THREE.Quaternion(), tp = new THREE.Vector3(), tp2 = new THREE.Vector3();
// ---- write the simulated pose into the actor's bones (call after the animation + IK have been applied, before the face)
export function applyRagdoll(model, root, project, id, time) {
  const s = state(project, id, time); if (!s || s.w <= 0) return false;
  const { b, w, f } = s, n = b.segs.length;
  root.updateMatrixWorld(true);
  const keep = w < 1 ? new Map() : null;                        // animated pose (for the blend back to standing)
  if (keep) for (const sg of b.segs) for (const e of sg.bone) keep.set(e.bone, { q: e.bone.quaternion.clone(), p: e.bone.position.clone() });
  // after recovery the body should blend toward the animation standing where it fell
  b.segs.forEach((sg, i) => {
    const k = (f * n + i) * 7, o = b.out;
    tq.set(o[k + 3], o[k + 4], o[k + 5], o[k + 6]); tp.set(o[k], o[k + 1], o[k + 2]);
    for (const e of sg.bone) {
      const bone = e.bone, par = bone.parent; if (!par) continue;
      par.updateWorldMatrix(true, false);
      tq2.copy(tq).multiply(e.rq);                                                     // desired world rotation of the bone
      par.getWorldQuaternion(tq3).invert(); tq2.premultiply(tq3);                        // -> local to its parent
      if (keep) { const k0 = keep.get(bone); bone.quaternion.copy(k0.q).slerp(tq2, w); } else bone.quaternion.copy(tq2);
      if (sg.n === 'pelvis') {                                                         // the hip carries the body through the world
        tp2.copy(e.rp).applyQuaternion(tq).add(tp); par.worldToLocal(tp2);
        if (keep) bone.position.copy(keep.get(bone).p).lerp(tp2, w); else bone.position.copy(tp2);
      }
      bone.updateMatrixWorld(true);
    }
  });
  return true;
}

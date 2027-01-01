// Bindings: things that follow other things.
//   project.attach: [{who:<prop>, to:<actor>|null, bone, off, rot, mode, anchor, blend, t}]   prop rides a bone (null = let go)
//   project.seats:  [{who:<actor>, car:<prop>, pos:[x,y,z m], yaw, t, enter, t1, exit}]       actor rides a vehicle
// Both are pure functions of time, so scrubbing, screenshots and MP4 export all agree.
import * as THREE from 'three';
import { evalPose } from './anim.js';
import { findObject } from './model.js';
import { bodies, findBone, propUnits, vehicleOf } from './bodies.js';

const D = Math.PI / 180;
const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
// rotate a local (x,z) offset by a world yaw (radians) the way three.js rotates about Y
export const rotY = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

// Target for reach/look given as an object: {id, bone?, off?}
//   with bone: a bone of actor `id` (rhand, lhand, head, neck, pelvis, spine2...), off = metres in the actor's own frame (x right/left, y up, z forward)
//   without bone: a point on prop/actor `id`, off = metres in that object's local frame (car: x left, y up, z forward)
export function bindTargetPos(project, t, time) {
  const o = findObject(project, t.id); if (!o) return null;
  let off = t.off || [0, 0, 0];
  if (t.wheel) { const v = vehicleOf(o); if (v && v.wheel && v.wheel[t.wheel]) off = v.wheel[t.wheel];
    if (off !== t.off && off.length) off = [off[0], off[1] + (t.wheel === 'l' ? 0.035 : -0.035) * Math.sin(time * 2.1 + t.id.length), off[2]]; }   // small steering corrections   // {"id":"car","wheel":"l"} = where the left hand holds the steering wheel
  if (t.bone || o.avatar) {
    const b = bodies.get(o.id); if (!b) return null;
    b.root.updateMatrixWorld(true);
    const bone = t.bone ? findBone(b.model, t.bone) : null;
    const p = new THREE.Vector3();
    if (bone) bone.getWorldPosition(p); else p.copy(b.root.position);
    const s = b.root.scale.x, [dx, dz] = rotY(off[0] * s, off[2] * s, b.root.rotation.y);
    return p.add(new THREE.Vector3(dx, off[1] * s, dz));
  }
  const q = evalPose(project, o.id, o.kind, time), u = propUnits(o, q), [dx, dz] = rotY(off[0] * u, off[2] * u, (q.ry || 0) * D);
  return new THREE.Vector3(q.px + dx, (q.py || 0) + off[1] * u, q.pz + dz);
}

// Where is seat `pos` (metres, car-local) of vehicle `carObj` at `time`?  -> {x,y,z,ry}
export function seatWorld(project, carObj, pos, time) {
  const cp = evalPose(project, carObj.id, 'prop', time), u = propUnits(carObj, cp), [dx, dz] = rotY(pos[0] * u, pos[2] * u, (cp.ry || 0) * D);
  return { x: cp.px + dx, y: (cp.py || 0) + pos[1] * u, z: cp.pz + dz, ry: cp.ry || 0 };
}

// Mutates an actor's pose so it sits in / follows its vehicle. Returns the seat weight (0 = free, 1 = fully seated).
export function seatPose(project, o, pose, time) {
  const list = project.seats; if (!list || !list.length) return 0;
  let best = 0;
  for (const e of list) {
    if (e.who !== o.id || time < e.t) continue;
    const car = findObject(project, e.car); if (!car) continue;
    const enterW = e.instant ? 1 : sm((time - e.t - (e.lead || 0)) / Math.max(0.01, (e.enter ?? 0.9) - (e.lead || 0)));
    const exitW = e.t1 != null ? sm((time - e.t1) / Math.max(0.01, e.exit ?? 0.9)) : 0;
    const w = enterW * (1 - exitW); if (w <= 0) continue;
    const s = seatWorld(project, car, e.pos, time);
    pose.px += (s.x - pose.px) * w; pose.pz += (s.z - pose.pz) * w;
    pose.py = (pose.py || 0) + (s.y - (pose.py || 0)) * w + Math.sin(Math.PI * Math.min(enterW, 1)) * (1 - exitW) * 0.12;      // hips lift over the door sill
    const target = s.ry + (e.yaw || 0), d = ((((target - pose.ry) % 360) + 540) % 360) - 180;
    pose.ry += d * w;
    best = Math.max(best, w);
  }
  return best;
}

// Seated actor: where do the feet go? (relative to the seat, so they rest on the footwell/pedals instead of hanging through the floor)
export function seatFeet(project, o, time) {
  const list = project.seats; if (!list || !list.length) return null;
  let best = null;
  for (const e of list) {
    if (e.who !== o.id || time < e.t) continue;
    const car = findObject(project, e.car); if (!car) continue;
    const veh = vehicleOf(car), rel = veh && veh.feet; if (!rel) continue;
    const enterW = e.instant ? 1 : sm((time - e.t - (e.lead || 0)) / Math.max(0.01, (e.enter ?? 0.9) - (e.lead || 0))), exitW = e.t1 != null ? sm((time - e.t1) / Math.max(0.01, e.exit ?? 0.9)) : 0;
    const w = enterW * (1 - exitW); if (w <= 0 || (best && best.w >= w)) continue;
    const at = (r) => { const q = seatWorld(project, car, [e.pos[0] + r[0], e.pos[1] + r[1], e.pos[2] + r[2]], time); return new THREE.Vector3(q.x, q.y, q.z); };
    best = { w, l: at(rel.l), r: at(rel.r) };
  }
  return best;
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _y = new THREE.Vector3(0, 1, 0);

// After every rig has been posed: move attached props onto their bones. Returns the set of prop ids now carried (to hide their shadows).
// Hand-overs (hand -> car seat, hand -> table) blend from where the prop WAS, so it never pops to its resting position in between.
export function applyAttachments(project, rigs, time) {
  const list = project.attach, carried = new Set(); if (!list || !list.length) return carried;
  const by = {};
  for (const e of list) (by[e.who] || (by[e.who] = [])).push(e);
  for (const who of Object.keys(by)) {
    const arr = by[who], rig = rigs.get(who); if (!rig) continue;
    let ci = -1;
    for (let k = 0; k < arr.length; k++) if (arr[k].t <= time + 1e-6) ci = k; else break;
    if (ci < 0) continue;
    const cur = arr[ci], prev = ci > 0 ? arr[ci - 1] : null;
    let w = sm((time - cur.t) / Math.max(0.01, cur.blend ?? 0.25));
    const here = cur.to ? attachedPose(project, rig, cur, time) : null;
    if (cur.to && !here) continue;
    if (here && !prev && rig.root.position.distanceTo(here.wp) > 2.5) w = 1;      // first pick-up from far away: snap to the hand instead of flying in
    // where the prop was before this entry took over
    let from = null;
    if (w < 1 && prev && prev.to) from = attachedPose(project, rig, prev, time);
    if (!cur.to) {                                                    // let go: ease from the hand to the keyed drop spot
      if (from && w < 1) { rig.root.position.lerp(from.wp, 1 - w); rig.root.quaternion.slerp(from.wq, 1 - w); }
      continue;
    }
    if (from) { rig.root.position.copy(from.wp); rig.root.quaternion.copy(from.wq); }   // start from the previous hold, not the keyed pose
    rig.root.position.lerp(here.wp, from ? w : w); rig.root.quaternion.slerp(here.wq, w);
    if (w > 0.5) carried.add(who);
  }
  return carried;
}

// world position + rotation of prop `rig` for attachment entry `cur` at `time` (or null if the holder is not there)
function attachedPose(project, rig, cur, time) {
  const body = bodies.get(cur.to), holder = findObject(project, cur.to); if (!holder) return null;
  const off = cur.off || [0, 0, 0];
  const needH = () => { if (rig._h == null) { rig.root.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(rig.root); rig._h = Math.max(0.001, bx.max.y - bx.min.y); } return rig._h; };
  const anchorOf = (a) => (a === 'top' ? -needH() * 0.92 : a === 'center' ? -needH() / 2 : 0);
  if (!holder.avatar) {                       // riding a prop: off = metres in the holder's local frame
    const q0 = evalPose(project, holder.id, holder.kind, time), u = propUnits(holder, q0), ry = (q0.ry || 0) * D, rot = Array.isArray(cur.rot) ? (cur.rot[1] || 0) : (cur.rot || 0);
    const [dx, dz] = rotY(off[0] * u, off[2] * u, ry);
    return { wq: new THREE.Quaternion().setFromAxisAngle(_y, ry + rot * D), wp: new THREE.Vector3(q0.px + dx, (q0.py || 0) + off[1] * u + anchorOf(cur.anchor), q0.pz + dz) };
  }
  if (!body) return null;
  const bone = findBone(body.model, cur.bone || 'rhand'); if (!bone) return null;
  body.root.updateMatrixWorld(true);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  bone.matrixWorld.decompose(p, q, s);
  const sc = body.root.scale.x;
  if (cur.mode === 'bone') {
    const r = Array.isArray(cur.rot) ? cur.rot : [0, 0, cur.rot || 0];
    return { wq: q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D))), wp: new THREE.Vector3(off[0] * s.x, off[1] * s.x, off[2] * s.x).applyQuaternion(q).add(p) };
  }
  if (cur.mode === 'palm') {                  // a phone, card or ticket: lies on the open hand with its face turned to the holder's eyes
    const side = /^l/i.test(cur.bone || 'rhand') ? 'l' : 'r', tip = findBone(body.model, side + ' finger2') || findBone(body.model, side + ' finger1'), head = findBone(body.model, 'head');
    const c = p.clone(); if (tip) c.lerp(tip.getWorldPosition(new THREE.Vector3()), 0.6);
    const n = (head ? head.getWorldPosition(new THREE.Vector3()) : c.clone().add(_y)).sub(c).normalize();           // screen (+y of the model)
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), z = up.negate(), x = new THREE.Vector3().crossVectors(n, z);
    const q2 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, z));
    // rest it ON the hand: lift it clear of the highest finger or thumb joint, so no finger ever pokes through
    let top = 0; const hand = findBone(body.model, side + ' hand'), at = new THREE.Vector3();
    if (hand) hand.traverse((b) => { if (b.isBone) top = Math.max(top, at.setFromMatrixPosition(b.matrixWorld).sub(c).dot(n)); });
    return { wq: q2, wp: c.addScaledVector(n, top + (0.018 + off[1]) * sc) };
  }
  // a bag or case hangs from the knuckles, not from the wrist, so the hand closes on its handle instead of sinking into it
  const grip = cur.anchor === 'top' && /hand/i.test(cur.bone || 'rhand') && findBone(body.model, (/^l/i.test(cur.bone || 'rhand') ? 'l' : 'r') + ' finger21');
  if (grip) { grip.getWorldPosition(p); p.y -= needH() * 0.08 - 0.02 * sc; }
  // a bottle or packet sits in front of the fingers, not through them (there is no curled-finger pose)
  if (cur.anchor === 'center' && /hand/i.test(cur.bone || 'rhand') && !cur.carry) {
    const hand = findBone(body.model, (/^l/i.test(cur.bone || 'rhand') ? 'l' : 'r') + ' hand'), mid = hand && findBone(body.model, (/^l/i.test(cur.bone || 'rhand') ? 'l' : 'r') + ' finger2');
    if (mid) {
      if (rig._half == null) { rig.root.updateMatrixWorld(true); const z = new THREE.Box3().setFromObject(rig.root).getSize(new THREE.Vector3()); rig._half = Math.min(z.x, z.z) / 2; }
      mid.getWorldPosition(p);
      const f = new THREE.Vector3(Math.sin(body.root.rotation.y), 0, Math.cos(body.root.rotation.y)), at = new THREE.Vector3(); let reach = 0;
      hand.traverse((b) => { if (b.isBone) reach = Math.max(reach, at.setFromMatrixPosition(b.matrixWorld).sub(p).dot(f)); });
      p.addScaledVector(f, reach + rig._half + 0.008 * sc);
    }
  }
  const yaw = body.root.rotation.y, rot = Array.isArray(cur.rot) ? (cur.rot[1] || 0) : (cur.rot || 0), [dx, dz] = rotY(off[0] * sc, off[2] * sc, yaw);
  return { wq: new THREE.Quaternion().setFromAxisAngle(_y, yaw + rot * D), wp: new THREE.Vector3(p.x + dx, p.y + off[1] * sc + anchorOf(cur.anchor), p.z + dz) };
}

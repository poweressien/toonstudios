// KEEPING A LIVE SHOT CLEAR. Before a shot is shown, the camera operator "rehearses" it: the whole shot is sampled in
// time (people walking, props driving past, bystanders) and at each moment a camera offset is chosen that keeps the faces
// visible and stops walls filling the picture. The offsets are then smoothed, so the camera glides and never jitters.
// Everything is a pure function of the scene, so scrubbing and exporting give the same frames.
import * as THREE from 'three';
import { evalPose } from './anim.js';
import { actionTime } from './timewarp.js';
import { applySim } from './physics.js';
import { carriedAt } from './attach.js';

const RAD = Math.PI / 180;
const half = (fov) => Math.tan((fov * RAD) / 2);
const UP = new THREE.Vector3(0, 1, 0);

// an offset from the ideal shot: turn around the subject (yaw), raise (lift), come closer with a wider lens (near)
export const moved = (v, o) => {
  const rel = v.pos.clone().sub(v.look).applyAxisAngle(UP, o.yaw * RAD).multiplyScalar(o.near), pos = v.look.clone().add(rel); pos.y += o.lift;
  return { pos, look: v.look, fov: o.near < 1 ? Math.min(100, (2 * Math.atan(half(v.fov) / o.near)) / RAD) : v.fov };
};
const KEEP = { yaw: 0, lift: 0, near: 1 };
const cost = (o) => Math.abs(o.yaw) / 15 + o.lift * 3 + (1 - o.near) * 10;
const change = (a, b) => Math.abs(a.yaw - b.yaw) / 15 + Math.abs(a.lift - b.lift) * 2 + Math.abs(a.near - b.near) * 6;
const CANDIDATES = [];
for (const lift of [0, 1, 2]) for (const near of [1, 0.75, 0.55]) for (const yaw of [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75]) CANDIDATES.push({ yaw, lift, near });
CANDIDATES.sort((a, b) => cost(a) - cost(b));

// ---------------------------------------------------------------- what can get in the way
const moves = (project, o) => !!o.phys || ['px', 'py', 'pz', 'ry'].some((ch) => { const k = (project.tracks[o.id] || {})[ch]; return k && k.some((x) => Math.abs(x.v - k[0].v) > 0.05); });
const isPerson = (o) => o.avatar || o.kind === 'critter';

function scan(stage, project, shot) {
  const ids = new Set([].concat(shot.target ?? [], shot.from ?? [], shot.to ?? []));
  const still = stage.setGroup && stage.setGroup.visible ? [stage.setGroup] : [], props = [], people = [];
  for (const o of project.objects) {
    const rig = stage.rigs.get(o.id); if (!rig || ids.has(o.id)) continue;
    if (isPerson(o)) people.push(o);
    else if (moves(project, o)) props.push({ o, rig });
    else still.push(rig.root);
  }
  const meshes = [], size = new THREE.Vector3(), box = new THREE.Box3();
  for (const root of still) {
    root.updateWorldMatrix(true, true);
    root.traverseVisible((n) => {
      if (!n.isMesh || n.isSkinnedMesh || ![].concat(n.material).some((m) => m && m.visible && !m.transparent && m.side !== THREE.BackSide)) return;
      if (box.setFromObject(n).getSize(size).y < 0.35) return;                 // floors, roads and markings never hide anybody
      meshes.push(n);
    });
  }
  for (const p of props) {                                                     // size of each moving prop, in its own frame
    p.rig.root.updateWorldMatrix(true, true);
    p.box = new THREE.Box3().setFromObject(p.rig.root).applyMatrix4(p.rig.root.matrixWorld.clone().invert());
    p.scale = p.rig.root.scale.clone();
  }
  return { meshes, props, people };
}

// the solid things at action time a: fixed meshes plus boxes for people and moving props
function worldAt(stage, project, seen, a, subs) {
  const boxes = [], dummy = new THREE.Object3D();
  const add = (box, matrix) => {
    const inv = matrix.clone().invert();
    if (!subs.some((s) => box.containsPoint(s.head.clone().applyMatrix4(inv)))) boxes.push({ box, inv });   // e.g. the car the subject sits in
  };
  for (const o of seen.people) {
    const p = evalPose(project, o.id, o.kind, a);
    add(new THREE.Box3(new THREE.Vector3(-0.55, 0, -0.55), new THREE.Vector3(0.55, 3.2, 0.55)), new THREE.Matrix4().makeTranslation(p.px, p.py, p.pz));
  }
  for (const { o, box, scale } of seen.props) {
    if (carriedAt(project, o.id, a)) continue;
    const p = evalPose(project, o.id, 'prop', a);
    if (o.phys && stage.sim && applySim(stage.sim, o.id, a, dummy)) dummy.updateMatrix();
    else { dummy.position.set(p.px, p.py, p.pz); dummy.rotation.set(0, (p.ry || 0) * RAD, 0); dummy.scale.copy(scale); dummy.updateMatrix(); }
    add(box, dummy.matrix.clone());
  }
  return boxes;
}

const ray = new THREE.Raycaster(), seg = new THREE.Ray();
function firstHit(meshes, boxes, from, to) {
  const d = to.clone().sub(from), len = d.length();
  ray.set(from, d.divideScalar(len)); ray.near = 0.05; ray.far = len;
  const h = ray.intersectObjects(meshes, false)[0];
  let best = h ? h.distance : null;
  for (const { box, inv } of boxes) {
    const a = from.clone().applyMatrix4(inv), b = to.clone().applyMatrix4(inv), l = b.distanceTo(a); if (l < 1e-6) continue;
    seg.set(a, b.sub(a).divideScalar(l));
    const p = box.containsPoint(a) ? a : seg.intersectBox(box, new THREE.Vector3()); if (!p) continue;
    const u = p.distanceTo(a) / l; if (u <= 1 && (best == null || u * len < best)) best = u * len;
  }
  return best;
}
// a face or chest is hidden, or the camera is inside something
function blocked(meshes, boxes, subs, pos) {
  for (const s of subs) {
    const chest = s.head.clone(); chest.y -= (s.top - s.feet.y) * 0.18;
    const side = new THREE.Vector3(s.head.z - pos.z, 0, pos.x - s.head.x).normalize().multiplyScalar(0.25);
    for (const p of [s.head, chest]) for (const c of [pos, pos.clone().add(side), pos.clone().sub(side)]) if (firstHit(meshes, boxes, p, c) != null || firstHit(meshes, boxes, c, p) != null) return true;
  }
  return false;
}
// share of the picture covered by things nearer than the subjects
const MAX_FILL = 0.07;
function fill(meshes, boxes, subs, v, aspect) {
  const f = v.look.clone().sub(v.pos).normalize(), right = new THREE.Vector3().crossVectors(f, UP).normalize(), up = new THREE.Vector3().crossVectors(right, f);
  const tv = half(v.fov), reach = Math.min(...subs.map((s) => v.pos.distanceTo(s.head))) * 0.85;
  let hit = 0; const NX = 12, NY = 8;
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
    const x = ((i + 0.5) / NX) * 2 - 1, y = ((j + 0.5) / NY) * 2 - 1;
    const dir = f.clone().addScaledVector(right, x * tv * aspect).addScaledVector(up, y * tv).normalize();
    if (firstHit(meshes, boxes, v.pos, v.pos.clone().addScaledVector(dir, reach)) != null) hit++;
  }
  return hit / (NX * NY);
}

// ---------------------------------------------------------------- the rehearsal
function rehearse(stage, project, shot, aspect, seen, solve, subjectOf) {
  const heights = new Map(), end = Math.max(shot.t, Math.min(shot.end ?? actionTime(project, project.duration), shot.t + 40));
  const ids = [].concat(shot.target ?? [], shot.from ?? [], shot.to ?? []);
  const busy = seen.props.length || [...ids, ...seen.people.map((o) => o.id)].some((id) => { const o = project.objects.find((x) => x.id === id); return o && moves(project, o); }) || shot.do === 'dollyzoom';
  const step = busy ? Math.max(0.3, (end - shot.t) / 60) : 0, n = busy ? Math.ceil((end - shot.t) / step - 1e-6) + 1 : 1;
  const moments = [], memos = new Map();
  const moment = (i) => {
    if (moments[i]) return moments[i];
    const a = shot.t + i * step, subs = [];
    const at = (st, pr, id) => {                        // a subject at time a (height as measured on the model)
      if (!heights.has(id)) { const now = subjectOf(st, pr, id); heights.set(id, now && { head: now.head.y - now.feet.y, top: now.top - now.feet.y }); }
      const h = heights.get(id); if (!h) return null;
      const o = pr.objects.find((x) => x.id === id), p = evalPose(pr, id, o.kind, a), feet = new THREE.Vector3(p.px, p.py, p.pz);
      const s = { feet, head: feet.clone().add(new THREE.Vector3(0, h.head, 0)), top: p.py + h.top }; subs.push(s); return s;
    };
    const v = solve(stage, project, shot, a, aspect, at);
    const boxes = v ? [0, -0.5, 0.5].slice(0, step ? 3 : 1).flatMap((k) => worldAt(stage, project, seen, Math.max(shot.t, a + k * step), subs)) : [];
    // moments where nothing has moved share their results
    const sig = v ? JSON.stringify([v.pos, v.look, subs.map((s) => s.head), boxes.map((b) => b.inv.elements)], (k, x) => (typeof x === 'number' ? Math.round(x * 20) : x)) : '';
    if (!memos.has(sig)) memos.set(sig, new Map());
    return (moments[i] = { v, subs, boxes, memo: memos.get(sig) });
  };
  const rate = (o, i) => {
    const m = moment(i); if (!m.v) return { ok: true, score: 0 };
    let r = m.memo.get(o); if (r) return r;
    const v = moved(m.v, o);
    if (blocked(seen.meshes, m.boxes, m.subs, v.pos)) r = { ok: false, score: 10 };
    else { const share = fill(seen.meshes, m.boxes, m.subs, v, aspect); r = { ok: share <= MAX_FILL, score: share }; }
    m.memo.set(o, r); return r;
  };
  const all = Array.from({ length: n }, (_, i) => i);
  if (all.every((i) => rate(KEEP, i).ok)) return { step: 0, offsets: [KEEP] };       // nothing in the way: the ideal shot
  // boxed in? also offer "stay on the line, come in front of what blocks it, widen the lens"
  const states = [...CANDIDATES], m0 = moment(all.find((i) => !rate(KEEP, i).ok));
  const full = m0.v.pos.distanceTo(m0.v.look), hit = Math.min(...m0.subs.map((s) => firstHit(seen.meshes, m0.boxes, s.head, m0.v.pos) ?? full));
  if (hit < full) states.push({ yaw: 0, lift: 0, near: Math.min(1, Math.max(0.6, hit - 0.45) / full) });
  // the whole path at once: the cheapest way through time that never turns, lifts or closes in faster than an operator could
  const price = (o, i) => { const r = rate(o, i); return cost(o) + (r.ok ? 0 : 100 + r.score * 100); };
  const reachable = (a, b) => Math.abs(a.yaw - b.yaw) <= 15 && Math.abs(a.lift - b.lift) <= 1 && Math.abs(a.near - b.near) <= 0.3;
  let best = states.map((o) => price(o, 0));
  const back = [];
  for (let i = 1; i < n; i++) {
    const from = [];
    best = states.map((o, j) => {
      let low = Infinity, k0 = j;
      states.forEach((p, k) => { if (reachable(o, p)) { const c = best[k] + change(o, p) * 1.5; if (c < low) { low = c; k0 = k; } } });
      from[j] = k0;
      return low + price(o, i);
    });
    back[i] = from;
  }
  let j = best.indexOf(Math.min(...best));
  const plan = [];
  for (let i = n - 1; i >= 0; i--) { plan[i] = states[j]; if (i) j = back[i][j]; }
  // soften the corners (moves a point by at most half a step)
  const offsets = plan.map((o, i) => {
    const a = plan[Math.max(0, i - 1)], b = plan[Math.min(n - 1, i + 1)], mix = (k) => (a[k] + 2 * o[k] + b[k]) / 4;
    return { yaw: mix('yaw'), lift: mix('lift'), near: mix('near') };
  });
  return { step, offsets };
}

const plans = new WeakMap();
// cheap "has anything changed?" stamp, checked every frame; the costly scan and rehearsal only run when it has
function stamp(stage, project, shot, aspect) {
  let meshes = 0; const count = (n) => { if (n.isMesh) meshes++; };
  if (stage.setGroup) stage.setGroup.traverse(count);
  for (const rig of stage.rigs.values()) rig.root.traverse(count);             // models that finish loading add meshes
  return JSON.stringify([aspect, stage.builds, meshes, stage.setGroup && stage.setGroup.visible, project.duration, project.warp, project.tracks, stage.simKey, shot.end]);
}
export function clearOffset(stage, project, shot, time, aspect, solve, subjectOf) {
  if (shot.avoid === false) return KEEP;
  const key = stamp(stage, project, shot, aspect);
  let p = plans.get(shot);
  if (!p || p.key !== key) {
    const seen = scan(stage, project, shot);
    p = { key, ...(seen.meshes.length || seen.props.length || seen.people.length ? rehearse(stage, project, shot, aspect, seen, solve, subjectOf) : { step: 0, offsets: [KEEP] }) };
    plans.set(shot, p);
  }
  const last = p.offsets.length - 1, x = p.step ? Math.max(0, Math.min(last, (time - shot.t) / p.step)) : 0, i = Math.floor(x), u = x - i;
  const a = p.offsets[i], b = p.offsets[Math.min(last, i + 1)];
  return { yaw: a.yaw + (b.yaw - a.yaw) * u, lift: a.lift + (b.lift - a.lift) * u, near: a.near + (b.near - a.near) * u };
}

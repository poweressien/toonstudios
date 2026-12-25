// LIVE CAMERA SHOTS (framing helper, over the shoulder, dolly zoom) and FOCUS. Worked out at render time from the real
// models, so they fit any character height, follow people who move, and adapt to landscape or portrait frames.
import * as THREE from 'three';
import { evalPose } from './anim.js';
import { clearOffset, moved } from './avoid.js';
import { escapeSolids } from './guard.js';

const RAD = Math.PI / 180;
const ACTOR_SCALE = 1.75;
const smooth = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const half = (fov) => Math.tan((fov * RAD) / 2);

// where a subject's feet, head and top are right now
export function subjectOf(stage, project, id) {
  const rig = stage.rigs.get(id); if (!rig) return null;
  rig.root.updateWorldMatrix(true, true);
  if (rig._headBone === undefined) { rig._headBone = null; rig.root.traverse((n) => { if (!rig._headBone && n.isBone && /head$/i.test(n.name)) rig._headBone = n; }); }
  const feet = rig.root.position.clone();
  if (rig._headBone) {
    const head = rig._headBone.getWorldPosition(new THREE.Vector3());
    return { feet, head, top: head.y + (head.y - feet.y) * 0.13 };
  }
  const box = new THREE.Box3().setFromObject(rig.root), c = box.getCenter(new THREE.Vector3());
  return { feet: new THREE.Vector3(c.x, box.min.y, c.z), head: new THREE.Vector3(c.x, box.min.y + (box.max.y - box.min.y) * 0.85, c.z), top: box.max.y };
}

// part of the body each shot size shows: [bottom, top] as fractions of the subject's height
export const SHOTS = { extreme: [0.84, 1.04], close: [0.72, 1.08], medium: [0.48, 1.12], full: [-0.08, 1.12], wide: [-0.45, 1.65] };

// camera that fits the subjects: {pos, look, fov}
function framing(subs, facing, o, fov, aspect) {
  const [lo, hi] = SHOTS[o.shot] || SHOTS.medium;
  let bottom = Infinity, top = -Infinity;
  const c = new THREE.Vector3();
  for (const s of subs) { const H = s.top - s.feet.y; bottom = Math.min(bottom, s.feet.y + H * lo); top = Math.max(top, s.feet.y + H * hi); c.add(s.head); }
  c.divideScalar(subs.length); c.y = (bottom + top) / 2;
  let base = facing, angle = o.angle ?? 0;
  if (subs.length > 1) { const a = subs[0].head, b = subs[subs.length - 1].head; base = Math.atan2(b.x - a.x, b.z - a.z) / RAD; angle = o.angle ?? 90; }
  const yaw = (base + angle) * RAD, dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), right = new THREE.Vector3(dir.z, 0, -dir.x);
  let wide = 0, near = 0;
  for (const s of subs) { const rel = s.head.clone().sub(c); wide = Math.max(wide, Math.abs(rel.dot(right))); near = Math.max(near, rel.dot(dir)); }
  const vertical = (top - bottom) / 2 / half(fov);
  const horizontal = subs.length > 1 ? (wide + 0.7) / (half(fov) * aspect) + near : 0;
  const pos = c.clone().addScaledVector(dir, Math.max(vertical, horizontal));
  return { pos, look: c, fov };
}

function solve(stage, project, shot, time, aspect, subject = subjectOf) {
  if (shot.do === 'ots') {
    const a = subject(stage, project, shot.from), b = subject(stage, project, shot.to); if (!a || !b) return null;
    const fov = shot.fov ?? 32, dir = new THREE.Vector3(b.head.x - a.head.x, 0, b.head.z - a.head.z).normalize();
    const right = new THREE.Vector3(-dir.z, 0, dir.x), back = shot.dist ?? 1.9;
    const off = Math.min(shot.offset ?? 0.75, back * half(fov) * aspect * 0.8);       // keeps the near shoulder inside tall (9:16) frames
    const pos = a.head.clone().addScaledVector(dir, -back).addScaledVector(right, shot.side === 'left' ? -off : off); pos.y += 0.2;
    const look = b.head.clone(); look.y -= 0.15;
    return { pos, look, fov };
  }
  const subs = [].concat(shot.target).map((id) => subject(stage, project, id)).filter(Boolean); if (!subs.length) return null;
  const seated = (project.seats || []).some((x) => x.who === [].concat(shot.target)[0] && x.t <= time);
  const liveRig = stage.rigs.get([].concat(shot.target)[0]);
  const facing = seated && liveRig ? liveRig.root.rotation.y / RAD : shot.facing || 0;
  if (shot.do === 'selfie') {                    // the lens is the phone: at arm's length, a little to the left and above
    const s = subs[0], H = (s.top - s.feet.y), a = facing * RAD, fwd = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const reach = (shot.dist ?? 1) * ACTOR_SCALE * 0.82, sway = Math.sin(time * 2.3) * 0.015;
    const pos = s.head.clone().addScaledVector(fwd, reach).addScaledVector(left, reach * 0.3 + sway); pos.y += reach * 0.34;
    const look = s.head.clone(); look.y -= Math.min(0.2, H * 0.05);
    return { pos, look, fov: shot.fov ?? 44 };
  }
  if (shot.do === 'dollyzoom') {                 // the lens changes while the camera moves so the subject keeps its size
    const u = smooth((time - shot.t) / shot.dur), f0 = shot.from ?? 45, f1 = shot.fov ?? 20;
    return framing(subs, facing, shot, f0 + (f1 - f0) * u, aspect);
  }
  return framing(subs, facing, shot, shot.fov ?? 34, aspect);
}

export function liveShot(stage, project, time, aspect) {
  Object.defineProperty(project, 'stageRigs', { value: stage.rigs, configurable: true, writable: true });
  let cur = null;
  for (const s of project.shots || []) if (s.t <= time + 1e-6) cur = s;
  if (!cur || (cur.end != null && time >= cur.end - 1e-6)) return null;
  let v = solve(stage, project, cur, time, aspect); if (!v) return null;
  v = moved(v, clearOffset(stage, project, cur, time, aspect, solve, subjectOf));
  for (const p of cur.punch || []) if (time >= p.t) v.fov += (p.fov - v.fov) * smooth((time - p.t) / p.dur);   // crash zoom on top of a live shot
  const see = [].concat(cur.do === 'ots' ? [cur.to] : cur.target || []).map((id) => stage.rigs.get(id)).filter(Boolean).map((r) => r.root.position.clone().add(new THREE.Vector3(0, 2.3, 0)));
  return escapeSolids(stage, project, { ...v, subjects: [].concat(cur.target || [], cur.from || [], cur.to || []), see: see.length ? see : null, close: cur.do === 'selfie' });
}

// focus distance and blur strength at this moment; a new focus command glides ("rack focus") from the previous one
export function focusAt(stage, project, time, camPos) {
  const distOf = (e) => {
    if (typeof e.target === 'number') return e.target;
    if (Array.isArray(e.target)) return camPos.distanceTo(new THREE.Vector3(...e.target));
    const s = e.target != null && subjectOf(stage, project, e.target);
    return s ? camPos.distanceTo(s.head) : null;
  };
  let dist = null, blur = 0;
  for (const e of project.focus || []) {
    if (e.t > time + 1e-6) break;
    const u = e.dur > 0 ? smooth((time - e.t) / e.dur) : 1, d = e.off ? dist : distOf(e);
    if (d != null) dist = dist == null ? d : dist + (d - dist) * u;
    blur += ((e.off ? 0 : e.blur) - blur) * (dist == null ? 1 : u);
  }
  return dist != null && blur > 0.005 ? { dist, blur } : null;
}

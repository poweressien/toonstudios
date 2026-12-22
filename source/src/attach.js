// Things attached to other things, as pure functions of time: carried props, people seated in vehicles, car doors, wheels.
// project.carries = [{who, prop, t, t1, hand:'r'|'l'|'both', style, blend, off:[x,y,z], rot:[0,yaw,roll], put:[x,z,(y)]}]
// project.vseats   = [{who, car, seat, t0, t1}]        project.vdoors = [{car, side:'l'|'r', t, tc}]
import * as THREE from 'three';
import { evalPose } from './anim.js';
import { handPos } from './rigfx.js';

const D = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0);
const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const lerpAng = (a, b, k) => a + ((((b - a) % 360) + 540) % 360 - 180) * k;
export const rotXZ = (x, z, ryDeg) => { const a = ryDeg * D, c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, -x * s + z * c]; };

// ---- seats. car local frame: +z forward, +x the car's LEFT (driver side). dims = {minx,maxx,minz,maxz,h} of the car at scale 1.
export const SEATS = { driver: [1, 0.10], front: [-1, 0.10], 'rear-left': [1, -0.24], 'rear-right': [-1, -0.24], passenger: [-1, 0.10] };
export function seatOffset(d, seat) {
  const [side, zf] = SEATS[seat] || SEATS.driver, W = d.maxx - d.minx, L = d.maxz - d.minz;
  return [side * W * 0.22 + (d.maxx + d.minx) / 2, d.seatY ?? -0.15, (d.maxz + d.minz) / 2 + L * zf];
}
export function applySeats(stage, project, poses, time) {
  for (const s of project.vseats || []) {
    if (time < s.t0 || (s.t1 != null && time >= s.t1)) continue;
    const car = stage.rigs.get(s.car), cp = poses.get(s.car), ap = poses.get(s.who); if (!car || !cp || !ap || !car.dims) continue;
    const off = seatOffset(car.dims, s.seat), sc = cp.s ?? 1, [wx, wz] = rotXZ(off[0] * sc, off[2] * sc, cp.ry || 0);
    let k = sm((time - s.t0) / 0.7); if (s.t1 != null) k = Math.min(k, sm((s.t1 - time) / 0.6));
    ap.px = lerp(ap.px, cp.px + wx, k); ap.pz = lerp(ap.pz, cp.pz + wz, k); ap.py = lerp(ap.py, (cp.py || 0) + off[1] * sc, k);
    ap.ry = lerpAng(ap.ry, (cp.ry || 0) + (s.rot || 0), k); ap.seated = k;
  }
}
export const seatedAt = (project, id, time) => (project.vseats || []).some((s) => s.who === id && time >= s.t0 + 0.3 && (s.t1 == null || time < s.t1 - 0.3));

// ---- doors and wheels on a vehicle rig
function ensureDoors(rig, o) {
  if (rig.doors || !rig.dims) return rig.doors;
  const d = rig.dims, L = d.maxz - d.minz, H = d.h, W = d.maxx - d.minx;
  let col = o.doorColor || null;
  const sample = (im, strict) => { const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 24, 24); const px = g.getImageData(0, 0, 24, 24).data; let r = 0, gg = 0, b = 0, w = 0; for (let i = 0; i < px.length; i += 4) { const mx = Math.max(px[i], px[i + 1], px[i + 2]), mn = Math.min(px[i], px[i + 1], px[i + 2]), sat = (mx - mn) / (mx || 1), k = strict ? (sat > 0.45 && mx > 90 ? sat : 0) : 1; r += px[i] * k; gg += px[i + 1] * k; b += px[i + 2] * k; w += k; } return w > 0 ? '#' + new THREE.Color(r / w / 255, gg / w / 255, b / w / 255).getHexString() : null; };
  try {
    const meshes = []; rig.root.traverse((n) => { if (n.isMesh && n.material) meshes.push(n); });
    const named = meshes.find((n) => /paint|body/i.test((n.name || '') + ' ' + (n.parent && n.parent.name || '') + ' ' + (n.material.name || '')));
    for (const [n, strict] of [[named, false], ...meshes.map((m) => [m, true])]) {
      if (col || !n) continue; const m = n.material;
      if (m.map && m.map.image) col = sample(m.map.image, strict); else if (m.color && n === named) col = '#' + m.color.getHexString();
    }
  } catch (e) { /* default colour */ }
  const paint = new THREE.MeshStandardMaterial({ color: col || '#b8bcc4', roughness: 0.45, metalness: 0.3 }), glass = new THREE.MeshStandardMaterial({ color: '#6c8aa0', roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.55 });
  rig.doors = {};
  for (const side of ['l', 'r']) {
    const sg = side === 'l' ? 1 : -1, pivot = new THREE.Group(), dl = L * 0.30;
    pivot.position.set((side === 'l' ? d.maxx : d.minx) - sg * 0.02, 0, d.minz + L * 0.60);                    // hinge at the door's front edge
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.07, H * 0.34, dl), paint); lower.position.set(sg * 0.03, H * 0.32, -dl / 2);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.05, H * 0.26, dl * 0.92), glass); upper.position.set(sg * 0.02, H * 0.62, -dl * 0.46);
    for (const m of [lower, upper]) { m.castShadow = true; pivot.add(m); }
    pivot.visible = false; rig.root.add(pivot); rig.doors[side] = pivot; void W;
  }
  return rig.doors;
}
export const doorAngle = (project, carId, side, time) => {
  let a = 0;
  for (const e of project.vdoors || []) if (e.car === carId && e.side === side) a = Math.max(a, 62 * (sm((time - e.t) / 0.5) - sm((time - e.tc) / 0.5)));
  return a;
};
export function travelled(project, id, time, fps = 12) {     // SIGNED distance rolled by `time`: forward adds, reversing subtracts
  let prev = null, d = 0;
  const step = (t) => {
    const p = evalPose(project, id, 'prop', t);
    if (prev) { const a = (p.ry || 0) * D; d += (p.px - prev.px) * Math.sin(a) + (p.pz - prev.pz) * Math.cos(a); }
    prev = p;
  };
  for (let i = 0; i / fps < time; i++) step(i / fps);
  step(time);
  return d;
}
export function applyVehicle(rig, o, project, pose, time) {
  if (!rig || !rig.dims) return;
  const hasDoor = (project.vdoors || []).some((e) => e.car === o.id);
  if (hasDoor) { const dr = ensureDoors(rig, o); for (const side of ['l', 'r']) { const a = doorAngle(project, o.id, side, time); dr[side].visible = a > 0.5; dr[side].rotation.y = -(side === 'l' ? 1 : -1) * a * D; } }
  if (rig.useEnv) rig.wheels = [];                 // catalog vehicles (proc-car, ferrari, kv-*) already spin their own wheels (actor.js)
  if (rig.wheels === undefined) { rig.wheels = []; rig.root.traverse((n) => { if (/wheel/i.test(n.name || '') && n.children.length === 0 && n.isMesh) { const b = new THREE.Box3().setFromObject(n); rig.wheels.push({ n, r: Math.max(0.05, (b.max.y - b.min.y) / 2), front: /front/i.test(n.name) }); n.rotation.order = 'YXZ'; } }); }
  if (rig.wheels.length) {
    const d = travelled(project, o.id, time), a = evalPose(project, o.id, 'prop', time).ry, b = evalPose(project, o.id, 'prop', time + 0.15).ry;
    const gear = travelled(project, o.id, time + 0.15) < d ? -1 : 1;             // reversing flips which way the wheels point
    const steer = gear * Math.max(-0.5, Math.min(0.5, (((b - a + 540) % 360) - 180) * D * 3));
    for (const w of rig.wheels) { w.n.rotation.x = d / w.r; if (w.front) w.n.rotation.y = steer; }
  }
}

// ---- carrying
export const carriedAt = (project, id, time) => (project.carries || []).some((e) => e.prop === id && time >= e.t);
export function applyCarries(stage, project, poses, time) {
  const base = new Map();                                               // prop id -> pose after the entries before this one (so hand-offs chain)
  for (const e of [...(project.carries || [])].sort((a, b) => a.t - b.t)) {
    if (time < e.t - 1e-6) continue;
    const prop = stage.rigs.get(e.prop), pp = poses.get(e.prop), actor = stage.rigs.get(e.who), ap = poses.get(e.who);
    if (!prop || !pp || !actor || !actor.model || !ap) continue;
    const bl = e.blend ?? 0.4, hand = handPos(actor.model, actor.root, e.hand || 'r'); if (!hand) continue;
    if (prop.cy === undefined) { try { prop.apply(pp, time, project); prop.root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(prop.root); prop.cy = (b.min.y + b.max.y) / 2 - prop.root.position.y; } catch (er) { prop.cy = 0.3; } prop.cy = prop.cy / Math.max(0.05, pp.s ?? 1); }
    const [ox, oy, oz] = e.off || [0, 0, 0], [rx, rry, rz] = e.rot || [0, 0, 0];
    const [dx, dz] = rotXZ(-ox, oz, ap.ry), sc = pp.s ?? 1, top = e.anchor ? e.anchor === 'top' : e.style === 'side';   // off: [right, up, forward] in the carrier's frame
    const held = { px: hand.x + dx, pz: hand.z + dz, py: hand.y + oy - prop.cy * sc * (top ? 2 : 1), ry: ap.ry + rry, rz, rx };
    const from = base.get(e.prop) || { ...pp };
    let out;
    if (e.t1 == null || time < e.t1) out = mix(from, held, sm((time - e.t) / bl));
    else {
      const put = e.put || [ap.px, ap.pz], b = sm((time - e.t1) / bl);
      out = { ...held, px: lerp(held.px, put[0], b), pz: lerp(held.pz, put[1], b), py: lerp(held.py, put[2] ?? 0, b * b), rz: lerp(held.rz, 0, b), rx: 0 };
    }
    base.set(e.prop, out);
  }
  for (const [id, out] of base) Object.assign(poses.get(id), out);
}
function mix(a, b, k) { return { px: lerp(a.px, b.px, k), pz: lerp(a.pz, b.pz, k), py: lerp(a.py || 0, b.py, k), ry: lerpAng(a.ry || 0, b.ry, k), rz: lerp(a.rz || 0, b.rz, k), rx: b.rx * k }; }
export { UP };

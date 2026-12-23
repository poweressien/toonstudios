// Procedural props built in code (no GLB needed). Use as {"glb":"proc-car"} / {"glb":"proc-briefcase"} like any kit prop.
// Everything is modelled in METRES; the group is scaled by ACTOR_UNITS * gscale, so offsets in commands are metres too.
//   proc-car:        sedan with transparent glass, interior, seats, steering wheel, lights, spinning wheels.
//                    Front = +z, driver (left-hand drive) at local +x. "color" sets the paint.
//   proc-briefcase:  leather attache case with handle and clasps. Long side along z (hangs parallel to the body when carried).
import { buildStreet } from './street.js';
import * as THREE from 'three';
import { ACTOR_UNITS, PROC_VEHICLE } from './bodies.js';
import { evalPose } from './anim.js';
import { PRESETS as SHAPE_PRESETS } from './shapes.js';
import { ENV_KIT } from './envkit.js';

const D = Math.PI / 180;

// seat anchors / hand targets live in bodies.js (PROC_VEHICLE) so kit cars can define their own; re-exported here for convenience
export const CAR_SEATS = PROC_VEHICLE.seats;
export const CAR_WHEEL = PROC_VEHICLE.wheel;
export const DOOR_OPEN_DEG = 68;

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...o });
const box = (w, h, d, x, y, z, m) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); return mesh; };
// 2D profile in (z, y) pulled across the car's width
function profile(pts, width, m, bevel = 0.04) {
  const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1 });
  g.translate(0, 0, -width / 2); g.rotateY(-Math.PI / 2);
  return new THREE.Mesh(g, m);
}
// a bar between two (z,y) points at side x
function bar(a, b, x, t, m) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), mesh = new THREE.Mesh(new THREE.BoxGeometry(t, t, len), m);
  mesh.position.set(x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2); mesh.rotation.x = -Math.atan2(b[1] - a[1], b[0] - a[0]); return mesh;
}

// a flat slab between two (z,y) points spanning the car's width (windscreen, rear glass)
function slab(a, b, width, t, m) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), mesh = new THREE.Mesh(new THREE.BoxGeometry(width, t, len), m);
  mesh.position.set(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2); mesh.rotation.x = -Math.atan2(b[1] - a[1], b[0] - a[0]); return mesh;
}

function buildCar(o, g) {
  const paint = mat(o.color || '#1b3a8a', { roughness: 0.32, metalness: 0.35 });
  const dark = mat('#15161a', { roughness: 0.7 }), grey = mat('#3a3d44', { roughness: 0.8 });
  const glass = mat('#9cc4de', { transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const chrome = mat('#c9ccd2', { roughness: 0.25, metalness: 0.8 });
  const fabric = mat('#2b2d33', { roughness: 0.95 });
  // body shell + glass greenhouse + roof
  g.add(profile([[-2.12, 0.32], [-2.2, 0.62], [-2.12, 0.9], [-1.0, 0.98], [1.15, 0.98], [1.9, 0.86], [2.2, 0.66], [2.15, 0.34]], 1.78, paint));
  g.add(slab([0.62, 1.5], [1.22, 0.98], 1.56, 0.015, glass));       // windscreen
  g.add(slab([-0.82, 1.5], [-1.12, 0.98], 1.56, 0.015, glass));     // rear glass
  g.add(profile([[-0.88, 1.5], [0.66, 1.5], [0.66, 1.56], [-0.88, 1.56]], 1.6, paint, 0.02));   // roof
  for (const sx of [-0.79, 0.79]) { g.add(bar([0.62, 1.5], [1.22, 0.98], sx, 0.07, paint)); g.add(bar([-0.82, 1.5], [-1.12, 0.98], sx, 0.07, paint)); g.add(bar([-0.1, 1.5], [-0.1, 0.98], sx, 0.06, paint)); }
  // interior: dash, wheel, seats
  g.add(box(1.5, 0.2, 0.3, 0, 1.08, 0.98, dark));
  const sw = new THREE.Group(); sw.position.set(0.42, 1.1, 0.56); sw.rotation.order = 'XZY'; sw.rotation.x = 0.47;
  sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 28), dark)); sw.add(box(0.08, 0.08, 0.03, 0, 0, 0, chrome));
  g.add(sw); g.add(box(0.04, 0.04, 0.28, 0.42, 1.0, 0.74, dark));
  for (const sx of [0.42, -0.42]) {
    g.add(box(0.5, 0.14, 0.5, sx, 0.52, 0.05, fabric));
    const back = box(0.5, 0.62, 0.12, sx, 0.9, -0.22, fabric); back.rotation.x = -0.18; g.add(back);
    g.add(box(0.2, 0.2, 0.1, sx, 1.3, -0.27, fabric));
  }
  g.add(box(1.5, 0.14, 0.5, 0, 0.52, -0.95, fabric)); const rb = box(1.5, 0.55, 0.12, 0, 0.9, -1.3, fabric); rb.rotation.x = -0.18; g.add(rb);
  // outside detail + four hinged doors (hinge at the front edge, swing out; names = seat names)
  const doors = {};
  const mkDoor = (name, side, hz, len, win) => {
    const d = new THREE.Group(); d.position.set(side * 0.935, 0, hz);
    d.add(box(0.05, 0.58, len, 0, 0.69, -len / 2, paint));                         // lower panel
    d.add(profile(win, 0.02, glass, 0.004));                                       // window
    d.add(box(0.025, 0.03, 0.16, side * 0.03, 0.9, -len + 0.18, chrome));          // handle
    d.add(box(0.012, 0.58, 0.012, 0, 0.69, -len, dark));                           // rear seam
    g.add(d); doors[name] = { grp: d, side };
  };
  mkDoor('driver', 1, 1.1, 1.2, [[-0.02, 0.98], [-0.43, 1.46], [-1.16, 1.46], [-1.16, 0.98]]);
  mkDoor('passenger', -1, 1.1, 1.2, [[-0.02, 0.98], [-0.43, 1.46], [-1.16, 1.46], [-1.16, 0.98]]);
  mkDoor('rear_left', 1, -0.1, 1.0, [[-0.02, 0.98], [-0.02, 1.46], [-0.74, 1.46], [-1.02, 0.98]]);
  mkDoor('rear_right', -1, -0.1, 1.0, [[-0.02, 0.98], [-0.02, 1.46], [-0.74, 1.46], [-1.02, 0.98]]);
  for (const sx of [-1, 1]) g.add(box(0.2, 0.1, 0.12, sx * 1.07, 1.06, 0.72, paint));   // mirrors
  g.add(box(0.38, 0.12, 0.06, 0.6, 0.78, 2.2, mat('#fff6d8', { emissive: '#fff0b0', emissiveIntensity: 0.6 })));
  g.add(box(0.38, 0.12, 0.06, -0.6, 0.78, 2.2, mat('#fff6d8', { emissive: '#fff0b0', emissiveIntensity: 0.6 })));
  for (const sx of [0.62, -0.62]) g.add(box(0.36, 0.1, 0.05, sx, 0.84, -2.2, mat('#b01020', { emissive: '#600010', emissiveIntensity: 0.5 })));
  g.add(box(0.8, 0.14, 0.05, 0, 0.62, 2.2, dark)); g.add(box(1.85, 0.16, 0.2, 0, 0.44, 2.13, grey)); g.add(box(1.85, 0.16, 0.2, 0, 0.44, -2.13, grey));
  g.add(box(0.45, 0.12, 0.02, 0, 0.56, -2.23, mat('#f2f2f2')));
  // wheels (spin with the car's travel) + dark arches
  const wheels = [];
  for (const sx of [-1, 1]) for (const z of [1.38, -1.3]) {
    const arch = new THREE.Mesh(new THREE.CircleGeometry(0.4, 24), dark); arch.position.set(sx * 0.935, 0.36, z); arch.rotation.y = sx * Math.PI / 2; g.add(arch);
    const w = new THREE.Group(); w.position.set(sx * 0.83, 0.33, z);
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.26, 24), dark); tyre.rotation.z = Math.PI / 2; w.add(tyre);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.27, 12), chrome); rim.rotation.z = Math.PI / 2; w.add(rim);
    w.add(box(0.28, 0.06, 0.34, 0, 0, 0, chrome));
    w.rotation.order = 'YXZ'; w.userData.front = z > 0;
    g.add(w); wheels.push(w);
  }
  // body group: everything except the wheels rides on a pivot at axle height so the body can pitch (brake dive / launch squat), roll in turns and bounce on the road
  const tilt = new THREE.Group(), PIV = 0.35; tilt.position.y = PIV;
  for (const ch of g.children.slice()) { if (wheels.includes(ch)) continue; ch.position.y -= PIV; tilt.add(ch); }
  g.add(tilt);
  return { wheels, sw, doors, tilt, radius: 3.2, env: 0.85 };
}


// ---- proc-shape: a prop built from "parts" so any object (building, table, robot, tower, car body...) can be authored from JSON and edited later.
// part = {id, type:box|sphere|cylinder|cone|torus|capsule|prism|plane, size:[x,y,z] (metres; sphere/cylinder/cone use x=diameter,y=height), at:[x,y,z], rot:[deg x,y,z],
//         color, metal, rough, glass(0-1 opacity), emissive, hidden}
const SHAPES = {
  box: (s) => new THREE.BoxGeometry(s[0], s[1], s[2]),
  sphere: (s) => new THREE.SphereGeometry(0.5, 28, 18).scale(s[0], s[1] ?? s[0], s[2] ?? s[0]),
  cylinder: (s) => new THREE.CylinderGeometry(s[0] / 2, s[0] / 2, s[1], 28).scale(1, 1, (s[2] ?? s[0]) / s[0]),
  cone: (s) => new THREE.ConeGeometry(s[0] / 2, s[1], 28).scale(1, 1, (s[2] ?? s[0]) / s[0]),
  torus: (s) => new THREE.TorusGeometry(s[0] / 2, (s[1] ?? s[0] * 0.15) / 2, 12, 32),
  capsule: (s) => new THREE.CapsuleGeometry(s[0] / 2, Math.max(0.001, s[1] - s[0]), 6, 16),
  prism: (s) => { const sh = new THREE.Shape([[-s[0] / 2, 0], [s[0] / 2, 0], [0, s[1]]].map((q) => new THREE.Vector2(q[0], q[1]))); const g = new THREE.ExtrudeGeometry(sh, { depth: s[2] ?? s[0], bevelEnabled: false }); g.translate(0, -s[1] / 2, -(s[2] ?? s[0]) / 2); return g; },
  plane: (s) => new THREE.PlaneGeometry(s[0], s[1]).rotateX(-Math.PI / 2),
};
function buildShape(o, g) {
  const meshes = {};
  const pre = o.preset && SHAPE_PRESETS[o.preset] ? SHAPE_PRESETS[o.preset](o) : [];
  [...pre, ...(o.parts || []), ...expandCompose(o)].forEach((pt, i) => {
    const mk = SHAPES[pt.type || 'box'] || SHAPES.box, sz = typeof pt.size === 'number' ? [pt.size, pt.size, pt.size] : (pt.size || [1, 1, 1]);
    const mopts = { roughness: pt.rough ?? 0.55, metalness: pt.metal ?? 0.1, ...(pt.glass != null ? { transparent: true, opacity: pt.glass, depthWrite: false } : {}), ...(pt.emissive ? { emissive: pt.emissive, emissiveIntensity: pt.emissiveIntensity ?? 0.8 } : {}) };
    const m = mat(pt.color || '#9aa0a8', mopts);
    const mesh = new THREE.Mesh(mk(sz), m);
    const base = { at: pt.at || [0, 0, 0], rot: pt.rot || [0, 0, 0], scale: 1, color: new THREE.Color(pt.color || '#9aa0a8'), show: !pt.hidden };
    mesh.userData.base = base; mesh.userData.group = pt.group; const nm = pt.id || 'p' + i; meshes[nm] = mesh; g.add(mesh);
    mesh.position.set(...base.at); mesh.rotation.set(base.rot[0] * D, base.rot[1] * D, base.rot[2] * D); mesh.visible = base.show;
    if (pt.glass != null && (pt.type || 'box') === 'box' && pt.shatter !== false) {        // glass panes carry hidden shards that appear on "shatter" / "destroy"
      const thin = sz.indexOf(Math.min(...sz)), ax = [0, 1, 2].filter((k) => k !== thin), cols = 5, rows = 4, rr = mulberry(nm + 'shards');
      mesh.userData.shards = [];
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        const s3 = [...sz]; s3[ax[0]] = sz[ax[0]] / cols * (0.8 + rr() * 0.25); s3[ax[1]] = sz[ax[1]] / rows * (0.8 + rr() * 0.25);
        const sh = new THREE.Mesh(new THREE.BoxGeometry(...s3), mat(pt.color || '#bfe3ff', mopts)); const p3 = [0, 0, 0];
        p3[ax[0]] = (c + 0.5 - cols / 2) * sz[ax[0]] / cols; p3[ax[1]] = (r + 0.5 - rows / 2) * sz[ax[1]] / rows; sh.position.set(...p3); sh.rotation[['x', 'y', 'z'][thin]] = (rr() - 0.5) * 0.5; sh.visible = false;
        sh.userData.p3 = p3; sh.userData.half = Math.min(...s3) / 2; mesh.add(sh); mesh.userData.shards.push(sh);
      }
    }
  });
  return { shapes: meshes, radius: o.radius || 3 };
}
// compose: [{id, preset|parts, at:[x,y,z], rot:[0,deg,0] (or ry), scale, color, size}] -> one object made of several (parts are grouped as "@id", names "id.part")
function expandCompose(o) {
  const out = [];
  (o.compose || []).forEach((c, ci) => {
    const id = c.id || 'c' + ci, sub = c.preset && SHAPE_PRESETS[c.preset] ? SHAPE_PRESETS[c.preset](c) : (c.parts || []), ryd = c.ry ?? (c.rot ? c.rot[1] : 0) ?? 0, ry = ryd * D, cs = Math.cos(ry), sn = Math.sin(ry), at = c.at || [0, 0, 0], sc = c.scale ?? 1;
    for (const p of sub) { const a = p.at || [0, 0, 0], x = a[0] * sc, y = a[1] * sc, z = a[2] * sc;
      out.push({ ...p, id: `${id}.${p.id}`, group: id, at: [at[0] + x * cs + z * sn, at[1] + y, at[2] - x * sn + z * cs], rot: [p.rot ? p.rot[0] : 0, (p.rot ? p.rot[1] : 0) + ryd, p.rot ? p.rot[2] : 0], size: p.size == null ? p.size : typeof p.size === 'number' ? p.size * sc : p.size.map((v) => v * sc) }); }
  });
  return out;
}
const mulberry = (str) => { let h = 2166136261; for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return ((h >>> 0) % 1000) / 1000; }; };
const selMatch = (spec, name, mesh) => spec === '*' || spec === name || (typeof spec === 'string' && spec[0] === '@' && mesh.userData.group === spec.slice(1));
// deterministic ballistic flight with bounce: returns position/rotation at `time` for something launched at e.t from at0
function fly(name, at0, rot0, e, time, floorY, center, extra) {
  const r = mulberry(name + e.t), g = 9.8, f = e.force ?? 4, u = time - e.t;
  let dx = at0[0] - (center ? center[0] : 0), dz = at0[2] - (center ? center[2] : 0), L = Math.hypot(dx, dz);
  if (L < 0.4) { const a = r() * 6.283; dx = Math.cos(a); dz = Math.sin(a); L = 1; }
  const vx = dx / L * f * (0.6 + r() * 0.8) + (r() - 0.5) * 1.5, vz = dz / L * f * (0.6 + r() * 0.8) + (r() - 0.5) * 1.5 + (extra || 0), vy = (2 + r() * 3) * (f / 4) * (e.lift ?? 1);
  const sp = [(r() - 0.5) * 540, (r() - 0.5) * 540, (r() - 0.5) * 540], y0 = at0[1], vimp = Math.sqrt(vy * vy + 2 * g * Math.max(0, y0 - floorY)), tl = (vy + vimp) / g, rest = e.bounce ?? 0.35, tb = 2 * vimp * rest / g, tEnd = tl + tb;
  let y; if (u <= tl) y = y0 + vy * u - 0.5 * g * u * u; else if (u <= tEnd) { const d = u - tl; y = floorY + vimp * rest * d - 0.5 * g * d * d; } else y = floorY;
  y = Math.max(floorY, y); const dt = Math.min(u, tEnd), sdt = Math.min(u, tl) + 0.25 * Math.max(0, dt - tl);
  return { at: [at0[0] + vx * dt, y, at0[2] + vz * dt], rot: rot0.map((v, i) => v + sp[i] * sdt), end: tEnd };
}
// per-part state at time t from the "edit" / "destroy" / "shatter" commands. part selector: "*" | "name" | "@group"
function applyEdits(part, project, id, time) {
  const list = ((project && project.edits) || []).filter((e) => e.who === id);
  for (const [name, mesh] of Object.entries(part.shapes)) {
    const b = mesh.userData.base, st = { at: [...b.at], rot: [...b.rot], scale: [1, 1, 1], color: b.color.clone(), show: b.show };
    for (const e of list) {
      if (!selMatch(e.part, name, mesh) || time < e.t) continue;
      const x = e.dur > 0 ? Math.min(1, (time - e.t) / e.dur) : 1, k = x * x * (3 - 2 * x), lerp = (a, c) => a + (c - a) * k;
      if (e.pos) st.at = st.at.map((v, i) => lerp(v, e.pos[i]));
      if (e.rot) st.rot = st.rot.map((v, i) => lerp(v, e.rot[i]));
      if (e.scale != null) { const t3 = typeof e.scale === 'number' ? [e.scale, e.scale, e.scale] : e.scale; st.scale = st.scale.map((v, i) => lerp(v, t3[i])); }
      if (e.color) st.color.lerp(new THREE.Color(e.color), k);
      if (e.show != null) st.show = k >= 1 || e.dur === 0 ? e.show : (e.show ? true : st.show);
    }
    const sh = mesh.userData.shards; let shattered = false;
    for (const e of [...((project && project.destroys) || []), ...((project && project.shatters) || [])]) {
      if (e.who !== id || time < e.t || !selMatch(e.part, name, mesh)) continue;
      if (sh) {                         // glass: the pane breaks into shards that fall and bounce
        shattered = true;
        for (const s of sh) { const q = fly(name + s.id + s.uuid.slice(0, 4), s.userData.p3, [0, 0, 0], { ...e, force: (e.force ?? 3) * 0.7, bounce: 0.25 }, time, -st.at[1] + s.userData.half, [0, 0, 0], (e.dir ?? 1) * (e.force ?? 3) * 0.5);
          s.position.set(...q.at); s.rotation.set(q.rot[0] * D, q.rot[1] * D, q.rot[2] * D); s.visible = !(time - e.t > q.end + (e.fade ?? 4)); }
        continue;
      }
      mesh.geometry.computeBoundingBox && !mesh.geometry.boundingBox && mesh.geometry.computeBoundingBox();
      const hh = mesh.geometry.boundingBox ? (mesh.geometry.boundingBox.max.y - mesh.geometry.boundingBox.min.y) * 0.5 * Math.min(...st.scale) : 0.1;
      const q = fly(name, st.at, st.rot, e, time, hh, e.center, 0); st.at = q.at; st.rot = q.rot;
      if (e.fade && time - e.t > q.end + e.fade) st.show = false;
    }
    mesh.position.set(...st.at); mesh.rotation.set(st.rot[0] * D, st.rot[1] * D, st.rot[2] * D); mesh.scale.set(...st.scale);
    mesh.material.color.copy(st.color); mesh.visible = st.show; mesh.material.visible = !shattered;
    if (sh && !shattered) for (const s of sh) s.visible = false;
  }
}

function buildBriefcase(o, g) {
  const leather = mat(o.color || '#3b2314', { roughness: 0.6 }), chrome = mat('#cfd2d8', { roughness: 0.25, metalness: 0.8 }), dark = mat('#201208');
  g.add(box(0.11, 0.33, 0.46, 0, 0.165, 0, leather));
  for (const z of [-0.14, 0.14]) { g.add(box(0.125, 0.035, 0.06, 0, 0.295, z, chrome)); g.add(box(0.13, 0.012, 0.012, 0, 0.314, z, dark)); }
  g.add(box(0.125, 0.012, 0.47, 0, 0.165, 0, dark));        // seam
  for (const z of [-0.08, 0.08]) g.add(box(0.03, 0.05, 0.02, 0, 0.355, z, chrome));
  g.add(box(0.03, 0.02, 0.18, 0, 0.385, 0, dark));          // handle
  return { radius: 0.5 };
}

export const PROC = { 'proc-car': buildCar, 'proc-briefcase': buildBriefcase, 'proc-shape': buildShape, 'proc-street': buildStreet, ...ENV_KIT };

export function buildProcProp(o) {
  const root = new THREE.Group(), inner = new THREE.Group(), warnings = [];
  const gs = ACTOR_UNITS * (o.gscale || 1);
  inner.scale.setScalar(gs); root.add(inner);
  const fn = PROC[o.glb], part = fn ? fn(o, inner) : null;
  if (!fn) warnings.push(`unknown procedural prop "${o.glb}" (have: ${Object.keys(PROC).join(', ')})`);
  inner.traverse((n) => { if (n.isMesh) n.frustumCulled = false; });
  return {
    root, radius: part ? part.radius * (o.gscale || 1) : 1, height: 2, warnings,
    useEnv: !!(part && part.env), envIntensity: part && part.env,
    apply(pose, time, project) {
      root.position.set(pose.px, pose.py, pose.pz);
      root.rotation.set(0, pose.ry * D, (pose.rz || 0) * D);
      root.scale.set(pose.s, pose.s * (pose.sy ?? 1), pose.s);
      if (part && part.shapes) applyEdits(part, project, o.id, time);
      if (part && part.update) part.update(time);                    // animated kits (proc-water)
      if (part && part.doors && project && project.doors) {          // door angle = last "door" command, eased
        for (const [name, d] of Object.entries(part.doors)) {
          let cur = 0;
          for (const e of project.doors) {
            if (e.who !== o.id || e.door !== name) continue;
            if (time >= e.t + e.dur) cur = e.to;
            else if (time >= e.t) { const x = Math.max(0, Math.min(1, (time - e.t) / Math.max(0.01, e.dur))); cur += (e.to - cur) * x * x * (3 - 2 * x); break; }
            else break;
          }
          d.grp.rotation.y = -d.side * cur * D;
        }
      }
      if (part && part.wheels) {
        const gsc = gs * pose.s, P = (t) => evalPose(project, o.id, 'prop', Math.max(0, t)), fwd = (ry) => [Math.sin(ry * D), Math.cos(ry * D)];
        // distance rolled: integrate signed travel along the nose direction (cached), so turning or reversing never makes the wheels jump or spin the wrong way
        const dt = 1 / 30; let c = part._roll;
        if (!c || time < c.t - 1e-6) c = part._roll = { t: 0, d: 0, prev: P(0) };
        while (c.t + dt <= time + 1e-9) { const n = P(c.t + dt), f = fwd(c.prev.ry); c.d += (n.px - c.prev.px) * f[0] + (n.pz - c.prev.pz) * f[1]; c.prev = n; c.t += dt; }
        const nn = time - c.t > 1e-9 ? P(time) : c.prev, f2 = fwd(c.prev.ry), dist = (c.d + (nn.px - c.prev.px) * f2[0] + (nn.pz - c.prev.pz) * f2[1]) / gsc;
        const r1 = P(time + 0.15).ry, steer = Math.max(-0.55, Math.min(0.55, (((r1 - pose.ry + 540) % 360) - 180) * D * 3));
        for (const w of part.wheels) { w.rotation.x = dist / 0.33; w.rotation.y = w.userData.front ? steer : 0; }
        if (part.sw) part.sw.rotation.z = -steer * 3.2;      // steering wheel turns ~3x the road wheels
        if (part.tilt) {                                      // suspension: nose dips when braking, squats when launching, leans outward in a turn, bounces on the road
          const sp = (t) => { const a0 = P(t - 0.1), b0 = P(t + 0.1), f = fwd(P(t).ry); return ((b0.px - a0.px) * f[0] + (b0.pz - a0.pz) * f[1]) / 0.2 / gsc; };
          let pitch = 0; for (let u = 0; u <= 1.2; u += 0.06) { const tt = time - u, ac = (sp(tt + 0.05) - sp(tt - 0.05)) / 0.1; pitch += -ac * 0.012 * Math.exp(-3 * u) * Math.cos(8 * u) * 0.06 * 8; }
          const s0 = sp(time), wr = (((P(time + 0.15).ry - P(Math.max(0, time - 0.15)).ry + 540) % 360) - 180) * D / 0.3, mv = Math.min(1, Math.abs(s0) / 1.2);
          part.tilt.rotation.order = 'YXZ';
          part.tilt.rotation.x = Math.max(-0.09, Math.min(0.09, pitch)) + 0.004 * Math.sin(time * 17) * mv;
          part.tilt.rotation.z = Math.max(-0.07, Math.min(0.07, s0 * wr * 0.05));
          part.tilt.position.y = 0.35 + (0.012 * Math.sin(time * 19) + 0.007 * Math.sin(time * 31 + 1)) * mv;
        }
      }
    },
  };
}

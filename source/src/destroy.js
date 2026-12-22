// DESTRUCTION: a prop breaks into real physics fragments (Rapier), with sound and dust.
//   {"who":"table","do":"break","t":3,"type":"wood","from":[2,1,0],"force":6,"pieces":30}
//     type   glass | wood | stone | plaster | metal   (colour, density, bounce, shard shape and sound follow the type)
//     from   where the blow comes from: [x,z] or [x,y,z] or "on":"<id>" -- fragments fly away from it (default: outward from the centre)
//     force  launch speed in m/s (default 5)   pieces  approximate fragment count (default 28, glass 40)   tint  "#rrggbb" fragment colour
//     sound:false = no break sound
//   Props can also carry  "breakable":"wood"  (or glass/stone/...): they then break by themselves when an explosion fx reaches them.
// How it works: at the break time the intact prop disappears and a grid of fragments (boxes; thin triangular shards for glass), cut to the prop's
// real bounding box, is released with outward velocity into the SAME deterministic physics simulation as every other prop (so they fall, bounce, pile
// up and stop, and exports repeat exactly). LIMITS: fragments are generated shapes, not cuts of the original mesh surface (they take its average
// colour); they collide with the ground and each other only; vehicles do not deform; walls break into slabs, not individual bricks.
import * as THREE from 'three';
import { evalPose } from './anim.js';

const U = 1.75;
const Y = new THREE.Vector3(0, 1, 0);
export const BREAK_TYPES = {
  glass:   { density: 2.5, color: '#bfe6f2', rough: 0.05, metal: 0.1, rest: 0.1, tri: true, sound: 'kn-impactglass-medium', pieces: 40, dust: false },
  wood:    { density: 0.7, color: '#8a5a2b', rough: 0.85, metal: 0.0, rest: 0.2, sound: 'kn-impactplank-medium', pieces: 28, dust: true },
  stone:   { density: 2.4, color: '#8e8b86', rough: 0.95, metal: 0.0, rest: 0.12, sound: 'kn-impactmining', pieces: 24, dust: true },
  plaster: { density: 1.2, color: '#d9d4c7', rough: 0.95, metal: 0.0, rest: 0.1, sound: 'kn-impactmining', pieces: 32, dust: true },
  metal:   { density: 5.0, color: '#7b7f85', rough: 0.4, metal: 0.8, rest: 0.25, sound: 'kn-impactmetal-medium', pieces: 18, dust: false },
};
export const breakSound = (type) => (BREAK_TYPES[type] || BREAK_TYPES.wood).sound;

const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// explicit break commands + automatic ones for "breakable" props near an explosion
export function collectBreaks(project) {
  const out = (project.breaks || []).filter((c) => project.objects.some((o) => o.id === c.who));
  const have = new Set(out.map((c) => c.who));
  for (const o of project.objects) {
    if (!o.breakable || have.has(o.id)) continue;
    const p = evalPose(project, o.id, 'prop', 0);
    const hit = (project.fx || []).filter((f) => f.type === 'explosion' && f.position).map((f) => ({ f, d: Math.hypot(f.position[0] - p.px, f.position[2] - p.pz) })).filter((x) => x.d < (x.f.radius ?? 5)).sort((a, b) => a.f.t - b.f.t)[0];
    if (hit) out.push({ who: o.id, t: hit.f.t, type: o.breakable === true ? 'wood' : o.breakable, from: hit.f.position, force: Math.max(3, (hit.f.strength ?? 9) * (1 - hit.d / (hit.f.radius ?? 5)) * 0.9 + 3), pieces: o.pieces, auto: true });
  }
  return out;
}

// average colour of a prop: material colour times the average of its texture (most props keep their colour in the texture)
const avgColor = (root) => {
  const sum = new THREE.Color(0, 0, 0); let n = 0; const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (cv) { cv.width = cv.height = 8; }
  root.traverse((m) => {
    if (!m.isMesh) return;
    for (const mt of [].concat(m.material)) {
      if (!mt || !mt.color || n > 40) continue;
      const c = mt.color.clone();
      const img = mt.map && mt.map.image;
      if (cv && img && (img.width || img.naturalWidth)) { try { const g = cv.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, 8, 8); g.drawImage(img, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0, k = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; k++; } if (k) c.multiply(new THREE.Color().setRGB(r / k / 255, gg / k / 255, b / k / 255, THREE.SRGBColorSpace)); } catch (e) { /* tainted or unreadable texture: keep the material colour */ } }
      sum.add(c); n++;
    }
  });
  return n ? sum.multiplyScalar(1 / n) : null;
};

export function clearFrags(stage) {
  if (stage.fragGroup) { stage.fragGroup.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); n.material.dispose(); } }); stage.scene.remove(stage.fragGroup); }
  stage.fragGroup = null; stage.frags = []; stage.breakT = new Map(); stage.breakInfo = new Map();
}

// Returns { bodies, pending }: physics bodies for every fragment (to add to the props simulation) and creates their meshes (hidden until the break).
export function planBreaks(stage, project) {
  clearFrags(stage);
  const cmds = collectBreaks(project); if (!cmds.length) return { bodies: [], pending: false };
  const group = stage.fragGroup = new THREE.Group(); group.name = 'fragments'; stage.scene.add(group);
  const bodies = []; let pending = false, total = 0;
  for (const c of cmds) {
    const o = project.objects.find((x) => x.id === c.who), rig = stage.rigs.get(c.who); if (!o || !rig) continue;
    if (o.glb && !/^proc-/.test(o.glb) && !rig.dims) { pending = true; continue; }                  // GLB still loading
    const type = BREAK_TYPES[c.type] ? c.type : 'wood', T = BREAK_TYPES[type], R = rng(hash(c.who + ':' + c.t));
    // 1. the prop's real box in its own axes (pose with yaw 0), then rotated back by its yaw
    const pose = evalPose(project, o.id, 'prop', c.t), yaw = ((pose.ry || 0) * Math.PI) / 180;
    rig.apply({ ...pose, ry: 0 }, c.t, project); rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.root), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    let base = avgColor(rig.root); if (base) { const hsl = {}; base.getHSL(hsl); if (hsl.l > 0.88 || hsl.l < 0.04) base = null; }
    rig.apply(pose, c.t, project); rig.root.updateMatrixWorld(true);
    if (!(size.x > 0.01 && size.y > 0.01 && size.z > 0.01)) continue;
    const off = new THREE.Vector3(ctr.x - pose.px, 0, ctr.z - pose.pz).applyAxisAngle(Y, yaw);
    const C = new THREE.Vector3(pose.px + off.x, ctr.y, pose.pz + off.z);                              // world centre of the intact prop
    // 2. grid of cells
    const want = Math.max(4, Math.min(120, Math.round(c.pieces || T.pieces))), dims = [size.x, size.y, size.z];
    const thin = dims.indexOf(Math.min(...dims)), plate = T.tri || dims[thin] < 0.12 * Math.max(...dims);   // glass and thin sheets break as flat plates
    const n = [1, 1, 1];
    if (plate) { const ax = [0, 1, 2].filter((i) => i !== thin), area = dims[ax[0]] * dims[ax[1]], s = Math.sqrt(area / Math.max(2, want / (T.tri ? 2 : 1))); ax.forEach((i) => { n[i] = Math.max(1, Math.min(14, Math.round(dims[i] / s))); }); }
    else { const s = Math.cbrt((dims[0] * dims[1] * dims[2]) / want); for (let i = 0; i < 3; i++) n[i] = Math.max(1, Math.min(10, Math.round(dims[i] / s))); }
    const cell = [dims[0] / n[0], dims[1] / n[1], dims[2] / n[2]];
    // 3. where the blow comes from
    let F = C.clone().add(new THREE.Vector3(0, 0.1 * size.y, 0));
    if (c.from && c.from.on) { const src = project.objects.find((x) => x.id === c.from.on); if (src) { const q = evalPose(project, src.id, src.kind, c.t); F = new THREE.Vector3(q.px, q.py + 1.2, q.pz); } }
    else if (c.from && c.from.length === 2) F = new THREE.Vector3(c.from[0], C.y, c.from[1]); else if (c.from && c.from.length >= 3) F = new THREE.Vector3(c.from[0], c.from[1], c.from[2]);
    const force = (c.force ?? 5) * U;
    // 4. fragments
    const mk = (idx, lx, ly, lz, sx, sy, sz, geo) => {
      const id = `frag:${c.who}:${c.t}:${idx}`; if (total++ > 420) return;
      const w = new THREE.Vector3(lx, ly, lz).applyAxisAngle(Y, yaw).add(C), dir = w.clone().sub(F), dist = dir.length() || 1;
      dir.normalize(); const sp = (force * (0.45 + R() * 0.75)) / (1 + dist / (0.7 * Math.max(size.x, size.y, size.z)));
      const col = new THREE.Color(c.tint || (type === 'glass' ? T.color : (base && type !== 'metal' ? base.clone().lerp(new THREE.Color(T.color), 0.25) : T.color)));
      col.offsetHSL(0, 0, (R() - 0.5) * 0.1);
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: T.rough, metalness: T.metal, ...(type === 'glass' ? { transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false } : {}) });
      const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.castShadow = type !== 'glass'; mesh.frustumCulled = false; mesh.name = id; group.add(mesh);
      stage.frags.push({ id, mesh, t0: c.t, type, brk: c.who });
      const vol = sx * sy * sz / U ** 3;
      bodies.push({ id, frag: true, shape: 'box', size: [Math.max(0.03, sx * (type === 'glass' ? 0.8 : 0.96)), Math.max(0.03, sy * (type === 'glass' ? 0.8 : 0.96)), Math.max(0.03, sz * (type === 'glass' ? 0.8 : 0.96))], position: [w.x, w.y, w.z], yaw: (pose.ry || 0), mode: 'dynamic', mass: Math.max(0.05, vol * T.density * 60), release: c.t, velocity: [dir.x * sp, Math.max(0, dir.y) * sp + force * 0.22 * R(), dir.z * sp], angvel: [(R() - 0.5) * 9, (R() - 0.5) * 9, (R() - 0.5) * 9], restitution: T.rest, friction: 0.75, offset: [0, 0, 0] });
    };
    let k = 0;
    for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let l = 0; l < n[2]; l++) {
      const lx = (i + 0.5) * cell[0] - dims[0] / 2, ly = (j + 0.5) * cell[1] - dims[1] / 2, lz = (l + 0.5) * cell[2] - dims[2] / 2;
      if (!T.tri) { mk(k++, lx, ly, lz, cell[0], cell[1], cell[2], new THREE.BoxGeometry(cell[0] * 0.96, cell[1] * 0.96, cell[2] * 0.96)); continue; }
      // glass: each cell = two triangular shards in the plate plane, extruded to the sheet's thickness
      const ax = [0, 1, 2].filter((q) => q !== thin), a = cell[ax[0]], b = cell[ax[1]], th = Math.max(0.02, dims[thin] * 0.9);
      const flip = R() < 0.5;
      const tris = flip ? [[[-a / 2, -b / 2], [a / 2, -b / 2], [-a / 2, b / 2]], [[a / 2, b / 2], [a / 2, -b / 2], [-a / 2, b / 2]]] : [[[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2]], [[-a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]]];
      for (const tri of tris) {
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        const sh = new THREE.Shape(tri.map(([x, y]) => new THREE.Vector2(x - cx, y - cy))); let g = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false }); g.translate(0, 0, -th / 2);
        if (thin === 0) g.rotateY(Math.PI / 2); else if (thin === 1) g.rotateX(-Math.PI / 2);           // plate plane -> the real plane of the sheet
        const loc = [lx, ly, lz]; loc[ax[0]] += cx; loc[ax[1]] += cy;
        const sz = [0, 0, 0]; sz[ax[0]] = a * 0.7; sz[ax[1]] = b * 0.7; sz[thin] = th;
        mk(k++, loc[0], loc[1], loc[2], sz[0], sz[1], sz[2], g);
      }
    }
    stage.breakT.set(c.who, c.t);
    stage.breakInfo.set(c.who, { t: c.t, type, centre: [C.x, C.y, C.z], dust: T.dust, sound: c.sound !== false });
  }
  return { bodies, pending };
}

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
// per frame: intact prop hidden after its break time, fragments shown and posed from the simulation
export function applyFrags(stage, sim, time) {
  if (!stage.frags || !stage.frags.length) return;
  for (const f of stage.frags) {
    const fr = sim && sim.frames[f.id]; const on = !!fr && time >= f.t0 - 1e-6; f.mesh.visible = on; if (!on) continue;
    const k = Math.max(0, Math.min(fr.length - 1, time * sim.fps)), i = Math.floor(k), j = Math.min(fr.length - 1, i + 1), a = k - i, A = fr[i], B = fr[j];
    q1.set(A[3], A[4], A[5], A[6]); q2.set(B[3], B[4], B[5], B[6]); q1.slerp(q2, a);
    f.mesh.position.set(A[0] + (B[0] - A[0]) * a, A[1] + (B[1] - A[1]) * a, A[2] + (B[2] - A[2]) * a); f.mesh.quaternion.copy(q1);
  }
}

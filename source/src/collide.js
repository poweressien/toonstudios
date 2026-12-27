// Collisions for people: what is solid, where it stands, and a per-frame separation so nobody walks through a person or a wall.
// Everything is a pure function of the scene and the time, so exports repeat exactly.
import * as THREE from 'three';
import { kit } from './kit.js';
import { evalPose } from './anim.js';
import { PRESETS } from './shapes.js';
import { ACTOR_UNITS } from './bodies.js';

export const BODY_R = 0.45;          // personal space used when PLANNING a path
const MIN_SEP = 0.6;                 // people are pushed apart below this distance at RUN time (hugs and handshakes still fit)
const PAD = 0.3;                     // clearance kept from solid props at run time

// Which catalog kinds are solid by themselves, and the default radius while the model is not loaded yet.
const KIND = [
  [/building|vehicle|vehicles|ship|boat|train/, { hard: true, r: 2.2 }],
  [/outdoor|nature|streets/, { hard: true, r: 0.7 }],
  [/furniture|appliance|household|market|household-tools|city building/, { hard: false, r: 0.6 }],
];
const NOT_SOLID = /road|pavement|grass|floor|rug|carpet|mat$|path|tile|track|lane|crossing|decal|water|river|field|platform|play-|coin|crop|food|banana-peel|shadow|puddle|rail$|fence-low|cone/;
const cache = new Map();             // prop id -> { hx, hz, h } half extents in metres at gscale 1

function boxOf(glb) {
  if (cache.has(glb)) return cache.get(glb);
  const info = kit.catalog && kit.catalog.props.find((p) => p.id === glb);
  const g = info && kit.loaded && kit.loaded.get(info.file.replace(/^\.?\//, ''));
  const sc = g && g.scene; if (!sc) return null;
  const b = new THREE.Box3().setFromObject(sc), s = b.getSize(new THREE.Vector3());
  const r = { hx: s.x / 2, hz: s.z / 2, h: s.y }; cache.set(glb, r); return r;
}

// circles covering a (rotated) rectangle: [{x,z,r}]
function rectCircles(cx, cz, hx, hz, yawDeg) {
  const a = (yawDeg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const long = hx >= hz, L = long ? hx : hz, W = Math.max(0.25, long ? hz : hx);
  const n = Math.max(1, Math.min(14, Math.ceil((L * 2) / (W * 1.4))));
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : -L + W + (i * (2 * L - 2 * W)) / (n - 1);
    const lx = long ? u : 0, lz = long ? 0 : u;
    out.push({ x: cx + lx * c + lz * s, z: cz - lx * s + lz * c, r: W });
  }
  return out;
}

// Props built from shapes are solid wherever a part stands at body height (walls, houses, towers, furniture).
function shapeCircles(o, pose) {
  if ((o.y || 0) > 2) return [];
  const gs = ACTOR_UNITS * (o.gscale || 1) * (pose.s ?? 1), yaw = ((pose.ry || 0) * Math.PI) / 180, c = Math.cos(yaw), s = Math.sin(yaw);
  const parts = [...(PRESETS[o.preset] ? PRESETS[o.preset](o) : []), ...(o.parts || [])];
  const out = [];
  for (const q of parts) {
    const size = q.size || [1, 1, 1], at = q.at || [0, 0, 0], rot = q.rot || [0, 0, 0];
    if (q.hidden || q.type === 'torus' || q.type === 'plane' || Math.abs(rot[0]) > 20 || Math.abs(rot[2]) > 20) continue;
    const h = size[1] ?? size[0], y = (o.y || 0) + at[1] * gs, bottom = y - (h * gs) / 2, top = y + (h * gs) / 2;
    if (h * gs < 0.4 || top < 0.5 || bottom > 2.8) continue;
    const round = q.type === 'cylinder' || q.type === 'cone' || q.type === 'sphere' || q.type === 'capsule';
    const hx = (size[0] * gs) / 2, hz = ((size[2] ?? size[0]) * gs) / 2;
    const x = pose.px + (at[0] * c + at[2] * s) * gs, z = pose.pz + (-at[0] * s + at[2] * c) * gs;
    const hard = top > 2;                                                   // low furniture only steers walking, so people can still sit
    const circles = round ? [{ x, z, r: Math.max(hx, hz) }] : rectCircles(x, z, hx, hz, (pose.ry || 0) + rot[1]);
    out.push(...circles.map((k) => ({ ...k, r: k.r + (hard ? 0.25 : 0), id: o.id, hard, auto: true })));
  }
  return out;
}

// All solid circles of one prop at time t: [{id,x,z,r,hard}]
export function footprint(project, o, t = 0) {
  if (o.kind !== 'prop' || o.solid === false) return [];
  const pose = evalPose(project, o.id, 'prop', t);
  if (pose.s != null && pose.s < 0.05) return [];
  const sc = pose.s ?? 1;
  if (o.glb === 'proc-shape' && !o.solid && !o.phys) return shapeCircles(o, pose);
  let hard = true, hx, hz, tag = '';
  if (o.solid || (o.phys && o.phys.mode === 'static')) {                    // marked by the author
    const sz = o.phys && o.phys.size, r = o.r != null ? o.r : sz ? Math.max(sz[0], sz[2]) / 2 : 0.6;
    hx = o.r != null || !sz ? r : sz[0] / 2; hz = o.r != null || !sz ? r : sz[2] / 2;
  } else if (o.glb) {                                                        // automatic, from what the prop is
    const info = kit.catalog && kit.catalog.props.find((p) => p.id === o.glb); if (!info) return [];
    if (NOT_SOLID.test(o.glb)) return [];
    const big = /^lq-(lighthouse$|cliff-rock|vault-door|vale-machine|console|big-gear)/.test(o.glb);      // large story models are solid too
    const k = big ? [null, { hard: true, r: 1 }] : KIND.find(([re]) => re.test(info.kind || ''));
    if (!k) return [];
    hard = k[1].hard;
    const gs = (o.gscale || 1) * (info.scale || (o.gscale ? 1 : 2)), bx = boxOf(o.glb);
    if (bx) { if (bx.h * gs < 0.4 || Math.max(bx.hx, bx.hz) * gs < 0.12) return []; hx = bx.hx * gs; hz = bx.hz * gs; }
    else { hx = hz = k[1].r * (o.gscale || 1); }
    tag = 'auto';
  } else if (['table', 'tree', 'anvil', 'crate'].includes(o.type)) { hx = hz = o.type === 'tree' ? 0.5 : 0.6; tag = 'auto'; }
  else return [];
  return rectCircles(pose.px, pose.pz, hx * sc, hz * sc, pose.ry || 0).map((c) => ({ ...c, id: o.id, hard, auto: !!tag }));
}
export const solidsAt = (project, t = 0) => project.objects.flatMap((o) => footprint(project, o, t));

// ---- run time: nudge people out of each other and out of hard solids. poses: Map id -> pose (px,pz are changed).
const startCache = new WeakMap();
function startState(project) {
  let st = startCache.get(project);
  const key = project.objects.length + ':' + (project.tracks ? Object.keys(project.tracks).length : 0);
  if (st && st.key === key) return st;
  const people = project.objects.filter((o) => o.avatar && !o.phantom);
  const solids = solidsAt(project, 0).filter((s) => s.hard);
  const exempt = new Set();                                                  // pairs / people already overlapping at t=0 were placed that way on purpose
  const p0 = new Map(people.map((o) => [o.id, evalPose(project, o.id, 'critter', 0)]));
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
    const a = p0.get(people[i].id), b = p0.get(people[j].id);
    if (Math.hypot(a.px - b.px, a.pz - b.pz) < MIN_SEP * 0.9) exempt.add(people[i].id + '|' + people[j].id);
  }
  for (const o of people) { const p = p0.get(o.id); for (const s of solids) if (Math.hypot(p.px - s.x, p.pz - s.z) < s.r + PAD) exempt.add(o.id + '@' + s.id); }
  st = { key, people, exempt }; startCache.set(project, st); return st;
}
export function separate(project, poses, t) {
  const st = startState(project); if (!st.people.length) return;
  const solids = solidsAt(project, t).filter((s) => s.hard);
  for (let pass = 0; pass < 2; pass++) {
    for (const o of st.people) {
      const p = poses.get(o.id); if (!p) continue;
      for (const s of solids) {
        if (st.exempt.has(o.id + '@' + s.id)) continue;
        const dx = p.px - s.x, dz = p.pz - s.z, d = Math.hypot(dx, dz), R = s.r + PAD;
        if (d < R) { const k = d < 1e-4 ? [1, 0] : [dx / d, dz / d]; p.px = s.x + k[0] * R; p.pz = s.z + k[1] * R; }
      }
    }
    for (let i = 0; i < st.people.length; i++) for (let j = i + 1; j < st.people.length; j++) {
      const A = st.people[i], B = st.people[j]; if (st.exempt.has(A.id + '|' + B.id)) continue;
      const a = poses.get(A.id), b = poses.get(B.id); if (!a || !b) continue;
      const dx = b.px - a.px, dz = b.pz - a.pz, d = Math.hypot(dx, dz);
      if (d < MIN_SEP) { const k = d < 1e-4 ? [1, 0] : [dx / d, dz / d], push = (MIN_SEP - d) / 2; a.px -= k[0] * push; a.pz -= k[1] * push; b.px += k[0] * push; b.pz += k[1] * push; }
    }
  }
}

// half sizes of a prop in world units at scale 1 (falls back to a car-sized box while the model is still loading)
export function propDims(o) {
  const info = kit.catalog && kit.catalog.props.find((p) => p.id === o.glb), gs = (o.gscale || 1) * ((info && info.scale) || (o.gscale ? 1 : 2));
  const bx = o.glb && boxOf(o.glb);
  return bx ? { hx: bx.hx * gs, hz: bx.hz * gs, h: bx.h * gs } : { hx: 2.4, hz: 4.2, h: 3.6 };
}

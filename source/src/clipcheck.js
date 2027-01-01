// Clipping detector: reports every moment a body passes through a prop, the floor or another person,
// or a moving prop passes through another prop. Tests bone centre-lines against the real triangles, so
// standing next to a wall, sitting on a chair or having legs under a table is not reported.
import * as THREE from 'three';
import { ACTOR_UNITS as U } from './bodies.js';

const BONES = { head: /[_ ]Head$|^Head$|Head$/i, neck: /Neck$/i, pelvis: /Pelvis$|Hips$/i,
  lua: /L[_ ]?UpperArm$|LeftArm$/i, lfa: /L[_ ]?Forearm$|LeftForeArm$/i, lh: /L[_ ]?Hand$|LeftHand$/i,
  rua: /R[_ ]?UpperArm$|RightArm$/i, rfa: /R[_ ]?Forearm$|RightForeArm$/i, rh: /R[_ ]?Hand$|RightHand$/i,
  lt: /L[_ ]?Thigh$|LeftUpLeg$/i, lc: /L[_ ]?Calf$|LeftLeg$/i, lf: /L[_ ]?Foot$|LeftFoot$/i,
  rt: /R[_ ]?Thigh$|RightUpLeg$/i, rc: /R[_ ]?Calf$|RightLeg$/i, rf: /R[_ ]?Foot$|RightFoot$/i };
const SEGS = [['head', 'neck', 0.09], ['neck', 'pelvis', 0.13], ['lua', 'lfa', 0.05], ['lfa', 'lh', 0.04], ['rua', 'rfa', 0.05], ['rfa', 'rh', 0.04],
  ['lt', 'lc', 0.07], ['lc', 'lf', 0.05], ['rt', 'rc', 0.07], ['rc', 'rf', 0.05]];
const FLAT = /water|road|floor|ground|rug|grass|sidewalk|pavement|tile/i;
const sleep = () => new Promise((r) => setTimeout(r, 0));

function skeleton(rig) {
  if (!rig._clipBones) { const out = {}; rig.root.traverse((n) => { if (n.isBone) for (const [k, rx] of Object.entries(BONES)) if (!out[k] && rx.test(n.name)) out[k] = n; }); rig._clipBones = out; }
  const s = {};
  for (const [k, b] of Object.entries(rig._clipBones)) { b.updateWorldMatrix(true, false); s[k] = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld); }
  return s;
}
function meshesOf(rig, id) {
  const out = [];
  rig.root.updateWorldMatrix(true, true);
  rig.root.traverseVisible((n) => {
    if (!n.isMesh || n.isSkinnedMesh || !n.geometry.attributes.position) return;
    if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
    const box = n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld);
    if (box.max.y < 0.2) return;                                              // floors and floor decals
    out.push({ id, part: n.name || '', mesh: n, box, inv: n.matrixWorld.clone().invert(), m: n.matrixWorld.elements.slice(0) });
  });
  return out;
}
const ray = new THREE.Ray(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), hit = new THREE.Vector3();
// triangles of `o` crossed by the ray (local space) up to `len`; stops at the first unless counting
function crossings(o, len, count) {
  const g = o.mesh.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count;
  let c = 0; const seen = [];
  for (let i = 0; i + 2 < n; i += 3) {
    va.fromBufferAttribute(p, ix ? ix.getX(i) : i); vb.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1); vc.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2);
    if (!ray.intersectTriangle(va, vb, vc, false, hit)) continue;
    const d = hit.distanceTo(ray.origin);
    if (d > len || seen.some((x) => Math.abs(x - d) < 1e-5)) continue;
    seen.push(d); c++; if (!count) return c;
  }
  return c;
}
function segmentHits(o, a, b) {
  const sb = new THREE.Box3().setFromPoints([a, b]); if (!sb.intersectsBox(o.box)) return false;
  const la = a.clone().applyMatrix4(o.inv), lb = b.clone().applyMatrix4(o.inv), len = la.distanceTo(lb);
  if (len < 1e-6) return false;
  ray.origin.copy(la); ray.direction.copy(lb).sub(la).divideScalar(len);
  return crossings(o, len, false) > 0;
}
// the triangles of a mesh that lie inside `region`, in world space
function trisIn(m, region) {
  const g = m.mesh.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, out = [], tb = new THREE.Box3();
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i + 2 < n; i += 3) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.mesh.matrixWorld);
    if (tb.setFromPoints(v).intersectsBox(region)) { out.push([v[0].clone(), v[1].clone(), v[2].clone()]); if (out.length >= 600) break; }
  }
  return out;
}
// do two meshes cut through each other? Edges of one against triangles of the other, only where their boxes overlap.
// The overlap is shrunk by a few millimetres so that resting contact is not a hit.
function meshHit(a, b) {
  const region = a.box.clone().intersect(b.box); if (region.isEmpty()) return false;
  const size = region.getSize(new THREE.Vector3()); if (Math.min(size.x, size.y, size.z) < 0.03 * U) return false;
  region.min.y = Math.max(region.min.y, 0.1 * U);            // tyres and feet settling into the road are not a hit
  if (region.isEmpty()) return false;
  region.expandByScalar(-0.012 * U);
  const A = trisIn(a, region), B = trisIn(b, region), d = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Ray();
  const cuts = (from, into) => from.some((t) => [0, 1, 2].some((k) => {
    const s = t[k], e = t[(k + 1) % 3], len = d.subVectors(e, s).length(); if (len < 1e-6) return false;
    r.origin.copy(s); r.direction.copy(d).divideScalar(len);
    return into.some((u) => r.intersectTriangle(u[0], u[1], u[2], false, q) && q.distanceTo(s) < len && region.containsPoint(q));
  }));
  return cuts(A, B) || cuts(B, A);
}
// the finger bones of one hand as short segments
function fingers(rig, side) {
  const hand = rig._clipBones && rig._clipBones[side === 'l' ? 'lh' : 'rh'], out = [];
  if (hand) hand.traverse((n) => { if (n !== hand && n.isBone && n.parent.isBone && /finger/i.test(n.name)) out.push([new THREE.Vector3().setFromMatrixPosition(n.parent.matrixWorld), new THREE.Vector3().setFromMatrixPosition(n.matrixWorld)]); });
  return out;
}
function inside(o, pt) {                                                      // swallowed whole by a closed shape
  if (!o.box.containsPoint(pt)) return false;
  ray.origin.copy(pt).applyMatrix4(o.inv); ray.direction.set(0.0137, 1, 0.0071).normalize();
  return crossings(o, Infinity, true) % 2 === 1;
}
function segDist(p1, q1, p2, q2) {                                            // closest distance between two segments
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2), a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  const cl = (x) => Math.min(1, Math.max(0, x));
  let s = den > 1e-9 ? cl((b * f - c * e) / den) : 0, t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? cl(-c / a) : 0; } else if (t > 1) { t = 1; s = a > 1e-9 ? cl((b - c) / a) : 0; }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}
function edges(box) {
  const s = box.clone(); const c = s.getCenter(new THREE.Vector3()), h = s.getSize(new THREE.Vector3()).multiplyScalar(0.4);
  const P = (x, y, z) => new THREE.Vector3(c.x + x * h.x, c.y + y * h.y, c.z + z * h.z), out = [];
  for (const u of [-1, 1]) for (const v of [-1, 1]) out.push([P(-1, u, v), P(1, u, v)], [P(u, -1, v), P(u, 1, v)], [P(u, v, -1), P(u, v, 1)]);
  return out;
}

export async function clipCheck(api, { from = 0, to, fps = 6, budgetMs = 20000, signal, onProgress } = {}) {
  const { S, stage } = api, p = S.project, end = Math.min(p.duration - 1 / (p.fps || 24), to ?? p.duration), started = Date.now();
  const actors = p.objects.filter((o) => o.avatar && !o.phantom && !/^_crowd/.test(o.id));
  const props = p.objects.filter((o) => o.glb && !o.phantom && !FLAT.test(o.glb) && o.clip !== false);
  const seated = (id) => (p.seats || []).some((s) => s.who === id);
  const sitting = (id, t) => { let c = ''; for (const e of (p.clips && p.clips[id]) || []) if (e.t <= t + 1e-6) c = e.clip; return /^sit/.test(c); };
  // a carried prop always touches the hand(s) holding it: those limbs are not clipping
  const gripOf = (prop, who, t) => (p.carries || []).find((c) => c.prop === prop && c.who === who && t >= c.t && (c.t1 == null || t <= c.t1 + (c.blend ?? 0.45)));
  const gripArm = (c, j) => !!c && (c.hand === 'both' ? /^[lr](fa|h)$/ : c.hand === 'l' ? /^l(fa|h)$/ : /^r(fa|h)$/).test(j);
  const found = new Map();
  // who is holding this prop at time t (attach list), and which hand
  const holding = (prop, t) => { let c = null; for (const a of p.attach || []) if (a.who === prop && (a.t || 0) <= t + 1e-6 && (!c || (a.t || 0) >= (c.t || 0))) c = a; return c && c.to ? c : null; };
  // things that get carried or moved: checked triangle by triangle against everything, moving or not
  const mobile = new Set([...(p.attach || []).map((a) => a.who), ...(p.carries || []).map((c) => c.prop), ...Object.keys(p.tracks || {})]);
  const partOf = (a, b) => (p.objects.find((o) => o.id === a) || {}).partOf === b || (p.objects.find((o) => o.id === b) || {}).partOf === a;
  const add = (who, what, t, at) => { const k = who + '|' + what, l = found.get(k) || found.set(k, []).get(k), last = l[l.length - 1]; if (last && t - last.b <= 1.6 / fps) last.b = t; else l.push({ who, what, a: t, b: t, at }); };
  let t = from, n = 0, covered = from;
  for (; t <= end + 1e-6; t += 1 / fps) {
    api.seek(t, true);
    const meshes = []; for (const o of props) { const rg = stage.rigs.get(o.id); if (rg && rg.root.visible) meshes.push(...meshesOf(rg, o.id)); }
    const people = []; for (const o of actors) { const rg = stage.rigs.get(o.id); if (rg && rg.root.visible) people.push({ id: o.id, s: skeleton(rg), rig: rg }); }
    for (const a of people) {
      const s = a.s, low = Object.values(s).reduce((m, v) => Math.min(m, v.y), Infinity);
      if (low < -0.06 * U) add(a.id, 'the floor', t);
      for (const m of meshes) {
        const glb = p.objects.find((o) => o.id === m.id).glb;
        // a rider touches his bike, and a sitting passenger his car: that is contact, not passing through
        const att = holding(m.id, t);
        if (att && att.to === a.id) {            // in the hand: fingers must not stick through it, nor must it sink into the body
          const side = /^l/i.test(att.bone || 'rhand') ? 'l' : 'r';
          // the topmost part of a hanging thing is its handle: fingers close round it by design
          const top = att.anchor === 'top' ? Math.max(...meshes.filter((o) => o.id === m.id).map((o) => o.box.max.y)) : null, handle = top != null && m.box.max.y > top - 0.01 * U;
          if (!handle && fingers(a.rig, side).some(([u, v]) => segmentHits(m, u, v))) add(a.id, m.id, t, { part: side + ' fingers', mesh: m.part });
          const own = SEGS.find(([i, j]) => !new RegExp('^' + side + '(ua|fa|h)$').test(j) && s[i] && s[j] && segmentHits(m, s[i], s[j]));
          if (own) add(a.id, m.id, t, { part: own[0] + '-' + own[1], mesh: m.part });
          continue;
        }
        if ((seated(a.id) && /car|ferrari|^kv-/.test(glb)) || (sitting(a.id, t) && /bike|bicycle|okada|keke|taxi/.test(glb))) continue;
        const grip = gripOf(m.id, a.id, t);
        const seg = SEGS.find(([i, j]) => !gripArm(grip, j) && s[i] && s[j] && segmentHits(m, s[i], s[j]));
        const swallowed = !seg && ((s.pelvis && inside(m, s.pelvis)) ? 'pelvis' : (s.head && inside(m, s.head)) ? 'head' : '');
        if (seg || swallowed) add(a.id, m.id, t, { part: seg ? seg[0] + '-' + seg[1] : swallowed, mesh: m.part, box: [m.box.min.toArray(), m.box.max.toArray()].map((v) => v.map((x) => +x.toFixed(2))), p: (s.pelvis || new THREE.Vector3()).toArray().map((x) => +x.toFixed(2)) });
      }
    }
    for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
      const A = people[i].s, B = people[j].s;
      if (!A.pelvis || !B.pelvis || A.pelvis.distanceTo(B.pelvis) > 2.5 * U) continue;
      if (SEGS.some(([a, b, r]) => SEGS.some(([c, d, r2]) => A[a] && A[b] && B[c] && B[d] && segDist(A[a], A[b], B[c], B[d]) < (r + r2) * U * 0.7))) add(people[i].id, people[j].id, t);
    }
    const pairs = new Set();
    for (const m of meshes) {
      if (!mobile.has(m.id)) continue;
      for (const o of meshes) {
        if (o.id === m.id || partOf(m.id, o.id) || found.get(m.id + '|' + o.id)?.at(-1)?.b === t || found.get(o.id + '|' + m.id)?.at(-1)?.b === t) continue;
        const key = m.mesh.uuid < o.mesh.uuid ? m.mesh.uuid + o.mesh.uuid : o.mesh.uuid + m.mesh.uuid;
        if (pairs.has(key)) continue; pairs.add(key);
        if (meshHit(m, o)) add(m.id, o.id, t);
      }
    }
    covered = t;
    if (signal && signal.aborted) break;
    if (++n % (signal ? 1 : 4) === 0) { if (onProgress) onProgress((t - from) / Math.max(0.001, end - from)); await sleep(); if (Date.now() - started > budgetMs) break; }
  }
  api.seek(Math.min(S.t, p.duration), true);
  const list = [...found.values()].flat().sort((x, y) => x.a - y.a);
  return { list, covered, complete: covered >= end - 1.5 / fps };
}
export const clipLine = (c) => `CLIPPING: ${c.who} goes through ${c.what} at ${c.a.toFixed(1)}-${c.b.toFixed(1)}s`;
export function clipReport(r) {
  const out = r.list.slice(0, 12).map(clipLine);
  if (r.list.length > 12) out.push(`...and ${r.list.length - 12} more clipping ranges.`);
  if (!r.complete) out.push(`(clipping checked up to ${r.covered.toFixed(1)}s only: check a later range with review)`);
  return out.length ? out : ['No clipping found.'];
}

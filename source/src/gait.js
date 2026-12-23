// Distance-driven walking (walks only; runs have airborne phases and keep clock time): the clip is advanced by how far the body has really travelled, using the backward
// travel of the planted foot measured from the clip itself. The planted foot therefore stays where it was put.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { evalPose } from './anim.js';

const N = 96, tables = new Map();
const isRun = (clip) => /^(cmu_run_run_|run_)(09_01|jog_02|veer|neutral|fast|slow)/.test(clip || '');
export const isGait = (clip) => /^walk_(neutral|cool|fast|slow|stroll)/.test(clip || '') || isRun(clip);

// { d: cumulative body travel (model units) at N+1 evenly spaced clip times, stride, dur } or null
export function gaitTable(key, model, root, clip) {          // clip must already be in place (no root motion)
  const id = key + '|' + clip.name;
  if (tables.has(id)) return tables.get(id);
  // the copy must not carry userData: three.js copies it through JSON, and some outfits keep live object links there
  const kept = []; model.traverse((n) => { kept.push([n, n.userData]); n.userData = {}; });
  let ghost; try { ghost = clone(model); } finally { for (const [n, u] of kept) n.userData = u; }
  const holder = new THREE.Group(); holder.add(ghost);
  let L = null, R = null;
  ghost.traverse((n) => { if (!n.isBone) return; if (/l.?foot$/i.test(n.name)) L = L || n; if (/r.?foot$/i.test(n.name)) R = R || n; });
  let out = null;
  if (L && R) {
    const mixer = new THREE.AnimationMixer(ghost); mixer.clipAction(clip).play();
    const s = [];
    for (let i = 0; i <= N; i++) {
      mixer.setTime((i % N) / N * clip.duration); holder.updateMatrixWorld(true);
      s.push([L.getWorldPosition(new THREE.Vector3()), R.getWorldPosition(new THREE.Vector3())]);
    }
    // runs: only a foot on the floor says how far the body went; in the air the body keeps the same pace
    if (isRun(clip.name)) {
      const floorY = Math.min(...s.flatMap((p) => [p[0].y, p[1].y])), rise = Math.max(...s.flatMap((p) => [p[0].y, p[1].y])) - floorY;
      const stance = [];
      for (let i = 0; i < N; i++) {
        const k = s[i][0].y + s[i + 1][0].y <= s[i][1].y + s[i + 1][1].y ? 0 : 1, back = s[i][k].z - s[i + 1][k].z;
        stance.push(Math.max(s[i][k].y, s[i + 1][k].y) < floorY + 0.18 * rise && back > 0 ? back : null);
      }
      const on = stance.filter((v) => v !== null).sort((a, b) => a - b), pace = on.length ? on[Math.floor(on.length / 2)] : 0;
      const d = [0];
      for (let i = 0; i < N; i++) d.push(d[i] + Math.max(0.6 * pace, Math.min(1.5 * pace, stance[i] ?? pace)));
      if (d[N] > 0.2) out = { d, stride: d[N], dur: clip.duration };
    } else {
    // per step: backward travel of the weight-bearing foot (of the two near the floor, the one moving back)
    let inc = [];
    for (let i = 0; i < N; i++) {
      const h = [0, 1].map((k) => s[i][k].y + s[i + 1][k].y), back = [0, 1].map((k) => s[i][k].z - s[i + 1][k].z);
      const low = Math.min(h[0], h[1]);
      inc.push(Math.max(0, ...[0, 1].filter((k) => h[k] < low + 0.05).map((k) => back[k])));
    }
    // no flat spots: a stretch with no travel would make the pose jump, so smooth and keep a minimum pace
    const total = inc.reduce((a, b) => a + b, 0), floor = 0.6 * total / N;
    inc = inc.map((_, i) => { let v = 0; for (let j = -4; j <= 4; j++) v += inc[(i + j + N) % N]; return Math.max(floor, v / 9); });
    const k = total / (inc.reduce((a, b) => a + b, 0) || 1);
    const d = [0];
    for (let i = 0; i < N; i++) d.push(d[i] + inc[i] * k);
    if (d[N] > 0.2) out = { d, stride: d[N], dur: clip.duration };
    }
  }
  tables.set(id, out);
  return out;
}

const distAt = (g, lt) => { const x = (((lt % g.dur) + g.dur) % g.dur) / g.dur * N, i = Math.floor(x); return g.d[i] + (g.d[Math.min(N, i + 1)] - g.d[i]) * (x - i); };
function timeAt(g, dist) {
  const x = ((dist % g.stride) + g.stride) % g.stride;
  let lo = 0, hi = N;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (g.d[m] <= x) lo = m; else hi = m; }
  const span = g.d[hi] - g.d[lo];
  return ((lo + (span > 1e-9 ? (x - g.d[lo]) / span : 0)) / N) * g.dur;
}

// signed distance walked between two times: forward positive, stepping backwards negative
function walked(project, id, t0, t1) {
  let prev = evalPose(project, id, 'critter', t0), total = 0;
  for (let i = 1, n = Math.ceil((t1 - t0) * 24); i <= n; i++) {
    const p = evalPose(project, id, 'critter', Math.min(t1, t0 + i / 24));
    const dx = p.px - prev.px, dz = p.pz - prev.pz, a = (p.ry || 0) * Math.PI / 180;
    total += Math.hypot(dx, dz) * (dx * Math.sin(a) + dz * Math.cos(a) < -1e-6 ? -1 : 1);
    prev = p;
  }
  return total;
}

// local clip time for a walk that started at e.t, or null when this entry is not actually travelling
export function gaitTime(g, project, id, e, t, unit) {
  if (!g || Math.abs(walked(project, id, e.t, e.t + 1.5)) < 0.3) return null;      // walking on the spot (treadmill): keep clip time
  return timeAt(g, distAt(g, e.off || 0) + walked(project, id, e.t, Math.max(e.t, t)) / unit);
}

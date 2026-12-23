// Turn a one-shot motion capture (e.g. a real CMU run) into a seamless loop: find the stretch whose end pose is closest to its start,
// then spread the small remaining difference over the whole cycle so there is no pop at the seam.
import * as THREE from 'three';

const cache = new WeakMap();
export const needsCycle = (name) => /^cmu_run_run_(09_01|jog_02_03|veer_(left|right)_16_4[89])$/.test(name || '');

export function cycleClip(clip, minLen = 0.6, maxLen = 0.9) {
  let out = cache.get(clip); if (out) return out;
  const fps = 60, dur = clip.duration, lerps = clip.tracks.map((tr) => tr.createInterpolant());
  const at = (i, t) => Array.from(lerps[i].evaluate(Math.min(dur, Math.max(0, t))));
  const rot = clip.tracks.map((tr) => tr.name.endsWith('.quaternion'));
  const cost = (a, b) => {
    let c = 0;
    clip.tracks.forEach((tr, i) => { if (!rot[i]) return; for (const d of [0, 1 / fps * 3]) { const p = at(i, a + d), q = at(i, b + d); c += 1 - Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3]); } });
    return c;
  };
  let best = null;
  for (let len = Math.min(minLen, dur); len <= Math.min(maxLen, dur) + 1e-6; len += 1 / fps)
    for (let a = 0; a + len <= dur + 1e-6; a += 1 / fps) { const c = cost(a, a + len); if (!best || c < best.c) best = { a, len, c }; }
  const n = Math.round(best.len * fps), times = Array.from({ length: n + 1 }, (_, k) => (k / n) * best.len);
  const tracks = clip.tracks.map((tr, i) => {
    const size = tr.getValueSize(), v = [], first = at(i, best.a), last = at(i, best.a + best.len);
    const fix = rot[i] ? new THREE.Quaternion().fromArray(last).invert().multiply(new THREE.Quaternion().fromArray(first)) : null;
    for (let k = 0; k <= n; k++) {
      const u = k / n, x = at(i, best.a + times[k]);
      if (rot[i]) v.push(...new THREE.Quaternion().fromArray(x).multiply(new THREE.Quaternion().slerp(fix, u)).normalize().toArray());
      else for (let j = 0; j < size; j++) v.push(x[j] + (first[j] - last[j]) * u);
    }
    return new tr.constructor(tr.name, times, v);
  });
  out = new THREE.AnimationClip(clip.name, best.len, tracks);
  cache.set(clip, out); return out;
}

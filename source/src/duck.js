// AUDIO DUCKING: music (or effects) dip while people talk. Opt-in per scene, so existing films sound exactly as before.
//   scene: "duck": true                                   music drops by 60% under dialogue (attack 0.12 s, release 0.5 s)
//          "duck": { "amount": 0.7, "attack": 0.1, "release": 0.6, "targets": "music" | "sfx" | "all", "under": "speech" }
//          "duck": { "windows": [[3, 5], [9, 11.5]] }     duck under these time ranges instead of dialogue
// Pure code (no DOM, no Web Audio objects of its own): the mixer passes in its gain parameters.
const clamp = (v, a, b) => Math.max(a, Math.min(b, +v));
export function duckOptions(project) {
  const d = project && project.duck; if (!d) return null;
  const o = d === true ? {} : typeof d === 'object' ? d : null; if (!o) return null;
  return { amount: clamp(o.amount ?? 0.6, 0, 0.95), attack: clamp(o.attack ?? 0.12, 0.01, 2), release: clamp(o.release ?? 0.5, 0.05, 4), targets: ['music', 'sfx', 'all'].includes(o.targets) ? o.targets : 'music', windows: Array.isArray(o.windows) ? o.windows.filter((w) => Array.isArray(w) && w.length >= 2 && +w[1] > +w[0]).map((w) => [+w[0], +w[1]]) : null };
}
// does this audio entry get ducked? (music tracks live under audio/music/)
export const isDuckable = (path, o) => !!path && (o.targets === 'all' || (o.targets === 'music') === /\/music\//.test(path));
// time ranges to duck under: explicit windows, else every dialogue line (start .. start + length + a short tail)
export function windowsOf(project, o, durOf, onScreen = (t) => t) {      // onScreen: action time -> film time (slow motion)
  if (o.windows) return o.windows.map((w) => [onScreen(w[0]), onScreen(w[1])]);
  const out = [];
  for (const id of Object.keys(project.speech || {})) for (const e of project.speech[id]) { const d = durOf(e); if (d > 0) { const at = onScreen(e.t); out.push([at, at + d + 0.15]); } }
  return out;
}
// sort and merge ranges closer than `gap`, so one dip covers a quick back-and-forth conversation (and ramps never overlap)
export function mergeWindows(wins, gap) {
  const s = wins.map((w) => [w[0], w[1]]).sort((a, b) => a[0] - b[0]), out = [];
  for (const w of s) { const l = out[out.length - 1]; if (l && w[0] - l[1] < gap) l[1] = Math.max(l[1], w[1]); else out.push(w); }
  return out;
}
// write the gain envelope onto an AudioParam-like object (setValueAtTime / linearRampToValueAtTime). shift: context time = project time + shift.
export function schedule(param, vol, wins, o, shift = 0) {
  const lo = vol * (1 - o.amount);
  for (const w of wins) {
    const a = w[0] + shift, b = w[1] + shift;
    if (b <= 0) continue;
    if (a - o.attack <= 0) param.setValueAtTime(lo, 0);                              // already inside the dip when this sound starts
    else { param.setValueAtTime(vol, a - o.attack); param.linearRampToValueAtTime(lo, a); }
    param.setValueAtTime(lo, Math.max(b, 0.001)); param.linearRampToValueAtTime(vol, Math.max(b, 0.001) + o.release);
  }
}
// the gain at project time t, for tests and tools (the same curve `schedule` draws)
export function gainAt(t, vol, wins, o) {
  const lo = vol * (1 - o.amount); let g = vol;
  for (const w of wins) {
    if (t >= w[0] - o.attack && t < w[0]) g = vol + (lo - vol) * ((t - (w[0] - o.attack)) / o.attack);
    else if (t >= w[0] && t < w[1]) g = lo;
    else if (t >= w[1] && t < w[1] + o.release) g = lo + (vol - lo) * ((t - w[1]) / o.release);
  }
  return g;
}

// SLOW MOTION AND SPEED RAMPS. Scripts are written in "action time"; the film plays in "screen time".
// project.warp = [{ t, dur, rate, ramp }] (action seconds). Everything visual is evaluated at actionTime(screen);
// sounds and dialogue start at screenTime(action) and keep their normal pitch and speed. Pure code, no DOM.
const tables = new Map();
const smooth = (u) => u * u * (3 - 2 * u);
function rateAt(warp, a) {
  let r = 1;
  for (const w of warp) {
    const x = a - w.t; if (x <= 0 || x >= w.dur) continue;
    const e = w.ramp > 0 ? Math.min(1, x / w.ramp, (w.dur - x) / w.ramp) : 1;
    r *= 1 + (w.rate - 1) * smooth(e);
  }
  return r;
}
// matching lists of action times and screen times; straight lines between the points
function table(warp) {
  const key = JSON.stringify(warp);
  let T = tables.get(key); if (T) return T;
  const cuts = new Set([0]);
  for (const w of warp) {
    const ramp = Math.min(w.ramp, w.dur / 2);
    for (const x of [w.t, w.t + w.dur]) cuts.add(x);
    for (let i = 0; i <= 24 && ramp > 0; i++) { cuts.add(w.t + (ramp * i) / 24); cuts.add(w.t + w.dur - (ramp * i) / 24); }
  }
  const A = [...cuts].sort((x, y) => x - y), S = [0];
  for (let i = 1; i < A.length; i++) S.push(S[i - 1] + (A[i] - A[i - 1]) / rateAt(warp, (A[i] + A[i - 1]) / 2));
  T = { A, S }; if (tables.size > 50) tables.clear(); tables.set(key, T);
  return T;
}
function lerpOn(X, Y, x) {
  const n = X.length - 1;
  if (x <= X[0]) return Y[0] + (x - X[0]);
  if (x >= X[n]) return Y[n] + (x - X[n]);
  let i = 1; while (X[i] < x) i++;
  return Y[i - 1] + ((Y[i] - Y[i - 1]) * (x - X[i - 1])) / (X[i] - X[i - 1]);
}
export function actionTime(project, screen) { const w = project && project.warp; if (!w || !w.length) return screen; const T = table(w); return lerpOn(T.S, T.A, screen); }
export function screenTime(project, action) { const w = project && project.warp; if (!w || !w.length) return action; const T = table(w); return lerpOn(T.A, T.S, action); }

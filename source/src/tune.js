// Voice, sound and face tuning. Film (project.tune) wins over what the labs saved in this browser.
export const DEF = { pitch: 0, bass: 0, mid: 0, treble: 0, echo: 0, reverb: 0, radio: 0, pan: 0 };
export function getTune(project, kind, id) {
  let local = {}; try { local = JSON.parse(localStorage.getItem('toon.tune') || '{}'); } catch (e) { /* blocked */ }
  return (project && project.tune && project.tune[kind] && project.tune[kind][id]) || (local[kind] && local[kind][id]) || null;
}
const shifted = new WeakMap();
// Pitch shift that keeps the length (so lip-sync stays in time): resample grains, overlap-add.
export function pitched(ctx, buf, semi) {
  if (!semi) return buf;
  let m = shifted.get(buf); if (!m) shifted.set(buf, (m = new Map()));
  if (m.has(semi)) return m.get(semi);
  const r = 2 ** (semi / 12), N = 2048, hop = N / 4, out = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const a = buf.getChannelData(c), o = out.getChannelData(c);
    for (let s = -N + hop; s < buf.length; s += hop) for (let i = 0; i < N; i++) {
      const j = s + i, p = s + i * r, k = Math.floor(p);
      if (j < 0 || j >= o.length || k < 0 || k + 1 >= a.length) continue;
      o[j] += (a[k] + (a[k + 1] - a[k]) * (p - k)) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)) / 2;
    }
  }
  m.set(semi, out); return out;
}
// source -> EQ -> pan -> dest, with optional echo and reverb sends
export function connect(ctx, t, src, dest) {
  if (!t) return src.connect(dest);
  let n = src;
  const add = (x) => { n.connect(x); n = x; return x; };
  const f = (type, hz, gain) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = hz; b.gain.value = gain || 0; return add(b); };
  if (t.radio) { f('highpass', 500); f('lowpass', 2800); }
  f('lowshelf', 200, t.bass); f('peaking', 1200, t.mid); f('highshelf', 4000, t.treble);
  if (t.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = t.pan; add(p); }
  n.connect(dest);
  if (t.echo) { const d = ctx.createDelay(1), g = ctx.createGain(), w = ctx.createGain(); d.delayTime.value = 0.23; g.gain.value = 0.35; w.gain.value = t.echo; n.connect(d); d.connect(g); g.connect(d); d.connect(w); w.connect(dest); }
  if (t.reverb) {
    const len = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let s = 7 + c; for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 1073741824 - 1) * (1 - i / len) ** 3; } }
    const v = ctx.createConvolver(), w = ctx.createGain(); v.buffer = ir; w.gain.value = t.reverb; n.connect(v); v.connect(w); w.connect(dest);
  }
}

// Copy what the labs saved in this browser into the film, so it travels with the saved file and other devices.
export function bake(project) {
  let local; try { local = JSON.parse(localStorage.getItem('toon.tune') || 'null'); } catch (e) { return project; }
  if (local) { project.tune = project.tune || {}; for (const k of Object.keys(local)) project.tune[k] = { ...project.tune[k], ...local[k] }; }
  return project;
}

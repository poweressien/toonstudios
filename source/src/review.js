// Playback review: lets an AI that cannot watch or listen still judge a clip.
//  - a contact sheet of evenly spaced frames (what "watching" would show)
//  - motion numbers from the 3D skeletons (foot sliding, pose pops, floating), sampled at 12 fps
//  - an audio report (loudness over time and which spoken lines have no sound)
import { motionCheck } from './motioncheck.js';
import { clipCheck, clipReport } from './clipcheck.js';
import { drawCaptions, drawScreenFx, applyLook } from './overlay.js';
import { screenTime } from './timewarp.js';
import { mixToBuffer, cache, skey, entryDur } from './speech.js';
import { ACTOR_UNITS as U } from './bodies.js';

const sleep = () => new Promise((r) => setTimeout(r, 0));       // lets the live-link heartbeat run during long work
const FPS = 12, PARTS = { lf: /L[_ ]?Foot$|LeftFoot$/i, rf: /R[_ ]?Foot$|RightFoot$/i, head: /[_ ]Head$|^Head$|mixamorigHead$/i, lh: /L[_ ]?Hand$|LeftHand$/i, rh: /R[_ ]?Hand$|RightHand$/i };

function bonesOf(rig) {
  const out = {};
  rig.root.traverse((n) => { if (!n.isBone) return; for (const [k, rx] of Object.entries(PARTS)) if (!out[k] && rx.test(n.name)) out[k] = n; });
  return out;
}
const posOf = (b) => { b.updateWorldMatrix(true, false); const e = b.matrixWorld.elements; return [e[12], e[13], e[14]]; };
const merge = (list) => { const out = []; for (const x of list) { const l = out[out.length - 1]; if (l && l.k === x.k && x.t - l.b <= 1.5 / FPS) { l.b = x.t; l.v = Math.max(l.v, x.v); } else out.push({ k: x.k, a: x.t, b: x.t, v: x.v }); } return out; };

export async function motionNumbers(api, from, to, budgetMs = 30000) {
  const { S, stage } = api, p = S.project, started = Date.now();
  const actors = p.objects.filter((o) => o.avatar && !/^_crowd/.test(o.id)).slice(0, 6);
  const tracks = Object.fromEntries(actors.map((o) => [o.id, []]));
  let t = from, n = 0;
  for (; t <= to + 1e-6; t += 1 / FPS) {
    api.seek(t, true);
    for (const o of actors) {
      const rig = stage.rigs.get(o.id); if (!rig) continue;
      const bones = rig._reviewBones || (rig._reviewBones = bonesOf(rig)), s = { t };
      for (const [k, b] of Object.entries(bones)) s[k] = posOf(b);
      tracks[o.id].push(s);
    }
    if (++n % 6 === 0) { await sleep(); if (Date.now() - started > budgetMs) break; }
  }
  const lines = [], covered = Math.min(to, t);
  if (t < to - 0.2) lines.push(`(motion numbers cover ${from.toFixed(1)}-${covered.toFixed(1)} s only: review a shorter range for the rest)`);
  const down = (p.ragdolls || []).map((r) => ({ who: r.who, t: screenTime(p, r.t), end: screenTime(p, r.t + (r.dur ?? p.duration) + 3) }));                        // knocked-down bodies are judged by eye
  for (const [id, tr] of Object.entries(tracks)) {
    if (tr.length < 3 || !tr[0].lf || !tr[0].rf) continue;
    const floor = Math.min(...tr.flatMap((s) => [s.lf[1], s.rf[1]])), slide = [], pop = [];
    const falls = down.concat((p.seats || []).map((x) => ({ who: x.who, t: screenTime(p, x.t), end: screenTime(p, x.t1 ?? p.duration) + 0.5 }))).filter((d) => d.who === id);
    for (let i = 1; i < tr.length; i++) {
      const a = tr[i - 1], b = tr[i]; if (falls.some((d) => b.t >= d.t - 0.1 && b.t <= d.end)) continue;
      // when feet are on the ground, at least one of them must stay where it is (the other may be swinging low)
      const down2 = ['lf', 'rf'].filter((f) => a[f][1] < floor + 0.05 * U && b[f][1] < floor + 0.05 * U);
      if (down2.length) { const v = Math.min(...down2.map((f) => Math.hypot(b[f][0] - a[f][0], b[f][2] - a[f][2]) * FPS / U)); if (v > 0.45) slide.push({ k: 'slide', t: b.t, v }); }
      if (i > 1) for (const k of ['head', 'lh', 'rh', 'lf', 'rf']) {
        const z = tr[i - 2]; if (!b[k]) continue;
        const acc = Math.hypot(b[k][0] - 2 * a[k][0] + z[k][0], b[k][1] - 2 * a[k][1] + z[k][1], b[k][2] - 2 * a[k][2] + z[k][2]) * FPS * FPS / U;
        if (acc > (k === 'head' ? 45 : 110)) pop.push({ k: 'pop', t: b.t, v: acc });
      }
    }
    pop.sort((x, y) => x.t - y.t);
    const s = merge(slide).filter((x) => x.b - x.a >= 0.24), q = merge(pop);
    lines.push(`${id}: ${s.length ? 'FOOT SLIDING at ' + s.slice(0, 5).map((x) => `${x.a.toFixed(1)}-${x.b.toFixed(1)}s (${x.v.toFixed(1)} m/s)`).join(', ') : 'feet hold the ground'}; ${q.length ? 'SUDDEN POSE CHANGE at ' + q.slice(0, 6).map((x) => x.a.toFixed(1) + 's').join(', ') + ' (normal for a hit or a fall, a fault anywhere else)' : 'movement is continuous'}.`);
  }
  return lines;
}

function kneeShake(api, from, to) {
  const { S, stage } = api, bad = {};
  for (let t = from; t + 0.07 <= to; t += 0.25) {
    const s = [0, 1, 2].map((i) => { api.seek(t + i / 30, true); const out = {};
      for (const o of S.project.objects) { const rig = o.avatar && stage.rigs.get(o.id); if (!rig) continue;
        rig.root.traverse((n) => { if (n.isBone && /(L|R)[_ ]?(Calf|Foot)$/.test(n.name)) out[o.id + '|' + n.name] = posOf(n); }); }
      return out; });
    for (const k of Object.keys(s[0])) { if (!/Calf$/.test(k) || !s[1][k] || !s[2][k]) continue;
      const foot = k.replace('Calf', 'Foot'), moved = s[0][foot] && Math.hypot(...[0, 1, 2].map((c) => s[2][foot][c] - s[0][foot][c]));
      const jerk = Math.hypot(...[0, 1, 2].map((c) => s[2][k][c] - 2 * s[1][k][c] + s[0][k][c]));
      if (moved < 0.02 && jerk > 0.02) (bad[k.split('|')[0]] = bad[k.split('|')[0]] || []).push(t.toFixed(1)); }
  }
  const lines = Object.entries(bad).map(([id, at]) => id + ': LEGS SHAKING while standing at ' + at.slice(0, 6).join(', ') + ' s');
  return lines.length ? lines : ['No leg shaking found while standing.'];
}
export async function audioReport(api, from, to) {
  const p = api.S.project, out = [], lines = Object.entries(p.speech || {}).flatMap(([who, es]) => es.filter((e) => e.text || e.file).map((e) => ({ who, e }))).sort((a, b) => a.e.t - b.e.t);
  const silent = lines.filter(({ e }) => !cache.get(skey(e)));
  for (const { who, e } of lines) { const c = cache.get(skey(e)), at = screenTime(p, e.t); out.push(`  ${at.toFixed(1)}-${(at + (c ? c.buffer.duration : entryDur(e))).toFixed(1)}s ${who}: "${(e.text || '').slice(0, 60)}" ${c ? 'has sound' : (e.voice || 'browser') === 'browser' && !e.file ? 'BROWSER VOICE: heard in preview only, NOT in an MP4' : 'NO SOUND (voice not generated)'}`); }
  const b = await mixToBuffer(p);
  if (!b) return [`Audio: SILENT FILM (no sound at all).`, ...out];
  const d = b.getChannelData(0), sr = b.sampleRate, marks = [];
  let peak = 0, quiet = 0, total = 0;
  for (let t = from; t < to - 0.01; t += 0.5) {
    let s = 0, n = 0; for (let k = Math.floor(t * sr); k < Math.min(d.length, Math.floor((t + 0.5) * sr)); k++) { s += d[k] * d[k]; n++; const a = Math.abs(d[k]); if (a > peak) peak = a; }
    const r = n ? Math.sqrt(s / n) : 0; total++; if (r < 0.004) quiet++; marks.push(r < 0.004 ? '.' : r < 0.03 ? '-' : r < 0.12 ? '=' : '#');
  }
  return [`Audio, one mark per 0.5 s ( . silent  - soft  = normal  # loud ): ${marks.join('')}`, `Peak ${peak.toFixed(2)}${peak > 0.99 ? ' (CLIPPING: lower the volumes)' : ''}; silent ${Math.round(100 * quiet / Math.max(1, total))}% of the range.${silent.length ? ` ${silent.length} spoken line(s) have no rendered sound.` : ''}`, ...out];
}

export async function review(api, { from = 0, to, frames = 12 } = {}) {
  const { S, stage } = api, p = S.project, home = S.t;
  from = Math.max(0, Math.min(p.duration - 0.1, +from || 0)); to = Math.max(from + 0.1, Math.min(p.duration, to == null ? p.duration : +to));
  frames = Math.max(4, Math.min(24, Math.round(frames)));
  const tall = p.height > p.width, cols = Math.min(frames, tall ? (frames > 12 ? 6 : 4) : (frames > 12 ? 4 : 3));
  const rows = Math.ceil(frames / cols), cw = Math.floor((tall ? 1200 : 1280) / cols), ch = Math.round(cw * p.height / p.width);
  const sheet = document.createElement('canvas'); sheet.width = cw * cols; sheet.height = ch * rows;
  const sx = sheet.getContext('2d'); sx.fillStyle = '#000'; sx.fillRect(0, 0, sheet.width, sheet.height);
  const cell = document.createElement('canvas'); cell.width = cw; cell.height = ch; const cx = cell.getContext('2d');
  const started = Date.now(); let drawn = 0, step = (to - from) / Math.max(1, frames - 1);
  for (let i = 0; i < frames; i++) {
    const t = Math.min(to, from + i * step);
    api.seek(t, true);
    cx.drawImage(stage.renderer.domElement, 0, 0, cw, ch); applyLook(cx, cw, ch, p); drawScreenFx(cx, cw, ch, p, t); drawCaptions(cx, cw, ch, p, t);
    cx.fillStyle = 'rgba(0,0,0,0.65)'; cx.fillRect(0, 0, 62, 18); cx.fillStyle = '#fff'; cx.font = '12px sans-serif'; cx.textBaseline = 'middle'; cx.fillText(t.toFixed(2) + 's', 6, 9);
    sx.drawImage(cell, (i % cols) * cw, Math.floor(i / cols) * ch); drawn++;
    await sleep(); if (Date.now() - started > 25000) break;
  }
  const motion = [...await motionNumbers(api, from, to), ...kneeShake(api, from, to)];
  const faults = motionCheck(p);
  const clips = clipReport(await clipCheck(api, { from, to }));
  let audio; try { audio = await audioReport(api, from, to); } catch (e) { audio = ['Audio could not be mixed: ' + (e.message || e)]; }
  api.seek(home, true);
  const report = [`Review of ${from.toFixed(1)}-${to.toFixed(1)} s, ${drawn} frames ${step.toFixed(2)} s apart (read left to right, top to bottom).`,
    'Motion:', ...motion.map((l) => '  ' + l), ...(faults.length ? faults.map((l) => '  ' + l) : ['  no jumps, overlaps or walking on the spot found']), 'Solid objects:', ...clips.map((l) => '  ' + l), ...audio].join('\n');
  return { mime: 'image/jpeg', data: sheet.toDataURL('image/jpeg', 0.84).split(',')[1], report };
}

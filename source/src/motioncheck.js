// Automatic motion QA: samples the compiled scene and lists what would look broken on screen.
import { evalPose } from './anim.js';

export function repeatedScenes(scenes) {
  const seen = new Map(), out = [];
  scenes.forEach((s, i) => {
    const k = JSON.stringify([s.cast, s.props, s.timeline, s.camera, s.clip]);
    if (seen.has(k)) out.push(`motion: scene ${i + 1} repeats scene ${seen.get(k) + 1}`); else seen.set(k, i);
  });
  return out;
}

export function motionCheck(p) {
  const out = [], step = 1 / 12, objs = p.objects || [], last = {}, turns = {}, open = {};
  const add = (kind, who, t) => {             // merge consecutive samples into one time range
    const k = kind + '|' + who, o = open[k];
    if (o && t - o.b <= step * 1.5) o.b = t; else { open[k] = { kind, who, a: t, b: t }; out.push(open[k]); }
  };
  const seated = (id, t) => (p.seats || []).some((s) => s.who === id && t >= s.t && (s.t1 == null || t <= s.t1 + s.exit));
  const climbing = (id, t) => (p.climbs || []).some((c) => c.who === id && t >= c.t && (c.end == null || t < c.end));
  const clipAt = (id, t) => { let c = null; for (const e of (p.clips && p.clips[id]) || []) if (e.t <= t) c = e; else break; return c; };
  for (let t = 0; t <= p.duration; t += step) {
    const now = {};
    for (const o of objs) {
      const q = evalPose(p, o.id, o.kind, t), l = last[o.id]; now[o.id] = q; last[o.id] = q;
      if (!l) continue;
      const dx = q.px - l.px, dz = q.pz - l.pz, v = Math.hypot(dx, dz) / step, riding = seated(o.id, t) || climbing(o.id, t) || (p.attach || []).some((a) => a.who === o.id);
      if (riding) continue;
      if (v > 40) add('sudden jump', o.id, t);
      if (v > 0.6) {
        const tn = turns[o.id] || (turns[o.id] = { d: null, at: [] });
        if (tn.d && dx * tn.d[0] + dz * tn.d[1] < -0.7 * Math.hypot(dx, dz) * Math.hypot(...tn.d)) { tn.at = tn.at.filter((x) => t - x < 6); tn.at.push(t); if (tn.at.length >= 2) add('back-and-forth movement', o.id, t); }
        tn.d = [dx, dz];
      }
      if (o.avatar) {
        const c = clipAt(o.id, t), walking = c && /walk|run/.test(c.clip);
        if (v > 0.8 && !walking && !(p.flinches || []).some((f) => f.who === o.id && t >= f.t && t <= f.t + 0.8)) add('sliding (moving without walking)', o.id, t);
        if (walking && !c.ramp && v < 0.1) add('walking on the spot', o.id, t);
      }
    }
    const people = objs.filter((o) => o.avatar && !o.phantom && !seated(o.id, t) && !climbing(o.id, t));
    people.forEach((a, i) => {
      for (const b of people.slice(i + 1)) if (now[a.id] && Math.hypot(now[a.id].px - now[b.id].px, now[a.id].pz - now[b.id].pz) < 0.8) add('overlap', a.id + ' + ' + b.id, t);
      for (const c of objs) if (/car|ferrari|^kv-|bus|truck|sedan/.test(c.glb || '') && Math.hypot(now[a.id].px - now[c.id].px, now[a.id].pz - now[c.id].pz) < 1.6) add('overlap', a.id + ' + ' + c.id, t);
    });
  }
  // camera: hard cuts that come too quickly
  const cuts = [], d = [], ts = []; let c0 = null;
  for (let t = 0; t <= p.duration; t += step) {
    const c = evalPose(p, 'camera', 'camera', t);
    if (c0) { d.push(Math.hypot(c.cx - c0.cx, c.cy - c0.cy, c.cz - c0.cz)); ts.push(t); }
    c0 = c;
  }
  // a cut is a jump far bigger than the movement around it; a fast chase camera moves a lot on EVERY sample
  d.forEach((v, i) => { if (v > 2.5 && v > 2.5 * Math.min(d[i - 1] ?? 0, d[i + 1] ?? 0) + 1) cuts.push(ts[i]); });
  // an actor moved to a new mark exactly on a camera cut is never seen jumping
  const hidden = (r) => r.kind === 'sudden jump' && cuts.some((c) => Math.abs(c - r.a) <= step * 1.5);
  const msgs = out.filter((r) => !hidden(r) && (r.kind === 'sudden jump' || r.kind.startsWith('back') || r.b - r.a >= 0.25)).map((r) => `motion: ${r.kind}: ${r.who} at ${r.a.toFixed(1)}-${r.b.toFixed(1)}s`);
  cuts.forEach((t, i) => { if (i && t - cuts[i - 1] > step * 1.5 && t - cuts[i - 1] < 1.5) msgs.push(`motion: camera shot only ${(t - cuts[i - 1]).toFixed(1)}s long at ${cuts[i - 1].toFixed(1)}s`); });
  return msgs.slice(0, 20);
}

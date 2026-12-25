// "continue": true on a film scene picks up where the previous scene ended: positions, speed, drivers, props and camera.
import { evalPose } from './anim.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
// cars keep their speed across a join, so drives next to one do not brake or pull away
export const rolling = (sc) => ({ ...sc, timeline: (sc.timeline || []).map((c) => (c.do === 'drive' && c.ease == null ? { ...c, ease: false } : c)) });

export function continueFrom(prevScript, prev, scene) {
  const end = prev.duration, out = { ...scene };
  for (const k of ['set', 'look', 'style', 'quality', 'world', 'prefabs']) if (out[k] == null && prevScript[k] != null) out[k] = clone(prevScript[k]);
  for (const [key, kind] of [['cast', 'critter'], ['props', 'prop']]) {
    const mine = new Map((scene[key] || []).map((o) => [o.id, o]));
    const kept = (prevScript[key] || []).map((o) => {
      const q = evalPose(prev, o.id, kind, end), now = { ...o, at: [q.px, q.pz], face: q.ry || 0 }, own = mine.get(o.id);
      mine.delete(o.id);
      return { ...now, ...own };
    });
    out[key] = [...kept, ...mine.values()];
  }
  const tl = scene.timeline || [], first = [];
  for (const s of prev.seats || []) if (s.t1 == null && !tl.some((c) => c.who === s.who && c.do === 'seat')) first.push({ who: s.who, do: 'seat', car: s.car, seat: s.seat, t: 0, dur: 0, door: false });
  for (const [id, d] of Object.entries(prev._drives || {})) {
    if (d.end <= end + 0.05 || tl.some((c) => c.who === id && c.do === 'drive')) continue;      // parked, or the new scene steers it
    const q = evalPose(prev, id, 'prop', end), h = ((q.ry || 0) + (d.reverse ? 180 : 0)) * Math.PI / 180, run = d.speed * ((scene.duration || prevScript.duration || 8) + 2);
    first.push({ who: id, do: 'drive', t: 0, speed: d.speed, reverse: d.reverse, ease: false, path: [[q.px + Math.sin(h) * run, q.pz + Math.cos(h) * run]] });
  }
  const isCam = (c) => c.who === 'camera';
  if (!tl.some((c) => isCam(c) && !(c.t > 0)) && !(scene.camera || []).some((c) => !(c.t > 0))) {
    const last = (prevScript.timeline || []).filter(isCam).sort((a, b) => (a.t || 0) - (b.t || 0)).pop();
    if (last) first.push({ ...clone(last), t: 0 });                 // same framing on both sides of the join (match cut)
    else if ((prevScript.camera || []).length) out.camera = [{ ...clone(prevScript.camera[prevScript.camera.length - 1]), t: 0, dur: 0 }, ...(scene.camera || [])];
  }
  // music and ambience carry on from where they were, instead of starting again at every join
  const loops = (prevScript.audio || []).filter((a) => a.loop && !a.dur), mine = scene.audio || [];
  const key = (a) => a.id || a.sfx || a.music || a.file || a.path;
  const at = (a) => (+a.offset || 0) + end - (+a.t || 0);
  out.audio = [...loops.filter((a) => !mine.some((b) => key(b) === key(a))).map((a) => ({ ...a, t: 0, offset: at(a) })),
    ...mine.map((b) => { const a = loops.find((x) => key(x) === key(b)); return a && b.loop && !(b.t > 0) && b.offset == null ? { ...b, offset: at(a) } : b; })];
  out.timeline = [...first, ...tl];
  return out;
}

// seated drivers act by default ("act": false on the seat command turns it off): hands on the wheel, changing face, glances at the other cars
export function actDrivers(script) {
  const tl = script.timeline || [], extra = [], end = script.duration || 8;
  const seats = tl.filter((c) => c.do === 'seat' && (c.seat || 'driver') === 'driver' && c.act !== false);
  for (const s of seats) {
    const who = s.who, mine = tl.filter((c) => c.who === who), now = s.door === false && !(s.t > 0.05), t0 = now ? 0 : (s.t || 0) + (s.dur ?? 0.9), other = seats.find((x) => x !== s);
    if (!mine.some((c) => c.do === 'reach')) for (const h of ['l', 'r']) extra.push({ who, do: 'reach', hand: h, target: { id: s.car, wheel: h }, t: t0, dur: now ? 0 : 0.3 });
    if (!mine.some((c) => c.do === 'express')) ['determined', 'smug', 'surprised', 'determined', 'grin'].forEach((mood, i) => { const t = t0 + 0.5 + i * 3.5 + seats.indexOf(s); if (t < end - 1) extra.push({ who, do: 'express', mood, t, dur: 2 }); });
    if (other && !mine.some((c) => c.do === 'look')) for (let t = t0 + 3 + seats.indexOf(s) * 2; t < end - 2; t += 7) extra.push({ who, do: 'look', target: other.car, t, dur: 0.4 }, { who, do: 'look', target: null, t: t + 1.4, dur: 0.4 });
  }
  return extra.length ? { ...script, timeline: [...tl, ...extra] } : script;
}

// Background acting: nobody stands like a mannequin. Wherever an actor is only breathing (the default idle), this gives him
// his own idle variations, listening reactions while somebody else talks, and a head turn toward the speaker.
// Commands written in the script always win. Off for a scene with "acting": false, or per person in "cast".
import { evalPose } from './anim.js';

const IDLES = ['idle_neutral_01', 'idle_neutral_02', 'idle_neutral_03', 'idle_neutral_04', 'idle_neutral_05', 'idle_breathe_02', 'idle_breathe_03', 'idle_look_around_01', 'idle_waiting_01'];
const LISTEN = ['gestic_listen_neutral_01', 'gestic_listen_neutral_02', 'gestic_listen_accept_01', 'gestic_listen_relaxed_01', 'gestic_listen_accept_02'];
const BASE = 'idle_breathe_01';
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);

export function addActing(p, cast, duration, lineDur) {
  const actors = cast.filter((c) => c.avatar && c.acting !== false);
  const busyIds = new Set([...(p.ragdolls || []), ...(p.seats || [])].map((e) => e.who));
  const at = (id, t) => evalPose(p, id, 'critter', t);
  const lines = [];
  for (const [id, list] of Object.entries(p.speech || {})) for (const e of list) if (e.text || e.file) lines.push({ who: id, t: e.t, end: e.t + lineDur(e) });
  lines.sort((a, b) => a.t - b.t);
  for (const c of actors) {
    const id = c.id; if (busyIds.has(id)) continue;
    const h = hash(id), own = ((p.clips || {})[id] || []).slice();
    // stretches where he is only breathing
    const free = [];
    let t0 = 0, clip = BASE;
    for (const e of [...own, { t: duration, clip: null }]) { if (clip === BASE && e.t - t0 > 1.6) free.push([t0, e.t]); t0 = e.t; clip = e.clip; }
    const still = (a, b) => { const q = at(id, a); for (let s = a + 0.25; s <= b; s += 0.25) { const r = at(id, s); if (Math.hypot(r.px - q.px, r.pz - q.pz) > 0.1 || Math.abs(r.py - q.py) > 0.1) return false; } return true; };
    const add = [];
    for (const [a, b] of free) {
      let t = a + (a > 0 ? 0.3 : 0), n = h + Math.floor(a);
      while (b - t > 1.6) {
        const line = lines.find((l) => l.who !== id && l.t >= t - 0.2 && l.t < t + 2.5);
        const listening = line && (h + lines.indexOf(line)) % 3 !== 0;           // not everybody reacts to every line
        const start = listening ? Math.max(t, line.t + 0.25 + (h % 5) * 0.12) : t;
        const len = listening ? Math.min(4, Math.max(2, line.end - line.t)) : 3.5 + (n % 5) * 0.8;
        const end = Math.min(b, start + len);
        if (end - start < 1.2) break;
        const pool = listening ? LISTEN : IDLES;
        if (still(start, end)) add.push({ t: +start.toFixed(3), clip: pool[n % pool.length], loop: true, speed: 0.9 + (h % 7) * 0.03, fade: 0.5, off: listening ? 0 : (h % 40) / 10 });
        t = end; n++;
      }
      if (add.length && add[add.length - 1].t >= a && b < duration) add.push({ t: +Math.max(t, add[add.length - 1].t + 0.6).toFixed(3), clip: BASE, loop: true, fade: 0.4 });
    }
    if (add.length) {
      const taken = own.map((e) => e.t);
      const list = own.concat(add.filter((e) => e.t < duration && !taken.some((x) => Math.abs(x - e.t) < 0.05)).filter((e) => !(e.clip === BASE && taken.some((x) => x > e.t - 0.01 && x < e.t + 0.4))));
      (p.clips || (p.clips = {}))[id] = list.sort((x, y) => x.t - y.t);
    }
    // eyes and head follow whoever is talking, unless the script already directs where he looks
    if ((p.looks || []).some((l) => l.who === id && !l.auto)) continue;
    for (const l of lines) {
      if (l.who === id) continue;
      const t = l.t + 0.15 + (h % 4) * 0.1, me = at(id, t), him = at(l.who, t);
      const dx = him.px - me.px, dz = him.pz - me.pz, d = Math.hypot(dx, dz), ry = (me.ry || 0) * Math.PI / 180;
      if (d > 14 || d < 0.2 || (dx * Math.sin(ry) + dz * Math.cos(ry)) / d < 0.1) continue;      // only someone in front: no twisted necks
      (p.looks = p.looks || []).push({ who: id, t, dur: 0.6, target: l.who, w: 0.55, auto: true });
      (p.looks).push({ who: id, t: l.end + 0.4, dur: 0.7, target: null, w: 0.55, auto: true });
    }
  }
  if (p.looks) p.looks.sort((a, b) => a.t - b.t);
}

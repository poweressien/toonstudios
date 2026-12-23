// Named camera shots: {"who":"camera","do":"shot","type":"closeup","target":"ada","t":2,"dur":3}
// Framed from the target's real position and facing, sampled finely and smoothed, so moves stay fluid.
import { setKey, evalPose } from './anim.js';
import { findObject, cameraCut } from './model.js';

// d = distance, h = camera height, look = aim height (fractions of the subject's height), az = degrees from the subject's front
const SHOTS = {
  wide: { d: 5.2, h: 0.95, look: 0.55, az: 30, fov: 40 },
  full: { d: 3.1, h: 0.75, look: 0.52, az: 20, fov: 38 },
  medium: { d: 1.9, h: 0.85, look: 0.72, az: 22, fov: 34 },
  closeup: { d: 1.15, h: 0.92, look: 0.9, az: 14, fov: 24 },
  extreme_closeup: { d: 0.8, h: 0.93, look: 0.92, az: 8, fov: 18 },
  hero: { d: 2.6, h: 0.12, look: 0.68, az: 16, fov: 40 },
  high: { d: 2.8, h: 2.1, look: 0.45, az: 35, fov: 38 },
  side: { d: 3.2, h: 0.7, look: 0.55, az: 90, fov: 36 },
  front: { d: 3, h: 0.72, look: 0.58, az: 0, fov: 36 },
  behind: { d: 2.8, h: 1.15, look: 0.7, az: 180, fov: 40 },
  over_shoulder: { d: 1.45, h: 1.08, look: 0.86, az: 148, fov: 34 },
};
const MOVES = {                                     // u runs 0 -> 1 (eased)
  push_in: (s, u) => { s.d *= 1.25 - 0.4 * u; },
  pull_out: (s, u) => { s.d *= 0.85 + 0.45 * u; },
  orbit: (s, u, o) => { s.az += (u - 0.5) * (o.sweep ?? 60); },
  crane_up: (s, u) => { s.h += -0.35 + 1.1 * u; },
  crane_down: (s, u) => { s.h += 0.75 - 1.1 * u; },
  drift: (s, u) => { s.az += (u - 0.5) * 10; s.d *= 1.04 - 0.08 * u; },
  static: () => {},
};
export const SHOT_NAMES = Object.keys(SHOTS), MOVE_NAMES = Object.keys(MOVES);

export function addShot(p, c, t, warnings) {
  const tg = findObject(p, c.target);
  if (!tg) { warnings.push(`t=${t}: camera shot: unknown target "${c.target}"`); return; }
  const base = SHOTS[c.type || 'medium'];
  if (!base) { warnings.push(`t=${t}: unknown shot "${c.type}" (use: ${SHOT_NAMES.join(', ')})`); return; }
  const move = MOVES[c.move || 'drift'];
  if (!move) { warnings.push(`t=${t}: unknown camera move "${c.move}" (use: ${MOVE_NAMES.join(', ')})`); return; }
  const H = c.height || (tg.avatar ? 3.05 * (tg.scale || 1) : 2.4), dur = c.dur || 3, n = Math.max(2, Math.round(dur * 12));
  const at = (T) => evalPose(p, tg.id, tg.kind, Math.max(0, T));
  const soft = (T) => { let x = 0, y = 0, z = 0; for (let k = -4; k <= 4; k++) { const q = at(T + k * 0.09); x += q.px; y += q.py || 0; z += q.pz; } return [x / 9, y / 9, z / 9]; };
  const q0 = at(t), q1 = at(t + dur * 0.5);
  const heading = ((c.face ?? q1.ry ?? q0.ry) || 0) * Math.PI / 180;       // one heading per shot: the camera never swings because the actor turns
  for (let i = 0; i <= n; i++) {
    const u = i / n, e = u * u * (3 - 2 * u), T = t + dur * u, s = { ...base };
    move(s, e, c);
    if (c.distance) s.d *= c.distance;
    const az = heading + ((c.side === 'left' ? -1 : 1) * s.az) * Math.PI / 180, [x, y, z] = soft(T);
    const close = s.d < 1.3, lx = x + (close ? Math.sin(heading) * 0.15 : 0), lz = z + (close ? Math.cos(heading) * 0.15 : 0);
    const vals = { cx: x + Math.sin(az) * s.d * H, cy: y + s.h * H, cz: z + Math.cos(az) * s.d * H, tx: lx, ty: y + s.look * H, tz: lz, fov: c.fov ?? s.fov };
    if (i === 0) cameraCut(p, T, vals); else for (const k of Object.keys(vals)) setKey(p, 'camera', k, T, vals[k], 'linear');
  }
}

// Performance pass for GLB people: anticipation, follow-through, squash and stretch, read from the keyed movement.
// Deterministic (a pure function of time), so scrubbing and export match. Off: "perform": false on the scene or a cast member.
import { evalPose } from './anim.js';

const clamp = (v, m) => Math.max(-m, Math.min(m, v));
const ease = (x) => x * x * (3 - 2 * x);

export function performance_(at, t) {
  const h = 0.06;
  const p = (u) => at(Math.max(0, u));
  const vy = (u) => (p(u + h).py - p(u - h).py) / (2 * h);
  const speed = (u) => { const a = p(u - h), b = p(u + h); const d = Math.hypot(b.px - a.px, b.pz - a.pz) / (2 * h); return d > 20 ? 0 : d; };   // a teleport is not a move
  const v = vy(t), still = Math.abs(v) < 0.15;
  let sy = 1;
  const coming = vy(t + 0.18), past = vy(t - 0.16);
  if (past < -0.6 && p(t).py - p(t + 0.2).py < 0.03) sy -= Math.min(0.16, -past * 0.045);   // squash on landing
  else if (still && coming > 0.6) sy -= Math.min(0.12, coming * 0.04);                      // crouch before take-off
  else if (!still) sy += Math.min(0.12, Math.abs(v) * 0.025);                               // stretch while airborne
  const s0 = speed(t - 0.2), s1 = speed(t), s2 = speed(t + 0.22);
  let lean = clamp((s1 - s0) * 0.016, 0.07);                                   // lean into speed-ups, back on braking
  if (s1 < 0.2 && s2 > 0.8) lean = -Math.min(0.08, s2 * 0.025);                // anticipation: rock back first
  if (s1 < 0.2 && s0 > 0.8) lean = Math.min(0.08, s0 * 0.025);                 // follow-through: carry past the stop
  return { sy, lean };
}

// Average a few nearby samples so nothing pops on or off between frames.
export function applyPerformance(rig, project, o, pose, time) {
  if (!o.avatar || project.perform === false || o.perform === false || (pose.seated || 0) > 0.01 || time == null) return;
  const cache = new Map();
  const at = (u) => { let q = cache.get(u); if (!q) cache.set(u, (q = { ...evalPose(project, o.id, o.kind, u) })); return q; };
  let sy = 0, lean = 0, sum = 0;
  for (let i = -2; i <= 2; i++) { const w = ease(1 - Math.abs(i) / 3), r = performance_(at, time + i * 0.035); sy += r.sy * w; lean += r.lean * w; sum += w; }
  sy /= sum; lean /= sum;
  const xz = 1 / Math.sqrt(sy);                                                // keep the volume
  rig.root.scale.x *= xz; rig.root.scale.y *= sy; rig.root.scale.z *= xz;
  rig.root.rotateX(lean);
}

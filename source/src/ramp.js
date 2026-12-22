// Smooth pull-away / cruise / stop. total = distance, v = cruise speed.
export function rampProfile(total, v, maxR) {
  const R = Math.min(maxR, total / v), T = total / v + R;
  const part = (x) => v * R * (x * x * x - x * x * x * x / 2);
  const dist = (t) => (t <= 0 ? 0 : t >= T ? total : t < R ? part(t / R) : t > T - R ? total - part((T - t) / R) : v * R / 2 + v * (t - R));
  return { R, T, dist };
}

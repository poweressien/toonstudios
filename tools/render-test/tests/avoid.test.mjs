// Auto-framing against things that move (props, bystanders, the subject) and against walls filling part of the picture.
import { launch, check, summary } from '../lib.mjs';
const t = await launch(); console.log('avoid test');
const T = (fn, ...a) => t.eval(fn, ...a);
const person = (id, at, face = 0) => ({ id, avatar: id === 'b' ? 'female_adult_01' : 'male_adult_04', at, face });
const box = (id, x, z, w, h, d) => ({ id, glb: 'proc-shape', at: [x, z], parts: [{ id: 'p', type: 'box', size: [w / 1.75, h / 1.75, d / 1.75], at: [0, h / 3.5, 0], color: '#a0522d' }] });
const scene = (cast, props, timeline) => ({ fps: 24, width: 640, height: 360, set: 'stage', duration: 8, cast, props, timeline });
const frame = (o = {}) => ({ who: 'camera', t: 0, do: 'frame', target: 'a', shot: 'full', ...o });
const camState = () => T(() => window.__toon.S.test.camState());
const head = (id) => T((id) => window.__toon.S.test.bone(id, 'Head$'), id);
const root = (id) => T((id) => window.__toon.S.test.rootPos(id), id);
const segBox = (from, to, c, half) => { let lo = 0, hi = 1; for (let k = 0; k < 3; k++) { const d = to[k] - from[k]; if (Math.abs(d) < 1e-9) { if (Math.abs(from[k] - c[k]) > half[k]) return false; continue; }
  let a = (c[k] - half[k] - from[k]) / d, b = (c[k] + half[k] - from[k]) / d; if (a > b) [a, b] = [b, a]; lo = Math.max(lo, a); hi = Math.min(hi, b); } return lo <= hi; };
// distance on the floor between a person's axis and the sight line
const floorDist = (from, to, p) => { const dx = to[0] - from[0], dz = to[2] - from[2], u = Math.max(0, Math.min(1, ((p[0] - from[0]) * dx + (p[2] - from[2]) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] - from[0] - u * dx, p[2] - from[2] - u * dz); };
// share of the picture covered by a box that is nearer than the subject (sampled on a grid)
const fill = async (b) => T((b) => { const S = window.__toon.S, c = S.test.camState(); let n = 0, hit = 0;
  for (let i = 0; i < 40; i++) for (let j = 0; j < 24; j++) { const p = S.test.rayThrough((i + 0.5) / 20 - 1, (j + 0.5) / 12 - 1); n++;
    let lo = 0, hi = Math.hypot(c.look[0] - c.pos[0], c.look[2] - c.pos[2]) * 0.85; for (let k = 0; k < 3; k++) { const d = p[k]; const a0 = (b.c[k] - b.h[k] - c.pos[k]) / d, a1 = (b.c[k] + b.h[k] - c.pos[k]) / d; lo = Math.max(lo, Math.min(a0, a1)); hi = Math.min(hi, Math.max(a0, a1)); }
    if (lo <= hi) hit++; }
  return hit / n; }, b);
const times = Array.from({ length: 33 }, (_, i) => i * 0.25);
const sweep = async (fn) => { const out = []; for (const s of times) { await T((s) => { window.__toon.S.test.seek(s); window.__toon.S.test.frame(); }, s); out.push(await fn(s, await camState())); } return out; };
const smooth = (cams) => Math.max(...cams.slice(1).map((c, i) => Math.hypot(...c.map((v, k) => v - cams[i][k]))));

// 1. a prop that drives across the view during the shot
await t.load(scene([person('a', [0, 0])], [box('cart', -8, 2.5, 2, 4, 0.6)], [frame(), { who: 'cart', do: 'set', t: 1, dur: 5, ease: 'linear', ch: { px: 8 } }]), 4000);
let cams = [];
let r = await sweep(async (s, c) => { cams.push(c.pos); const p = await root('cart'); return segBox(await head('a'), c.pos, [p[0], 2, p[2]], [1, 2, 0.3]); });
check('moving prop: never blocks the face', r.every((x) => !x), `blocked at ${times.filter((_, i) => r[i])}`);
check('moving prop: camera glides, no jumps', smooth(cams) < 2.5, String(smooth(cams)));
await t.seek(5); const c5 = (await camState()).pos; await t.seek(1); await t.seek(5); const c5b = (await camState()).pos;
check('same frame gives the same camera after scrubbing', Math.hypot(...c5.map((v, i) => v - c5b[i])) < 0.01);

// 2. a bystander standing in the way, and one walking across
await t.load(scene([person('a', [0, 0]), person('x', [0, 2.5])], [], [frame()]), 4000); await t.seek(0.5);
let c = await camState();
check('standing bystander does not block the face', floorDist(await head('a'), c.pos, await root('x')) > 0.45, String(floorDist(await head('a'), c.pos, await root('x'))));
await t.load(scene([person('a', [0, 0]), person('x', [-6, 2.5], 90)], [], [frame(), { who: 'x', do: 'walk', t: 0.5, to: [6, 2.5] }]), 4000);
cams = [];
r = await sweep(async (s, c) => { cams.push(c.pos); return floorDist(await head('a'), c.pos, await root('x')); });
check('walking bystander: never crosses the face', Math.min(...r) > 0.4, String(Math.min(...r)));
check('walking bystander: camera glides', smooth(cams) < 2.5, String(smooth(cams)));

// 3. the subject walks behind a wall after the shot has started
const wall = box('wall', 7, 1.6, 3, 5, 0.3);
await t.load(scene([person('a', [0, 0], 90)], [wall], [frame({ angle: -90 }), { who: 'a', do: 'walk', t: 1, to: [7, 0] }]), 4000);
r = await sweep(async (s, c) => segBox(await head('a'), c.pos, [7, 2.5, 1.6], [1.5, 2.5, 0.15]));
check('walking subject stays visible past a wall', r.every((x) => !x), `blocked at ${times.filter((_, i) => r[i])}`);

// 4. a wall may not fill part of the picture
for (const [name, b] of [['centre wall', { x: 0, z: 1.2, w: 2.5 }], ['wall to one side', { x: 2.2, z: 4, w: 2 }]]) {
  await t.load(scene([person('a', [0, 0])], [box('w', b.x, b.z, b.w, 5, 0.3)], [frame()]), 4000); await t.seek(0.5);
  const f = await fill({ c: [b.x, 2.5, b.z], h: [b.w / 2, 2.5, 0.15] }), cs = await camState();
  check(`${name}: covers under 10% of the picture`, f < 0.1, `${(f * 100).toFixed(0)}% cam ${cs.pos.map((v) => v.toFixed(1))}`);
  check(`${name}: face still clear`, !segBox(await head('a'), cs.pos, [b.x, 2.5, b.z], [b.w / 2, 2.5, 0.15]));
}
check('no page errors', t.errors.length === 0, t.errors.join('|'));
await t.close(); summary('avoid');

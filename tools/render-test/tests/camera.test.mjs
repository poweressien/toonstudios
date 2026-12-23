// Cameras: slow motion / speed ramps, over-the-shoulder, dolly zoom, framing helper, depth of field.
import { launch, check, summary } from '../lib.mjs';

const scene = (timeline, extra = {}) => ({ fps: 24, width: 640, height: 360, set: 'stage', ...extra,
  cast: [{ id: 'a', avatar: 'male_adult_04', at: [0, 0], face: 0 }, { id: 'b', avatar: 'female_adult_01', at: [0, 6], face: 180 }],
  timeline });
const cam = (o) => ({ who: 'camera', t: 0, ...o });

const t = await launch(); console.log('camera test');
const S = () => window.__toon.S || window.__toon;
const root = (id) => t.eval((id) => (window.__toon.S || window.__toon).test.rootPos(id), id);
const head = (id) => t.eval((id) => (window.__toon.S || window.__toon).test.bone(id, 'Head$'), id);
const camState = () => t.eval(() => (window.__toon.S || window.__toon).test.camState());
const ndc = (p) => t.eval((p) => (window.__toon.S || window.__toon).test.ndc(p), p);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const duration = () => t.eval(() => (window.__toon.S || window.__toon).project.duration);

// ---- slow motion
const walk = [{ who: 'a', do: 'walk', t: 0, to: [12, 0] }];
await t.load(scene(walk, { duration: 8 }), 5000);
await t.seek(2.25); const p225 = await root('a'); await t.seek(3); const p3 = await root('a');
await t.load(scene([...walk, cam({ do: 'slowmo', t: 2, dur: 1, rate: 0.25, ramp: 0 }), cam({ do: 'follow', target: 'a', dur: 7, off: [0, 3, -10], lookoff: [0, 1, 0], rel: false })], { duration: 8 }), 4000);
await t.seek(3); const s3 = await root('a');
check('slowmo: 1 screen second at 0.25x advances action 0.25 s', dist(s3, p225) < 0.1, `${s3} vs ${p225}`);
await t.seek(6); const s6 = await root('a'); const cs = await camState();
check('slowmo: the slowed second lasts 4 screen seconds', dist(s6, p3) < 0.1, `${s6} vs ${p3}`);
check('slowmo: follow camera stays on the slowed subject', Math.abs(cs.look[0] - s6[0]) < 0.3, `look ${cs.look[0]} actor ${s6[0]}`);

await t.load(scene([{ who: 'a', do: 'walk', t: 0, to: [6, 0] }]), 3000); const plain = await duration();
await t.load(scene([{ who: 'a', do: 'walk', t: 0, to: [6, 0] }, cam({ do: 'slowmo', t: 0.5, dur: 1, rate: 0.2, ramp: 0 })]), 3000);
check('slowmo: an automatic duration grows by the added screen time', (await duration()) >= plain + 3.4, `${plain} -> ${await duration()}`);

await t.load(scene([{ who: 'a', do: 'sound', t: 4, id: 'thud' }, cam({ do: 'slowmo', t: 1, dur: 1, rate: 0.25, ramp: 0 })], { duration: 9 }), 3000);
const rms = await t.eval(() => (window.__toon.S || window.__toon).test.mixRms(0.5));
const first = rms.findIndex((v) => v > 0.001) * 0.5;
check('slowmo: sounds follow the action (action 4 s plays at screen 7 s)', Math.abs(first - 7) <= 0.5, `first sound at ${first}`);

await t.load(scene([cam({ do: 'slowmo', t: 1, dur: 2, rate: 0.3, ramp: 0.5 })], { duration: 10 }), 3000);
const w = await t.eval(() => Array.from({ length: 101 }, (_, i) => (window.__toon.S || window.__toon).test.actionTime(i / 10)));
check('speed ramp: action time never goes backwards', w.every((v, i) => !i || v >= w[i - 1]));
const slope = (s) => (w[Math.round(s * 10) + 1] - w[Math.round(s * 10)]) * 10;
check('speed ramp: eases from 1x down to the slow rate', Math.abs(slope(0.5) - 1) < 0.02 && Math.abs(slope(3) - 0.3) < 0.02 && slope(1.3) < 0.95 && slope(1.3) > 0.35, `${slope(0.5)} ${slope(1.3)} ${slope(3)}`);

// ---- over the shoulder
for (const side of ['right', 'left']) {
  await t.load(scene([cam({ do: 'ots', from: 'a', to: 'b', side })]), 4000); await t.seek(0.5);
  const c = await camState(), ha = await head('a'), hb = await head('b');
  const behind = (c.pos[0] - ha[0]) * (hb[0] - ha[0]) + (c.pos[2] - ha[2]) * (hb[2] - ha[2]) < 0;
  const nb = await ndc(hb), na = await ndc(ha);
  check(`ots ${side}: camera is behind the near person`, behind, `${c.pos}`);
  check(`ots ${side}: the far face is well framed`, Math.abs(nb[0]) < 0.6 && Math.abs(nb[1]) < 0.8 && nb[2] < 1, `${nb}`);
  check(`ots ${side}: the near head sits to the ${side === 'right' ? 'left' : 'right'} of frame`, side === 'right' ? na[0] < nb[0] - 0.2 : na[0] > nb[0] + 0.2, `${na} ${nb}`);
}

// ---- dolly zoom
await t.load(scene([cam({ do: 'dollyzoom', t: 0, dur: 3, target: 'a', from: 50, fov: 18, angle: 90 })], { duration: 4 }), 4000);
const measure = async (s) => { await t.seek(s); const h = await head('a'), f = await root('a'), c = await camState(); return { size: (await ndc(h))[1] - (await ndc(f))[1], fov: c.fov, d: dist(c.pos, h) }; };
const d0 = await measure(0.02), d1 = await measure(3);
check('dolly zoom: lens goes from 50 to 18', Math.abs(d0.fov - 50) < 1 && Math.abs(d1.fov - 18) < 1, `${d0.fov} ${d1.fov}`);
check('dolly zoom: camera pulls back', d1.d > d0.d * 2, `${d0.d} ${d1.d}`);
check('dolly zoom: subject keeps the same size', Math.abs(d1.size / d0.size - 1) < 0.08, `${d0.size} ${d1.size}`);

// ---- framing helper
for (const [shot, ok] of [['close', (h, f) => Math.abs(h[1]) < 0.7 && f[1] < -1], ['full', (h, f) => h[1] < 0.95 && f[1] > -0.95 && h[1] - f[1] > 1]]) {
  await t.load(scene([cam({ do: 'frame', target: 'a', shot })]), 3500); await t.seek(0.3);
  const h = await ndc(await head('a')), f = await ndc(await root('a'));
  check(`frame ${shot}: subject composed as a ${shot} shot`, ok(h, f), `head ${h[1].toFixed(2)} feet ${f[1].toFixed(2)}`);
}
for (const [W, H] of [[640, 360], [360, 640]]) {
  await t.load(scene([cam({ do: 'frame', target: ['a', 'b'], shot: 'medium', angle: 90 })], { width: W, height: H }), 3500); await t.seek(0.3);
  const a = await ndc(await head('a')), b = await ndc(await head('b'));
  check(`frame two-shot ${W}x${H}: both faces in frame`, [a, b].every((p) => Math.abs(p[0]) < 0.92 && Math.abs(p[1]) < 0.92), `${a} ${b}`);
}
const bad = await t.load(scene([cam({ do: 'frame', target: 'nobody' }), cam({ do: 'ots', from: 'a', to: 'ghost' })]), 2000);
check('unknown camera targets are warned about', bad.warnings.filter((x) => /nobody|ghost/.test(x)).length === 2, JSON.stringify(bad.warnings));

// ---- depth of field
const sharp = (id) => t.eval(async (ids) => {
  const T = window.__toon.S || window.__toon, b64 = await T.test.shot(0.5, 640), img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  return ids.map((id) => { const p = T.test.ndc(T.test.bone(id, 'Head$')), px = Math.round((p[0] + 1) / 2 * c.width), py = Math.round((1 - p[1]) / 2 * c.height);
    const d = x.getImageData(px - 14, py - 14, 28, 28).data; let e = 0; for (let y = 0; y < 27; y++) for (let k = 0; k < 27; k++) { const i = (y * 28 + k) * 4; e += Math.abs(d[i] - d[i + 4]) + Math.abs(d[i] - d[i + 112]); } return e; });
}, id);
for (const style of [undefined, 'badguys']) {
  const two = (blur) => scene([cam({ do: 'cut', pos: [3, 3, -6], look: [0, 2.4, 6], fov: 40 }), cam({ do: 'focus', target: 'a', blur })], { style });
  await t.load(two(0), 4000); const [n0, f0] = await sharp(['a', 'b']);
  await t.load(two(1), 4000); const [n1, f1] = await sharp(['a', 'b']);
  check(`dof ${style || 'plain'}: far person goes soft`, f1 < f0 * 0.75, `${f0} -> ${f1}`);
  check(`dof ${style || 'plain'}: focused person stays sharp`, n1 > n0 * 0.85, `${n0} -> ${n1}`);
}
await t.load(scene([cam({ do: 'cut', pos: [3, 3, -6], look: [0, 2.4, 6] }), cam({ do: 'focus', target: 'a', blur: 0.6 }), cam({ do: 'focus', target: 'b', t: 2, dur: 1 })], { duration: 4 }), 4000);
const fd = async (s) => { await t.seek(s); return (await camState()).focus.dist; };
const fa = await fd(1), fm = await fd(2.5), fb = await fd(3.5);
check('rack focus: distance glides from one person to the other', fm > fa + 0.5 && fb > fm + 0.5, `${fa} ${fm} ${fb}`);

await t.load(scene([cam({ do: 'frame', target: 'a', shot: 'medium', fov: 34 }), cam({ do: 'crashzoom', t: 1, fov: 14, dur: 0.25 })], { duration: 3 }), 3500);
await t.seek(0.5); const z0 = (await camState()).fov; await t.seek(2); const z1 = (await camState()).fov;
check('crash zoom works on top of a live shot', Math.abs(z0 - 34) < 0.5 && Math.abs(z1 - 14) < 0.5, `${z0} ${z1}`);

check('no page errors', t.errors.length === 0, t.errors.join('|'));
await t.close(); summary('camera');

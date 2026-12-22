// Environment kits: proc-tunnel, proc-bridge, proc-water build, have the requested dimensions, animate (water) and pass QC.
import { launch, check, summary } from '../lib.mjs';
const U = 1.75;
const film = { fps: 24, width: 640, height: 360, scenes: [{ name: 'env', duration: 4, set: 'stage', look: { sky: 'golden' }, cast: [{ id: 'dm', avatar: 'male_adult_04', at: [-3, -40], face: 180 }],
  props: [{ id: 'tun', glb: 'proc-tunnel', at: [0, -60], length: 80, width: 16, height: 7 }, { id: 'brg', glb: 'proc-bridge', at: [0, -180], length: 160, width: 16, towerHeight: 34 }, { id: 'sea', glb: 'proc-water', at: [0, -180], size: 600, wave: 0.5 }, { id: 'car', glb: 'ferrari-458', at: [-3, -40], face: 180 }],
  timeline: [{ do: 'seat', who: 'dm', car: 'car', seat: 'driver', door: false, t: 0 }, { do: 'cut', pos: [0, 6, -20], look: [0, 4, -90], t: 0, who: 'camera' }] }] };
const t = await launch(); console.log('environment kits test');
const r = await t.load(film, 6000);
check('builds without warnings', r.warnings.length === 0, JSON.stringify(r.warnings));
const tun = await t.eval(() => (window.__toon.S || window.__toon).test.bounds('tun'));
const brg = await t.eval(() => (window.__toon.S || window.__toon).test.bounds('brg'));
console.log('  tunnel size', tun.size.map((v) => v.toFixed(1)).join(' x '), '| bridge size', brg.size.map((v) => v.toFixed(1)).join(' x '));
check('tunnel is 80 m long', Math.abs(tun.size[2] / U - 80 - 2.6) < 3, `got ${(tun.size[2] / U).toFixed(1)} m`);          // + portal frames
check('tunnel interior is ~16 m wide', tun.size[0] / U > 17 && tun.size[0] / U < 23);
check('tunnel is taller than the road is wide/2', tun.size[1] / U > 7);
check('bridge is 160 m long', Math.abs(brg.size[2] / U - 160) < 4, `got ${(brg.size[2] / U).toFixed(1)} m`);
check('bridge towers reach ~34 m', brg.size[1] / U > 33 && brg.size[1] / U < 40, `got ${(brg.size[1] / U).toFixed(1)} m`);
await t.eval(() => (window.__toon.S || window.__toon).test.seek(0)); const w0 = await t.eval(() => (window.__toon.S || window.__toon).test.waterSample('sea'));
await t.eval(() => (window.__toon.S || window.__toon).test.seek(2)); const w2 = await t.eval(() => (window.__toon.S || window.__toon).test.waterSample('sea'));
check('water mesh exists', Array.isArray(w0) && w0.length === 40);
check('water surface actually moves over time', w0.some((v, i) => Math.abs(v - w2[i]) > 0.01));
const q = await t.eval(() => (window.__toon.S || window.__toon).test.validate({ step: 1 }));
check('QC: no errors', q.errors === 0, JSON.stringify(q.issues.filter((i) => i.severity === 'error')));
const bad = await t.load({ ...film, scenes: [{ ...film.scenes[0], props: [{ id: 'x', glb: 'proc-nonexistent', at: [0, 0] }] }] }, 3000);
check('unknown proc prop id is reported as a warning', bad.warnings.some((w) => /unknown procedural prop/.test(w)), JSON.stringify(bad.warnings));
check('no page errors', t.errors.length === 0, t.errors.join('|'));
await t.close(); summary('env');

// Regression: two instances of the same car model must keep independent paint.
import { launch, check, summary } from '../lib.mjs';
const script = { fps: 24, width: 640, height: 360, scenes: [{ name: 'paint', duration: 2, set: 'stage', look: { sky: 'day' }, cast: [], props: [
  { id: 'carA', glb: 'ferrari-458', at: [-3, 0], face: 180, color: '#050506' },
  { id: 'carB', glb: 'ferrari-458', at: [3, 0], face: 180, color: '#8a9099' }], timeline: [{ do: 'cut', pos: [0, 5, 14], look: [0, 0.8, 0], t: 0, who: 'camera' }] }] };
const t = await launch();
console.log('paint test');
const res = await t.load(script, 5000);
check('scene loads without warnings', res.warnings.length === 0, JSON.stringify(res.warnings));
const colors = await t.eval(() => { const T = window.__toon.S || window.__toon; const out = {};
  for (const id of ['carA', 'carB']) { const rig = T.stage.rigs.get(id); const cs = new Set(); rig.root.traverse((n) => { if (n.isMesh) for (const m of [].concat(n.material)) if (m && m.name === 'Body_Color') cs.add(m.color.getHexString()); }); out[id] = [...cs]; }
  return out; });
console.log('  body colours', JSON.stringify(colors));
check('carA is near-black', colors.carA.length && parseInt(colors.carA[0], 16) < 0x202020);
check('carB is silver', colors.carB.length && parseInt(colors.carB[0].slice(0, 2), 16) > 0x60);
check('cars have different paint', colors.carA[0] !== colors.carB[0]);
await t.seek(0.2); await t.shot('/tmp/out/paint.png');
check('no page errors', t.errors.length === 0, t.errors.join('|'));
await t.close(); summary('paint');

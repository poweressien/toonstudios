// Ragdolls collide with props: a thrown actor stops at a wall; a moving car carries a fallen actor; a control actor out of the way is untouched.
import { launch, check, summary } from '../lib.mjs';
const mk = (props, cast, timeline) => ({ fps: 24, width: 640, height: 360, scenes: [{ name: 's', duration: 6, set: 'stage', look: { sky: 'day' }, cast, props, timeline: [...timeline, { do: 'cut', pos: [12, 5, 14], look: [0, 1, -2], t: 0, who: 'camera' }] }] });
const t = await launch(); console.log('ragdoll collision test');
const ev = (fn, ...a) => t.eval(fn, ...a);
const at = async (s, id, re = 'pelvis$') => { await ev((s) => (window.__toon.S || window.__toon).test.seek(s), s); await new Promise((r) => setTimeout(r, 350)); return ev((id, re) => (window.__toon.S || window.__toon).test.bone(id, re), id, re); };

// A: wall
let r = await t.load(mk([{ id: 'wall', glb: 'wall-plain-4m', at: [0, -4] }], [{ id: 'v', avatar: 'male_adult_04', at: [0, 0], face: 180 }], [{ do: 'hit', who: 'v', t: 1, push: [0, -1], force: 8 }]), 6000);
check('wall scene builds without warnings', r.warnings.length === 0, JSON.stringify(r.warnings));
const wb = await ev(() => (window.__toon.S || window.__toon).test.bounds('wall')); console.log('  wall bounds x', wb.min[0].toFixed(1), '..', wb.max[0].toFixed(1), ' z', wb.min[2].toFixed(1), '..', wb.max[2].toFixed(1), ' h', wb.size[1].toFixed(1));
check('the wall is registered as an obstacle for the ragdoll', (await ev(() => (window.__toon.S || window.__toon).test.ragObstacles('v'))).includes('wall'));
const pw = await at(4, 'v');
console.log('  pelvis z at 4 s with the wall:', pw[2].toFixed(2), '(without a wall he reached about -7.8)');
const wallFront = wb.max[2];
check('he did not pass through the wall', pw[2] > wb.min[2] - 0.05 && pw[2] > -4.3 || pw[2] > wallFront - 0.05, `pelvis z=${pw[2].toFixed(2)}, wall z ${wb.min[2].toFixed(2)}..${wb.max[2].toFixed(2)}`);
check('he was stopped short of where he would have flown', pw[2] > -6.0, 'z=' + pw[2].toFixed(2));
await at(2.2, 'v'); await t.shot('/tmp/out/rc_wall.png');

// B: car
r = await t.load(mk([{ id: 'car', glb: 'ferrari-458', at: [0, 26], face: 180 }], [{ id: 'victim', avatar: 'male_adult_04', at: [0, 0], face: 180 }, { id: 'control', avatar: 'female_adult_12', at: [9, 0], face: 180 }],
  [{ do: 'travel', who: 'car', to: [0, -30], speed: 14, t: 0 }, { do: 'ragdoll', who: 'victim', t: 1, force: 0, dur: 5 }, { do: 'ragdoll', who: 'control', t: 1, force: 0, dur: 5 }]), 6000);
check('car scene builds without warnings', r.warnings.length === 0, JSON.stringify(r.warnings));
check('the moving car is an obstacle for the victim', (await ev(() => (window.__toon.S || window.__toon).test.ragObstacles('victim'))).includes('car'));
const v0 = await at(1.0, 'victim'), c0 = await at(1.0, 'control');
const v5 = await at(5, 'victim'), c5 = await at(5, 'control');
const dv = Math.hypot(v5[0] - v0[0], v5[2] - v0[2]), dc = Math.hypot(c5[0] - c0[0], c5[2] - c0[2]);
console.log('  displacement: victim', dv.toFixed(2), 'control', dc.toFixed(2), '| victim z', v0[2].toFixed(2), '->', v5[2].toFixed(2));
check('the car carried the fallen victim along (moved > 4 units)', dv > 4, 'moved ' + dv.toFixed(2));
check('the victim was pushed in the car direction (-z)', v5[2] < v0[2] - 3);
check('the control actor out of the car path barely moved (< 1.5)', dc < 1.5, 'moved ' + dc.toFixed(2));
check('all poses finite', [...v5, ...c5].every(Number.isFinite));
await at(2.4, 'victim'); await t.shot('/tmp/out/rc_car.png');
check('no page errors', t.errors.length === 0, t.errors.join('|'));
await t.close(); summary('ragdoll_collide');

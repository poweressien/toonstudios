// Destruction: props break into real fragments that fly away from the blow, fall, settle and make the right sounds. Deterministic.
import { launch, check, summary } from '../lib.mjs';
const film = { fps: 24, width: 640, height: 360, scenes: [{ name: 'smash', duration: 8, set: 'stage', look: { sky: 'day' }, cast: [],
  props: [{ id: 'table', glb: 'dining-table', at: [0, 0] }, { id: 'mirror', glb: 'wall-mirror', at: [-8, 0], y: 1 }, { id: 'fence', glb: 'fence-wooden-4m', at: [12, 0], breakable: 'wood' }, { id: 'keep', glb: 'coffee-table', at: [0, 8] }],
  timeline: [{ do: 'break', who: 'table', t: 2, type: 'wood', from: [-3, 0], force: 6 }, { do: 'shatter', who: 'mirror', t: 2.5, from: [-8, 1, 4], force: 4 },
    { do: 'fx', type: 'explosion', at: [10, 0], t: 3, radius: 8, strength: 10 }, { do: 'cut', pos: [2, 6, 22], look: [2, 0.8, 0], t: 0, who: 'camera' }] }] };
const t = await launch(); console.log('destruction test');
const r = await t.load(film, 7000);
check('builds without warnings', r.warnings.length === 0, JSON.stringify(r.warnings));
const ev = (fn, ...a) => t.eval(fn, ...a);
const at = async (s) => { await ev((s) => (window.__toon.S || window.__toon).test.seek(s), s); await new Promise((r) => setTimeout(r, 350)); };
await at(1.5);
let f = await ev(() => (window.__toon.S || window.__toon).test.frags());
console.log('  fragments planned:', JSON.stringify(f.byProp), 'types', f.types.join(','));
check('before the break the table is intact and no fragments show', (await ev(() => (window.__toon.S || window.__toon).test.propVisible('table'))) === true && f.visible === 0);
check('fragments exist for the table, the mirror and the explosion-hit fence', f.byProp.table >= 10 && f.byProp.mirror >= 20 && f.byProp.fence >= 6, JSON.stringify(f.byProp));
check('a prop that is not broken has no fragments', !f.byProp.keep);
check('glass fragments are transparent', f.glassTransparent === true);
await at(2.4);
f = await ev(() => (window.__toon.S || window.__toon).test.frags());
check('after the break the intact table is gone', (await ev(() => (window.__toon.S || window.__toon).test.propVisible('table'))) === false);
check('table fragments are showing', (await ev(() => (window.__toon.S || window.__toon).test.fragsOf('table'))).length >= 10);
check('the mirror is still intact before its time (2.5)', (await ev(() => (window.__toon.S || window.__toon).test.propVisible('mirror'))) === true);
await at(2.9); check('the fence is intact before the explosion (3.0)', (await ev(() => (window.__toon.S || window.__toon).test.propVisible('fence'))) === true);
await at(4.5);
check('the explosion broke the fence by itself', (await ev(() => (window.__toon.S || window.__toon).test.propVisible('fence'))) === false && (await ev(() => (window.__toon.S || window.__toon).test.fragsOf('fence'))).length >= 6);
const tb = await ev(() => (window.__toon.S || window.__toon).test.fragsOf('table'));
const mean = (a, i) => a.reduce((s, p) => s + p[i], 0) / a.length;
console.log('  table fragments mean x at 4.5 s:', mean(tb, 0).toFixed(2), ' max height', Math.max(...tb.map((p) => p[1])).toFixed(2));
check('fragments flew away from the blow (blow came from -x, so mean x > 1.0)', mean(tb, 0) > 1.0, 'mean x=' + mean(tb, 0).toFixed(2));
await at(6.8); const a1 = await ev(() => (window.__toon.S || window.__toon).test.fragsOf('table')); await at(7.6); const a2 = await ev(() => (window.__toon.S || window.__toon).test.fragsOf('table'));
const drift = Math.max(...a1.map((p, i) => Math.hypot(p[0] - a2[i][0], p[1] - a2[i][1], p[2] - a2[i][2])));
check('fragments come to rest (move < 0.08 between 6.8 s and 7.6 s)', drift < 0.08, 'drift=' + drift.toFixed(3));
check('fragments lie on the floor, not through it or floating', a2.every((p) => p[1] > -0.05 && p[1] < 1.2), 'y range ' + Math.min(...a2.map((p) => p[1])).toFixed(2) + '..' + Math.max(...a2.map((p) => p[1])).toFixed(2));
check('all fragment positions are finite', a2.flat().every(Number.isFinite));
await at(2.6); const d1 = await ev(() => (window.__toon.S || window.__toon).test.fragsOf('table')); await at(7); await at(2.6); const d2 = await ev(() => (window.__toon.S || window.__toon).test.fragsOf('table'));
check('deterministic: same time gives identical fragments', d1.length === d2.length && d1.every((p, i) => Math.hypot(p[0] - d2[i][0], p[1] - d2[i][1], p[2] - d2[i][2]) < 1e-4));
const au = await ev(() => (window.__toon.S || window.__toon).test.autoAudio()); const ids = new Set(au.map((a) => a.id));
console.log('  break sounds queued:', [...ids].join(','));
check('wood break sound is queued', ids.has('kn-impactplank-medium'));
check('glass break sound is queued', ids.has('kn-impactglass-medium'));
check('a table break sound starts at the break time', au.some((a) => a.id === 'kn-impactplank-medium' && Math.abs(a.t - 2) < 0.05));
await at(2.45); await t.shot('/tmp/out/destroy_2_45.png'); await at(3.2); await t.shot('/tmp/out/destroy_3_2.png'); await at(7.5); await t.shot('/tmp/out/destroy_7_5.png');
const q = await t.eval(() => (window.__toon.S || window.__toon).test.validate({ step: 1 }));
check('QC: no errors', q.errors === 0, JSON.stringify(q.issues.filter((i) => i.severity === 'error')));

// QC knows about break/ragdoll commands
await t.load({ ...film, scenes: [{ ...film.scenes[0], props: [...film.scenes[0].props, { id: 'late', glb: 'coffee-table', at: [4, 8] }, { id: 'hold', glb: 'dining-table', at: [-4, 8], breakable: 'wood' }], timeline: [...film.scenes[0].timeline, { do: 'break', who: 'late', t: 99, type: 'wood' }] }] }, 5000);
const q2 = await ev(() => (window.__toon.S || window.__toon).test.validate({ step: 2 })); const c2 = new Set(q2.issues.map((i) => i.code)); console.log('  QC codes:', [...c2].join(','));
check('QC reports a break scheduled after the scene ends', c2.has('BREAK_AFTER_END'));
check('QC notes a breakable prop that no explosion reaches', c2.has('BREAKABLE_UNTOUCHED'));
check('no page errors', t.errors.length === 0, t.errors.join('|'));
await t.close(); summary('destroy');

// Ragdoll + hit reaction: the actor falls, is thrown, keeps limb lengths, is deterministic, and gets back up where he fell.
import { launch, check, summary } from '../lib.mjs';
const film = { fps: 24, width: 640, height: 360, scenes: [{ name: 'hit', duration: 8, set: 'stage', look: { sky: 'day' },
  cast: [{ id: 'victim', avatar: 'male_adult_04', at: [0, 0], face: 180 }, { id: 'floor', avatar: 'female_adult_12', at: [6, 0], face: 180 }],
  timeline: [{ do: 'hit', who: 'victim', t: 1, push: [0, -1], force: 8 }, { do: 'ragdoll', who: 'floor', t: 1, push: [1, 0], force: 7, dur: 6, recover: false },
    { do: 'cut', pos: [3, 3, 14], look: [3, 1.2, 0], t: 0, who: 'camera' }] }] };
const t = await launch(); console.log('ragdoll test');
const r = await t.load(film, 7000);
check('builds without warnings', r.warnings.length === 0, JSON.stringify(r.warnings));
const at = async (s, id, re) => { await t.eval((s) => (window.__toon.S || window.__toon).test.seek(s), s); await new Promise((r) => setTimeout(r, 400)); return t.eval((id, re) => (window.__toon.S || window.__toon).test.bone(id, re), id, re); };
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const pel0 = await at(0.5, 'victim', 'pelvis$'); const th0 = await at(0.5, 'victim', 'l_thigh$'), ca0 = await at(0.5, 'victim', 'l_calf$'), ua0 = await at(0.5, 'victim', 'l_upperarm$'), fa0 = await at(0.5, 'victim', 'l_forearm$');
const pel3 = await at(3, 'victim', 'pelvis$'), th3 = await at(3, 'victim', 'l_thigh$'), ca3 = await at(3, 'victim', 'l_calf$'), ua3 = await at(3, 'victim', 'l_upperarm$'), fa3 = await at(3, 'victim', 'l_forearm$');
console.log('  pelvis standing', pel0.map((v) => v.toFixed(2)).join(','), '| at 3 s', pel3.map((v) => v.toFixed(2)).join(','));
check('standing before the hit (pelvis high)', pel0[1] > 1.2, 'y=' + pel0[1]);
check('on the ground after the fall (pelvis low)', pel3[1] < 0.9, 'y=' + pel3[1]);
check('thrown away from the push (z decreased by > 1.5 units)', pel3[2] < pel0[2] - 1.5, `dz=${(pel3[2] - pel0[2]).toFixed(2)}`);
const ratio = (a, b, c, d) => d3(c, d) / d3(a, b);
check('thigh length preserved (no stretching)', Math.abs(ratio(th0, ca0, th3, ca3) - 1) < 0.03, ratio(th0, ca0, th3, ca3).toFixed(3));
check('upper-arm length preserved', Math.abs(ratio(ua0, fa0, ua3, fa3) - 1) < 0.03, ratio(ua0, fa0, ua3, fa3).toFixed(3));
check('all positions are finite', [...pel3, ...th3, ...ua3].every(Number.isFinite));
await at(0.5, 'victim', 'pelvis$'); const again = await at(3, 'victim', 'pelvis$');
check('deterministic: same time gives the identical pose', d3(pel3, again) < 1e-4, 'diff=' + d3(pel3, again));
const down3 = await at(3, 'floor', 'pelvis$'), down7 = await at(7.5, 'floor', 'pelvis$');
check('ragdoll without recover stays on the ground to the end', down7[1] < 0.9 && down3[1] < 0.9, `y3=${down3[1].toFixed(2)} y7=${down7[1].toFixed(2)}`);
check('second actor thrown sideways (x increased)', down3[0] > 6 + 1.5, 'x=' + down3[0].toFixed(2));
const pelUp = await at(7.5, 'victim', 'pelvis$'), rootUp = await t.eval(() => (window.__toon.S || window.__toon).test.rootPos('victim'));
console.log('  recovered pelvis', pelUp.map((v) => v.toFixed(2)).join(','), 'root', rootUp.map((v) => v.toFixed(2)).join(','));
check('hit with recover: stands up again (pelvis high)', pelUp[1] > 1.2, 'y=' + pelUp[1]);
check('stands up where he fell, not where he started', Math.abs(pelUp[2] - pel3[2]) < 1.2 && Math.abs(pelUp[2] - pel0[2]) > 1.0, `fell z=${pel3[2].toFixed(2)} up z=${pelUp[2].toFixed(2)} start z=${pel0[2].toFixed(2)}`);
await at(3, 'victim', 'pelvis$'); await t.shot('/tmp/out/ragdoll_3s.png');
await at(1.3, 'victim', 'pelvis$'); await t.shot('/tmp/out/ragdoll_1_3s.png');
const q = await t.eval(() => (window.__toon.S || window.__toon).test.validate({ step: 1 }));
check('QC: no errors', q.errors === 0, JSON.stringify(q.issues.filter((i) => i.severity === 'error')));
check('no page errors', t.errors.length === 0, t.errors.join('|'));
await t.close(); summary('ragdoll');

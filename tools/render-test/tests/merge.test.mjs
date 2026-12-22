// Integration of the two code lines: v7.x editable-shape commands (destroy/shatter/fall) and stage 1-5 physics commands (break/hit/ragdoll) in ONE scene.
import { launch, check, summary } from '../lib.mjs';
const film = { fps: 24, width: 640, height: 360, scenes: [{ name: 'merge', duration: 6, set: 'stage', look: { sky: 'day' },
  cast: [{ id: 'a1', avatar: 'male_adult_04', at: [-5, 6], face: 180 }, { id: 'a2', avatar: 'female_adult_12', at: [5, 6], face: 180 }],
  props: [{ id: 'shop', glb: 'proc-shape', preset: 'shop', at: [-8, -4], face: 0, gscale: 0.5 }, { id: 'tw', glb: 'proc-shape', preset: 'tower', at: [-2, -4], gscale: 0.5 },
    { id: 'tbl', glb: 'dining-table', at: [3, -2] }, { id: 'mir', glb: 'wall-mirror', at: [8, -2], y: 1 }, { id: 'keep', glb: 'coffee-table', at: [0, 2] }],
  timeline: [{ do: 'shatter', who: 'shop', part: 'window', t: 1.5, force: 3 }, { do: 'destroy', who: 'tw', part: '*', t: 2, force: 5 },
    { do: 'destroy', who: 'tbl', t: 2.5, from: [0, 0], force: 5 }, { do: 'shatter', who: 'mir', t: 3, from: [8, 1, 6], force: 4 },
    { do: 'fall', who: 'a1', t: 1, dir: 'back', dist: 1.5, rise: 4 }, { do: 'hit', who: 'a2', t: 1.5, push: [0, -1], force: 6 },
    { do: 'cut', pos: [2, 6, 22], look: [2, 1.5, 0], t: 0, who: 'camera' }] }] };
const t = await launch(); console.log('merge integration test');
const ev = (fn, ...a) => t.eval(fn, ...a);
const at = async (s) => { await ev((s) => (window.__toon.S || window.__toon).test.seek(s), s); await new Promise((r) => setTimeout(r, 350)); };
const r = await t.load(film, 7000);
check('builds without warnings', r.warnings.length === 0, JSON.stringify(r.warnings));
const p = await ev(() => { const P = (window.__toon.S || window.__toon).project; return { destroys: (P.destroys || []).map((d) => d.who), shatters: (P.shatters || []).map((d) => d.who), breaks: (P.breaks || []).map((b) => b.who + ':' + b.type), falls: (P.falls || []).map((f) => f.who), rag: (P.ragdolls || []).map((g) => g.who) }; });
console.log('  routing:', JSON.stringify(p));
check('destroy on an editable shape uses the v7 shape system', p.destroys.length === 1 && p.destroys[0] === 'tw');
check('shatter on an editable shape uses the v7 glass-part system', p.shatters.length === 1 && p.shatters[0] === 'shop');
check('destroy on a normal prop uses physics fragments (wood)', p.breaks.includes('tbl:wood'));
check('shatter on a normal prop uses physics fragments (glass)', p.breaks.includes('mir:glass'));
check('fall (v7) and hit (stage 4) both registered', p.falls.length === 1 && p.rag.length === 1);
const fr = await ev(() => (window.__toon.S || window.__toon).test.frags());
check('only the normal props produced fragments', Object.keys(fr.byProp).sort().join() === 'mir,tbl', JSON.stringify(fr.byProp));
await at(4.5);
check('the table and mirror are gone, the untouched table remains', (await ev(() => { const T = window.__toon.S || window.__toon; return [T.test.propVisible('tbl'), T.test.propVisible('mir'), T.test.propVisible('keep')]; })).join() === 'false,false,true');
check('the fragments are showing', (await ev(() => (window.__toon.S || window.__toon).test.frags())).visible > 20);
const bone = (id) => ev((id) => (window.__toon.S || window.__toon).test.bone(id, 'pelvis$'), id);
const a1s = await (async () => { await at(0.5); return bone('a1'); })(), a2s = await (async () => { await at(0.5); return bone('a2'); })();
await at(2.2); const a1f = await bone('a1'), a2f = await bone('a2');
check('fall: the v7 stunt fall lowers the character', a1f[1] < a1s[1] - 0.5, `y ${a1s[1].toFixed(2)} -> ${a1f[1].toFixed(2)}`);
check('hit: the physics knock-down throws the other character', Math.hypot(a2f[0] - a2s[0], a2f[2] - a2s[2]) > 2, 'moved ' + Math.hypot(a2f[0] - a2s[0], a2f[2] - a2s[2]).toFixed(2));
await at(3.3); await t.shot('/tmp/out/merge_3_3.png');
const q = await ev(() => (window.__toon.S || window.__toon).test.validate({ step: 1 }));
check('QC: no errors', q.errors === 0, JSON.stringify(q.issues.filter((i) => i.severity === 'error')));
check('no page errors', t.errors.length === 0, t.errors.join('|'));
await t.close(); summary('merge');

// QC system: a clean scene must pass; a deliberately broken scene must produce the expected, specific issues.
import { launch, check, summary } from '../lib.mjs';
const good = { fps: 24, width: 640, height: 360, scenes: [{ name: 'good', duration: 3, set: 'stage', look: { sky: 'day' },
  cast: [{ id: 'a', avatar: 'male_adult_04', at: [-1.5, 0], face: 90 }, { id: 'b', avatar: 'female_adult_12', at: [1.5, 0], face: -90 }],
  props: [{ id: 'car', glb: 'ferrari-458', at: [0, -6], face: 180 }],
  audio: [{ t: 0, id: 'race-engine', vol: 0.5, loop: true }],
  timeline: [{ do: 'cut', pos: [0, 1.6, 7], look: [0, 1.2, 0], t: 0, who: 'camera' }] }] };
const bad = { fps: 24, width: 640, height: 360, scenes: [{ name: 'bad', duration: 3, set: 'stage', look: { sky: 'day' },
  cast: [{ id: 'a', avatar: 'male_adult_04', at: [0, 0], face: 90 }, { id: 'b', avatar: 'female_adult_12', at: [0.1, 0], face: -90 }, { id: 'ghost', avatar: 'no_such_avatar_99', at: [4, 0] }],
  props: [{ id: 'bogus', glb: 'no-such-prop-xyz', at: [5, 5] }, { id: 'far', glb: 'ferrari-458', at: [9000, 0] }],
  audio: [{ t: 0, id: 'no-such-sound' }, { t: 9, id: 'race-engine' }, { t: 0, id: 'race-engine', vol: 3 }],
  timeline: [{ do: 'cut', pos: [0, 1.6, -40], look: [0, 1.6, -80], t: 0, who: 'camera' }] }] };
const t = await launch(); console.log('qc test');
await t.load(good, 5000);
const g = await t.eval(() => (window.__toon.S || window.__toon).test.validate({ step: 0.5 }));
console.log('  good:', JSON.stringify({ ok: g.ok, errors: g.errors, warnings: g.warnings }), g.issues.map((i) => i.code).join(','));
check('clean scene has 0 errors', g.errors === 0, JSON.stringify(g.issues.filter((i) => i.severity === 'error')));
check('clean scene is ok', g.ok === true);
await t.load(bad, 5000);
const b = await t.eval(() => (window.__toon.S || window.__toon).test.validate({ step: 0.5 }));
const codes = new Set(b.issues.map((i) => i.code)); console.log('  bad codes:', [...codes].join(','));
check('broken scene is not ok', b.ok === false);
for (const c of ['MISSING_AVATAR', 'MISSING_PROP', 'OUT_OF_BOUNDS', 'ACTORS_INTERSECT', 'CAMERA_NO_SUBJECT', 'AUDIO_MISSING', 'AUDIO_AFTER_END', 'AUDIO_LOUD']) check('reports ' + c, codes.has(c));
check('every issue has an actionable message', b.issues.every((i) => i.message && i.message.length > 10));
check('validation did not throw page errors', t.errors.length === 0, t.errors.join('|'));
await t.close(); summary('qc');

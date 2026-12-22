// Audio ducking. Part 1: the envelope logic (pure, Node). Part 2: the REAL offline mix measured in the browser.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { launch, check, summary } from '../lib.mjs';
const here = path.resolve('../..'); const tmp = path.join(os.tmpdir(), 'duck-test-' + process.pid + '.mjs'); fs.copyFileSync(path.join(here, 'source/src/duck.js'), tmp);
const K = await import(tmp);
console.log('duck test');
// ---- logic
const d = K.duckOptions({ duck: true });
check('duck:true gives sensible defaults', d.amount === 0.6 && d.attack === 0.12 && d.release === 0.5 && d.targets === 'music');
check('no duck setting means no ducking (existing films unchanged)', K.duckOptions({}) === null && K.duckOptions({ duck: false }) === null);
const c = K.duckOptions({ duck: { amount: 5, attack: 0, release: 99, targets: 'bogus', windows: [[3, 2], [4, 6]] } });
check('values are clamped and bad input ignored', c.amount === 0.95 && c.attack === 0.01 && c.release === 4 && c.targets === 'music' && c.windows.length === 1 && c.windows[0][0] === 4);
check('music tracks are ducked, effects are not (targets: music)', K.isDuckable('audio/music/x.ogg', d) && !K.isDuckable('audio/sfx/x.ogg', d));
check('targets: sfx ducks effects only; all ducks both', K.isDuckable('audio/sfx/x.ogg', { targets: 'sfx' }) && !K.isDuckable('audio/music/x.ogg', { targets: 'sfx' }) && K.isDuckable('audio/music/x.ogg', { targets: 'all' }) && K.isDuckable('audio/sfx/x.ogg', { targets: 'all' }));
check('windows come from dialogue lines when none are given', JSON.stringify(K.windowsOf({ speech: { a: [{ t: 2 }, { t: 8 }] } }, d, () => 1.5)) === JSON.stringify([[2, 3.65], [8, 9.65]]));
check('merge joins a quick conversation into one dip', JSON.stringify(K.mergeWindows([[8, 9], [2, 3], [3.3, 4]], 0.62)) === JSON.stringify([[2, 4], [8, 9]]));
const ev = []; const mock = { setValueAtTime: (v, t) => ev.push(['set', +v.toFixed(4), +t.toFixed(4)]), linearRampToValueAtTime: (v, t) => ev.push(['ramp', +v.toFixed(4), +t.toFixed(4)]) };
K.schedule(mock, 0.8, [[3, 5], [9, 10]], { amount: 0.5, attack: 0.1, release: 0.4 }, 0);
console.log('  events:', JSON.stringify(ev));
check('envelope events are in strictly increasing time order', ev.every((e, i) => i === 0 || e[2] >= ev[i - 1][2]));
check('envelope dips to 50 percent and returns to full level', ev.some((e) => e[1] === 0.4) && ev[ev.length - 1][1] === 0.8);
const ev2 = []; K.schedule({ setValueAtTime: (v, t) => ev2.push([v, t]), linearRampToValueAtTime: (v, t) => ev2.push([v, t]) }, 1, [[0, 2]], { amount: 0.6, attack: 0.1, release: 0.3 }, 0);
check('a dip that already covers time 0 starts ducked', ev2[0][0] === 0.4 && ev2[0][1] === 0);
const gA = (t) => K.gainAt(t, 1, [[3, 5]], { amount: 0.6, attack: 0.12, release: 0.5 });
check('gain curve: full before, ducked during, back after, smooth in between', gA(1) === 1 && Math.abs(gA(4) - 0.4) < 1e-9 && gA(2.94) < 1 && gA(2.94) > 0.4 && gA(5.25) > 0.4 && gA(5.25) < 1 && gA(6) === 1);

// ---- the real mix
const mk = (duck, audio, extraTl = []) => ({ fps: 24, width: 640, height: 360, scenes: [{ name: 'duck', duration: 10, set: 'stage', look: { sky: 'day' }, cast: [{ id: 'a', avatar: 'male_adult_04', at: [0, 0], face: 180 }], ...(duck ? { duck } : {}), audio, timeline: [{ do: 'cut', pos: [0, 1.6, 7], look: [0, 1.2, 0], t: 0, who: 'camera' }, ...extraTl] }] });
const music = [{ t: 0, id: 'dark-knight', vol: 0.8 }];
const t = await launch(); const ev3 = (fn, ...a) => t.eval(fn, ...a);
const rms = async (film) => { await t.load(film, 2500); return ev3(() => (window.__toon.S || window.__toon).test.mixRms(0.25)); };
const base = await rms(mk(null, music)), ducked = await rms(mk({ amount: 0.7, windows: [[3, 5]] }, music));
const avg = (a, f, to) => { const s = a.slice(Math.round(f / 0.25), Math.round(to / 0.25)); return s.reduce((x, y) => x + y, 0) / s.length; };
const rIn = avg(ducked, 3.5, 4.75) / avg(base, 3.5, 4.75), rBefore = avg(ducked, 0.5, 2.5) / avg(base, 0.5, 2.5), rAfter = avg(ducked, 6.5, 9.5) / avg(base, 6.5, 9.5);
console.log(`  loudness ratio ducked/normal: inside ${rIn.toFixed(3)} (expect 0.30), before ${rBefore.toFixed(3)}, after ${rAfter.toFixed(3)}`);
check('the music is not silent (test is meaningful)', avg(base, 0.5, 9.5) > 0.005, 'rms ' + avg(base, 0.5, 9.5));
check('inside the window the real mix is 70 percent quieter', Math.abs(rIn - 0.3) < 0.05, rIn.toFixed(3));
check('before and after the window the level is untouched', Math.abs(rBefore - 1) < 0.03 && Math.abs(rAfter - 1) < 0.03, `${rBefore.toFixed(3)} ${rAfter.toFixed(3)}`);
const rRel = avg(ducked, 5.0, 5.25) / avg(base, 5.0, 5.25), rRel2 = avg(ducked, 5.25, 5.5) / avg(base, 5.25, 5.5);
check('the music fades back up gradually (release), not in one jump', rRel < 0.7 && rRel2 > rRel && rRel2 < 1, `${rRel.toFixed(2)} -> ${rRel2.toFixed(2)}`);
const sfx = [{ t: 0, id: 'race-engine', vol: 0.8, loop: true }];
const sBase = await rms(mk(null, sfx)), sMusicDuck = await rms(mk({ amount: 0.7, windows: [[3, 5]] }, sfx)), sSfxDuck = await rms(mk({ amount: 0.7, windows: [[3, 5]], targets: 'sfx' }, sfx));
check('targets music (default) leaves sound effects alone', Math.abs(avg(sMusicDuck, 3.5, 4.75) / avg(sBase, 3.5, 4.75) - 1) < 0.03);
check('targets sfx ducks the effects', Math.abs(avg(sSfxDuck, 3.5, 4.75) / avg(sBase, 3.5, 4.75) - 0.3) < 0.06);
// dialogue-driven: a say line at 3 s ducks the music (no explicit windows)
const say = [{ who: 'a', do: 'say', text: 'Good morning my friend, how was your night and your family today', voice: 'browser', t: 3 }];
const dd = await rms(mk(true, music, say)); const sw = await ev3(() => (window.__toon.S || window.__toon).test.speechWindows()); console.log('  speech window:', JSON.stringify(sw));
const w0 = sw[0], mid = w0.t + w0.dur / 2;
const rDlg = avg(dd, Math.ceil((w0.t + 0.2) * 4) / 4, Math.floor((w0.t + w0.dur - 0.2) * 4) / 4) / avg(base, Math.ceil((w0.t + 0.2) * 4) / 4, Math.floor((w0.t + w0.dur - 0.2) * 4) / 4);
check('a dialogue line is detected', sw.length === 1 && sw[0].dur > 1, JSON.stringify(sw));
check('dialogue ducks the music by the default 60 percent', Math.abs(rDlg - 0.4) < 0.06, rDlg.toFixed(3));
check('without a duck setting a dialogue line leaves the music alone (backward compatible)', Math.abs(avg(await rms(mk(null, music, say)), 3.5, 4.5) / avg(base, 3.5, 4.5) - 1) < 0.03);
const qd = async (film) => { await t.load(film, 2500); const q = await ev3(() => (window.__toon.S || window.__toon).test.validate({ step: 5 })); return new Set(q.issues.map((i) => i.code)); };
check('QC notes ducking that has nothing to duck under', (await qd(mk(true, music))).has('DUCK_NO_TRIGGER'));
check('QC stays quiet when ducking has dialogue and music', !(await qd(mk(true, music, say))).has('DUCK_NO_TRIGGER'));
check('no page errors', t.errors.length === 0, t.errors.join('|'));
fs.unlinkSync(tmp); await t.close(); summary('duck');

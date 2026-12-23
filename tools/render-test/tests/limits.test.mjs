// Editor timing in slow motion, depth of field through glass and smoke, auto-framing around walls and props.
import { launch, check, summary } from '../lib.mjs';

const base = (timeline, extra = {}) => ({ fps: 24, width: 640, height: 360, set: 'stage', duration: 8, ...extra,
  cast: [{ id: 'a', avatar: 'male_adult_04', at: [0, 0], face: 0 }, { id: 'b', avatar: 'female_adult_01', at: [0, 6], face: 180 }], timeline });
const cam = (o) => ({ who: 'camera', t: 0, ...o });
const t = await launch(); console.log('limits test');
const T = (fn, ...a) => t.eval(fn, ...a);

// ---- 1. editor timeline in slow motion (action 2..3 at quarter speed -> screen 2..6)
await t.load(base([cam({ do: 'slowmo', t: 2, dur: 1, rate: 0.25, ramp: 0 })]), 3500);
const keys = (id, ch) => T(([id, ch]) => ((window.__toon.S.project.tracks[id] || {})[ch] || []).map((k) => +k.t.toFixed(3)), [id, ch]);
const row = () => T(() => window.__toon.tl.rows().findIndex((r) => r.id === 'a'));
const at = async (sec) => T(([sec, i]) => { const tl = window.__toon.tl, r = tl.c.getBoundingClientRect(); return { x: r.left + tl.tToX(sec), y: r.top + 26 + i * tl.rowH + tl.rowH / 2, top: r.top + 8 }; }, [sec, await row()]);
await T(() => { window.__toon.S.selected = 'a'; });
await t.seek(7);                                            // screen 7 s = action 4 s
await T(() => document.querySelector('#bKey').click());
check('key added after a slow section lands at the matching action time', (await keys('a', 'px')).includes(4), JSON.stringify(await keys('a', 'px')));
const drawn = await T(() => window.__toon.tl.keyXs('a').map((k) => +window.__toon.tl.xToT(k.x).toFixed(2)));
check('its diamond is drawn under the playhead (7 s)', drawn.includes(7), JSON.stringify(drawn));
let p = await at(7), q = await at(7.5);                     // drag the diamond to screen 7.5 s
await t.page.mouse.move(p.x, p.y); await t.page.mouse.down(); await t.page.mouse.move(q.x, q.y, { steps: 6 }); await t.page.mouse.up();
const moved = await keys('a', 'px');
check('dragging a diamond stores action time', moved.some((k) => Math.abs(k - 4.5) < 0.06) && !moved.includes(4), JSON.stringify(moved));
await t.seek(1); p = await at(7.5); await t.page.mouse.click(p.x, p.y);
check('clicking a diamond puts the playhead on it', Math.abs((await T(() => window.__toon.S.t)) - 7.5) < 0.1, String(await T(() => window.__toon.S.t)));
await t.load(base([cam({ do: 'slowmo', t: 2, dur: 1, rate: 0.25, ramp: 0 })]), 3000); await t.seek(3);   // screen 3 = action 2.25
await T(() => { window.__toon.S.selected = 'a'; window.__toon.S.test.afterSelect(); });
await T(() => { const i = document.querySelector('[data-ch="px"] input[type=number]'); i.value = '3'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
check('inspector edits in slow motion key the frame on screen', (await keys('a', 'px')).includes(2.25), JSON.stringify(await keys('a', 'px')));

// ---- 2. depth of field through glass and smoke. coc(x,y) = blur amount 0..1 the lens pass used there
const coc = (world) => T(async (w) => { const S = window.__toon.S; const b = await S.test.cocShot(0.5); const img = new Image(); img.src = 'data:image/png;base64,' + b; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const n = S.test.ndc(w); return x.getImageData(Math.round((n[0] + 1) / 2 * c.width), Math.round((1 - n[1]) / 2 * c.height), 1, 1).data[0] / 255; }, world);
const farWall = { id: 'far', glb: 'proc-shape', at: [0, 50], parts: [{ id: 'w', type: 'box', size: [60, 40, 0.2], at: [0, 0, 0], color: '#666666' }] };
const view = (extra, timeline = []) => ({ ...base([cam({ do: 'cut', pos: [0, 6, -10], look: [0, 6, 0], fov: 40 }), cam({ do: 'focus', target: [0, 6, 0], blur: 1 }), ...timeline]), ...extra });
const pane = (opacity) => ({ props: [{ id: 'g', glb: 'proc-shape', at: [0, 0], parts: [{ id: 'p', type: 'box', size: [1.2, 1.2, 0.02], at: [0, 3.43, 0], color: '#88ccff', glass: opacity }] }] });
await t.load(view({}), 3500);
const sky = await coc([0, 6, 0]);
check('empty sky far behind the focus is blurred', sky > 0.8, String(sky));
await t.load(view(pane(0.45)), 3500);
check('glass at the focus distance stays sharp', (await coc([0, 6, 0])) < 0.25, String(await coc([0, 6, 0])));
await t.load(view({ props: [...pane(0.45).props, farWall] }, [cam({ do: 'focus', t: 0.1, target: 60, blur: 1 })]), 3500);
check('glass close to the lens goes soft when focus is far', (await coc([0, 6, 0])) > 0.1, String(await coc([0, 6, 0])));
await t.load(view({ props: [...pane(0.12).props, farWall] }, [cam({ do: 'focus', t: 0.1, target: 60, blur: 1 })]), 3500);
check('a faint pane barely blurs the far subject seen through it', (await coc([0, 6, 0])) < 0.15, String(await coc([0, 6, 0])));
await t.load(view({ fx: [{ type: 'smoke', t: 0, at: [0, 5, 0], strength: 1.5 }] }), 3500);
await t.seek(1.5);
const smoke = await T(() => window.__toon.S.test.fxSprites());
check('smoke is on screen', smoke.length > 0);
const cocSmoke = await (async () => { let m = 1; for (const s of smoke.slice(0, 18)) m = Math.min(m, await coc(s)); return m; })();
check('smoke at the focus distance takes its own focus', cocSmoke < 0.6, String(cocSmoke));

// ---- 3. auto-framing keeps a clear view
const box = (id, x, y, z, w, h, d) => ({ id, glb: 'proc-shape', at: [x, z], parts: [{ id: 'p', type: 'box', size: [w / 1.75, h / 1.75, d / 1.75], at: [0, y / 1.75, 0], color: '#a0522d' }] });
const camState = () => T(() => window.__toon.S.test.camState());
const hits = (from, to, b) => { let lo = 0, hi = 1; for (let k = 0; k < 3; k++) { const d = to[k] - from[k], c = [b.x, b.y, b.z][k], h = [b.w, b.h, b.d][k] / 2;
  if (Math.abs(d) < 1e-9) { if (Math.abs(from[k] - c) > h) return false; continue; } let t0 = (c - h - from[k]) / d, t1 = (c + h - from[k]) / d; if (t0 > t1) [t0, t1] = [t1, t0]; lo = Math.max(lo, t0); hi = Math.min(hi, t1); } return lo <= hi; };
const head = (id) => T((id) => window.__toon.S.test.bone(id, 'Head$'), id);
const run = async (boxes, c, s = 0.3) => { await t.load({ ...base([cam(c)]), props: boxes.map((b) => box(b.id, b.x, b.y, b.z, b.w, b.h, b.d)) }, 3500); await t.seek(s); return camState(); };
const wall = { id: 'wall', x: 0, y: 2.5, z: 1.2, w: 2.5, h: 5, d: 0.3 };
for (const shot of ['close', 'full']) {
  const c = await run([wall], { do: 'frame', target: 'a', shot }), h = await head('a');
  check(`frame ${shot}: a wall in front does not block the face`, !hits(h, c.pos, wall), `cam ${c.pos.map((v) => v.toFixed(1))}`);
  await t.seek(3); const c2 = await camState();
  check(`frame ${shot}: the chosen view holds steady`, Math.hypot(...c.pos.map((v, i) => v - c2.pos[i])) < 0.2);
}
const open = await run([], { do: 'frame', target: 'a', shot: 'full', avoid: false });
const forced = await run([wall], { do: 'frame', target: 'a', shot: 'full', avoid: false });
check('"avoid": false keeps the straight-on view', Math.abs(forced.pos[0] - open.pos[0]) < 0.1 && Math.abs(forced.pos[2] - open.pos[2]) < 0.1, `${forced.pos} ${open.pos}`);
const big = { id: 'big', x: 0, y: 5, z: 2.0, w: 40, h: 10, d: 0.3 };
const c3 = await run([big], { do: 'frame', target: 'a', shot: 'full' });
check('boxed in: camera comes in front of the wall', c3.pos[2] < 1.85 && c3.pos[2] > 0, `${c3.pos} fov ${c3.fov}`);
const post = { id: 'post', x: -0.75, y: 2.5, z: -1.0, w: 0.9, h: 5, d: 0.9 };
const c4 = await run([post], { do: 'ots', from: 'a', to: 'b', side: 'right' }), hb = await head('b'), ha = await head('a');
const o0 = await run([], { do: 'ots', from: 'a', to: 'b', side: 'right', avoid: false });
check('ots: camera moves off a post behind the near person', !hits(hb, c4.pos, post) && !hits(ha, c4.pos, post), `${c4.pos.map((v) => v.toFixed(1))} open ${o0.pos.map((v) => v.toFixed(1))}`);

check('no page errors', t.errors.length === 0, t.errors.join('|'));
await t.close(); summary('limits');

// Two things the studio tells you without being asked:
//  1. an activity bar whenever it is busy (building scenes, loading models, making voices, AI working, exporting),
//  2. a collision watch: every scene is checked for people, cars and objects passing through each other.
import { clipCheck } from './clipcheck.js';
import { kit } from './kit.js';

const CSS = `#act{position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:90;width:min(460px,92vw);padding:7px 12px 9px;border-radius:10px;background:#0f1a2df2;border:1px solid #5ed3c6;color:#f4f1e8;font:12px system-ui;pointer-events:none}
#act[hidden]{display:none}#act .r{height:7px;border-radius:9px;background:#2c4064;overflow:hidden;margin-top:6px}#act .r i{display:block;height:100%;border-radius:9px;background:#5ed3c6;transition:width .3s}
#act.spin .r i{width:35%!important;animation:actslide 1.1s linear infinite}@keyframes actslide{from{margin-left:-35%}to{margin-left:100%}}
#hit{position:fixed;right:10px;bottom:10px;z-index:60;font:12px system-ui;text-align:right}
#hit>button{background:#17263f;color:#f4f1e8;border:1px solid #2c4064;border-radius:20px;padding:7px 12px;cursor:pointer}
#hit.bad>button{background:#a62b22;border-color:#ff6b5a;font-weight:700}#hit.ok>button{border-color:#5ed3c6}
#hitBox{position:absolute;right:0;bottom:40px;width:min(380px,92vw);max-height:46vh;overflow:auto;background:#17263f;border:1px solid #2c4064;border-radius:10px;padding:8px;text-align:left;color:#f4f1e8}
#hitBox[hidden]{display:none}#hitBox p{margin:4px 0 8px;opacity:.75}#hitBox button{display:block;width:100%;text-align:left;margin:3px 0;padding:6px 8px;border-radius:6px;border:1px solid #2c4064;background:#13203a;color:#f4f1e8;cursor:pointer}`;

const el = (tag, id, text) => { const e = document.createElement(tag); if (id) e.id = id; if (text) e.textContent = text; return e; };
const nextPaint = () => new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); }, 0)); });
export const pendingModels = () => { let n = 0; for (const k of kit.gltf.keys()) if (!kit.loaded.has(k)) n++; return n; };

export function initMonitor(api) {
  const { S, stage } = api;
  const style = el('style'); style.textContent = CSS; document.head.appendChild(style);
  const bar = el('div', 'act'); bar.setAttribute('role', 'status'); bar.hidden = true;
  const msg = el('span'), track = el('div'), fill = el('i'); track.className = 'r'; track.appendChild(fill); bar.append(msg, track);
  const hit = el('div', 'hit'), pill = el('button', '', 'Collision check: waiting'), box = el('div', 'hitBox'); box.hidden = true; hit.append(box, pill);
  document.body.append(bar, hit);

  // ---------------------------------------------------------------- activity bar
  const tasks = new Map();                                   // id -> { label, frac }
  const draw = () => {
    const last = [...tasks.values()].pop();
    bar.hidden = !last; if (!last) return;
    msg.textContent = last.label; bar.classList.toggle('spin', last.frac == null);
    if (last.frac != null) fill.style.width = (Math.max(0, Math.min(1, last.frac)) * 100).toFixed(1) + '%';
  };
  const activity = {
    set(id, label, frac) { tasks.set(id, { label, frac }); draw(); },
    done(id) { if (tasks.delete(id)) draw(); },
    // show the bar, let it paint, then run a step that would otherwise freeze the page
    async during(label, fn) { activity.set('build', label); await nextPaint(); try { return await fn(); } finally { activity.done('build'); } },
  };

  let aiAt = 0, aiStep = '', loadTotal = 0;
  const STEPS = { brief: 'reading the studio guide', catalog: 'picking assets', find: 'picking assets', load: 'building the scene', patch: 'changing the scene', scenes: 'arranging scenes', shot: 'checking pictures', validate: 'quality check', export: 'exporting the video', review: 'watching the playback' };
  addEventListener('vint:cmd', (e) => { const c = String(e.detail.cmd).replace(/.*_/, ''); if (c === 'status') return; aiAt = Date.now(); aiStep = STEPS[c] || 'working'; activity.set('ai', 'AI is cooking your video: ' + aiStep + '…'); });
  setInterval(() => {
    if (aiAt && Date.now() - aiAt > 25000) { aiAt = 0; activity.done('ai'); }
    const n = pendingModels();
    if (n) { loadTotal = Math.max(loadTotal, n); activity.set('models', `Building the scene: loading models (${loadTotal - n}/${loadTotal})…`, loadTotal > 1 ? (loadTotal - n) / loadTotal : null); } else { loadTotal = 0; activity.done('models'); }
    if (S.voice && S.voice.state === 'preparing') activity.set('voice', 'Making the voices: ' + S.voice.msg); else activity.done('voice');
  }, 400);

  // ---------------------------------------------------------------- collision watch
  const results = new WeakMap();                             // project -> { key, list, complete }
  const keyOf = (p) => { const s = JSON.stringify([p.objects, p.tracks, p.clips, p.attach, p.duration, p.seats, p.carries]); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h + ':' + s.length; };
  const scenesNow = () => { S.film.commit(); return S.scenes; };
  const stored = (p) => { const r = results.get(p); return r && r.key === keyOf(p) ? r : null; };
  const nameOf = (p, id) => (p.objects.find((o) => o.id === id) || {}).name || id;
  let scan = null, lastInput = Date.now(), blocked = new WeakSet();

  // check one scene on the stage without touching the editor's own state
  async function checkScene(p, signal, onProgress) {
    const keep = kit.onChange; kit.onChange = null;
    try {
      for (let i = 0; i < 4; i++) { stage.rebuild(p); await Promise.allSettled([...kit.gltf.values()]); await nextPaint(); if (!pendingModels()) break; }
      stage.rebuild(p); await stage.ensurePhysics(p);
      const fake = { S: { project: p, t: 0 }, stage, seek: (t) => stage.render(p, t, { gizmos: false }) };
      return await clipCheck(fake, { fps: 4, budgetMs: Infinity, signal, onProgress });
    } finally { kit.onChange = keep; }
  }

  // run the check over some scenes; a still picture covers the viewport so nothing seems to move
  async function run(list, { whole }) {
    if (scan || S.exporting || S.playing) return;
    const ac = new AbortController(); scan = ac;
    show();
    const cv = stage.renderer.domElement, rect = cv.getBoundingClientRect();
    api.frame();
    const still = el('img'); still.src = cv.toDataURL('image/jpeg', 0.9);
    still.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;z-index:30;pointer-events:none`;
    document.body.appendChild(still);
    try {
      for (const [n, p] of list.entries()) {
        if (ac.signal.aborted) break;
        const label = list.length > 1 ? `Checking collisions: scene ${n + 1} of ${list.length}` : 'Checking this scene for collisions';
        activity.set('scan', label + (whole ? ' (press Esc to stop)' : ''), n / list.length);
        const key = keyOf(p);
        const r = await checkScene(p, ac.signal, (f) => activity.set('scan', label + (whole ? ' (press Esc to stop)' : ''), (n + f) / list.length));
        if (!ac.signal.aborted) results.set(p, { key, list: r.list, complete: r.complete });
        show();
      }
    } catch (e) { console.warn('collision check failed', e); for (const p of list) blocked.add(p); }
    finally {
      stage.rebuild(S.project); api.frame(); still.remove();
      activity.done('scan'); scan = null; show();
    }
  }

  function show() {
    if (!S.film || !S.scenes) return;
    const scenes = scenesNow(), found = [], unchecked = [];
    scenes.forEach((p, i) => { const r = stored(p); if (!r) unchecked.push(i); else for (const c of r.list) found.push({ i, p, c }); });
    const here = stored(S.project);
    hit.className = found.length ? 'bad' : unchecked.length ? '' : 'ok';
    const checked = scenes.length - unchecked.length;
    pill.textContent = scan ? 'Checking collisions…' : found.length ? `⚠ ${found.length} collision${found.length > 1 ? 's' : ''} found` : !unchecked.length ? '✓ No collisions' : here ? `✓ This scene is clear (${checked}/${scenes.length} scenes checked)` : 'Collision check: not run yet';
    box.textContent = '';
    box.appendChild(el('p', '', found.length ? 'Tap one to jump to that moment.' : 'Nothing passes through anything in the checked scenes.'));
    for (const f of found.slice(0, 60)) {
      const b = el('button', '', `Scene ${f.i + 1}, ${f.c.a.toFixed(1)}s: ${nameOf(f.p, f.c.who)} passes through ${nameOf(f.p, f.c.what)}`);
      b.onclick = async () => { box.hidden = true; if (f.i !== S.sceneIdx) await S.film.go(f.i); api.seek(f.c.a); };
      box.appendChild(b);
    }
    if (unchecked.length) {
      const all = el('button', '', `Check the ${unchecked.length} unchecked scene${unchecked.length > 1 ? 's' : ''} now`);
      all.onclick = () => { box.hidden = true; const sc = scenesNow(); run(sc.filter((p) => !stored(p)), { whole: true }); };
      box.appendChild(all);
    }
  }
  pill.onclick = () => { show(); box.hidden = !box.hidden; };

  // any touch or key stops a background check, so it never gets in the way
  for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, (e) => {
    lastInput = Date.now();
    if (scan && !hit.contains(e.target)) scan.abort();
  }, { capture: true, passive: true });

  // the trigger: once you have been idle for a few seconds, the scene on screen is checked by itself
  setInterval(() => {
    if (!S.film || scan) return;
    show();
    const p = S.project;
    if (window.__noAutoCheck) return;                        // automated tests drive the stage themselves
    if (S.playing || S.exporting || document.hidden || !document.querySelector('#modal').hidden || Date.now() - lastInput < 4000 || aiAt) return;
    if (pendingModels() || (S.voice && S.voice.state === 'preparing')) return;
    if (!p || blocked.has(p) || stored(p) || !p.objects.some((o) => o.avatar || o.glb)) return;
    run([p], { whole: false });
  }, 2000);

  return { activity, checkAll: () => run(scenesNow(), { whole: true }), results: () => scenesNow().map(stored), stop: () => scan && scan.abort(), busy: () => !!scan };
}

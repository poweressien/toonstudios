// Live link: lets Claude (through the ToonStudio Live MCP server) drive this page.
// v4 reliability changes:
//  - every command answers within a time budget (slow work continues in the background and is reported through "status")
//  - exports are background JOBS with progress, status and a Cancel that always works (no more 30-minute blocking request)
//  - a page that is replaced by another tab does NOT fight to take the link back (two tabs used to kick each other off forever)
//  - on connect the page tells the server what film it holds, so a restarted server never works from a blank scene
import { review } from './review.js';
import { listAssets, getAsset, saveAsset, editAsset, deleteAsset, exportAssets, importAssets } from './library.js';
import { skey, hasVoice, addVoice } from './speech.js';
import { PRESETS as SHAPE_PRESETS } from './shapes.js';
import { PRESETS as LOOK_PRESETS } from './look.js';
import { MOOD_NAMES } from './actor.js';
import { kit } from './kit.js';
import { drawCaptions, drawScreenFx, applyLook } from './overlay.js';
import { kokoroStatus } from './speech.js';
import { validateScene, summarize } from './qc.js';
import { clipCheck, clipReport, clipLine } from './clipcheck.js';
import { buildIndex, search, inspect as inspectAsset, overview, suggest, scriptAssets } from './discover.js';

export function initLive(api) {
  const btn = document.getElementById('btnLive');
  let everOpen = false, ws = null, want = false, retry = null, port = 8787, token = '', cloud = '', fails = 0, configured = false;
  try { port = +(localStorage.getItem('toon.livePort') || 8787); token = localStorage.getItem('toon.liveToken') || ''; cloud = localStorage.getItem('toon.liveCloud') || ''; want = localStorage.getItem('toon.live') === '1'; configured = localStorage.getItem('toon.liveCloud') !== null; } catch (e) { /* storage blocked */ }
  const label = (t, on) => { btn.textContent = t; btn.classList.toggle('primary', !!on); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const budget = (pr, ms) => Promise.race([pr, sleep(ms).then(() => 'timeout')]);       // never wait longer than ms
  const send = (o) => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); } catch (e) { /* closed */ } };

  async function settle(maxMs = 25000) {          // wait (with a cap) for models, wardrobe repaint to finish
    const end = Date.now() + maxMs;
    for (let i = 0; i < 3 && Date.now() < end; i++) { await budget(Promise.allSettled([...kit.gltf.values()]), Math.max(500, end - Date.now())); await sleep(i ? 150 : 600); }
    try { await budget(api.stage.ensurePhysics(api.S.project), 10000); } catch (e) { /* reported as warning */ }
    api.frame();
  }
  const objects = () => api.S.project.objects.map((o) => ({ id: o.id, kind: o.kind, avatar: o.avatar, glb: o.glb }));
  const warnings = (w = []) => [...w, ...(api.stage.warnings || [])].filter((x, i, a) => a.indexOf(x) === i);
  const voices = () => ({ ...api.S.voice, engine: kokoroStatus() });
  let ixCache = null, ixFor = undefined;
  const searchIndex = () => {                                   // rebuilt when the asset kit (un)loads
    const cat = kit.ready() ? kit.catalog : null;
    if (!ixCache || ixFor !== cat) { ixCache = buildIndex(cat, { presets: Object.keys(SHAPE_PRESETS), worlds: ['city', 'village', 'compound', 'forest', 'desert', 'room'], styles: Object.keys(LOOK_PRESETS), moods: MOOD_NAMES, commands: ['edit', 'express', 'seat', 'orbit', 'sweep', 'whip', 'crashzoom', 'handheld', 'slowmo', 'focus', 'ots', 'frame', 'dollyzoom', 'compose', 'repeat', 'shot'] }); ixFor = cat; }
    return ixCache;
  };

  const PAGE = (() => { try { let v = sessionStorage.getItem('toon.page'); if (!v) { v = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('toon.page', v); } return v; } catch (e) { return Math.random().toString(36).slice(2, 10); } })();   // this tab, so a reconnect is not mistaken for a second tab
  const outbox = [];                                   // answers that could not be delivered because the link dropped mid-command
  const reply = (o) => { const t = JSON.stringify(o); try { if (ws && ws.readyState === 1) { ws.send(t); return; } } catch (e) { /* queued below */ } outbox.push(t); if (outbox.length > 8) outbox.shift(); };
  window.addEventListener('beforeunload', (e) => { if (api.S.exporting) { e.preventDefault(); e.returnValue = ''; } });      // closing the tab would kill the export

  // ---- export jobs
  let job = null, lastEmit = 0;
  const jobInfo = () => (job ? { id: job.id, kind: job.kind, state: job.state, percent: Math.round(job.frac * 100), message: job.msg, seconds: Math.round((Date.now() - job.started) / 1000), tabHidden: document.hidden, voices: voices() } : { state: 'none' });
  const emitJob = (force) => { const n = Date.now(); if (force || n - lastEmit > 1000) { lastEmit = n; send({ event: 'export', job: jobInfo() }); } };
  const cancelAny = async () => {
    const was = job && job.state === 'running';
    if (job && job.ac) job.ac.abort();
    if (api.S.exportAC) api.S.exportAC.abort();                         // also stops an export the user started with the button
    for (let i = 0; i < 20 && api.S.exporting; i++) await sleep(150);
    return was;
  };

  const H = {
    async state() {
      const p = api.S.project;
      return { kit: kit.status, kitLoaded: kit.ready(), project: p.name, scenes: api.S.film.list(), duration: p.duration, fps: p.fps, size: [p.width, p.height], time: api.S.t, playing: !!api.S.playing, objects: objects(), warnings: warnings(), people: kit.ready() ? kit.catalog.avatars.length : 0, voices: voices(), videos: api.videoList(), missingVideo: api.missingVideo(p) || undefined, exporting: !!api.S.exporting, export: jobInfo(), tabHidden: document.hidden };
    },
    async brief() { return { text: api.realBrief() }; },
    async catalog({ kind, filter }) {
      // procedural library (no kit needed): kind "props" with filter "shapes" | "styles" | "moods" | "worlds" | "commands" lists what the engine can build
      const lib = (filter || '').toLowerCase().trim();
      if (kind === 'props' && /^(shapes?|presets?|library)$/.test(lib)) return Object.keys(SHAPE_PRESETS).map((id) => ({ id, kind: 'proc-shape preset', note: 'use {"glb":"proc-shape","preset":"' + id + '"}; edit with part ids' }));
      if (kind === 'props' && lib === 'styles') return Object.keys(LOOK_PRESETS).map((id) => ({ id, kind: 'style' }));
      if (kind === 'props' && lib === 'moods') return MOOD_NAMES.map((id) => ({ id, kind: 'mood', note: '{"do":"express","mood":"' + id + '"}' }));
      if (kind === 'props' && lib === 'worlds') return ['city', 'village', 'compound', 'forest', 'desert', 'room'].map((id) => ({ id, kind: 'world', note: '"world":{"type":"' + id + '","seed":1,"size":40}' }));
      if (kind === 'props' && lib === 'commands') return ['edit', 'destroy', 'shatter', 'fall', 'express', 'drive(reverse)', 'seat', 'orbit', 'sweep', 'whip', 'crashzoom', 'handheld', 'slowmo', 'focus', 'ots', 'frame', 'dollyzoom', 'fx: rain snow fog motes embers lightning shockwave stars spark fire confetti money tyresmoke speedlines flash impactframe vignettepulse'].map((id) => ({ id, kind: 'command' }));
      if (!kit.ready()) throw new Error('Asset kit is not loaded in ToonStudio. Ask the user to press "Load asset kit..." and pick the kit folder.');
      const c = kit.catalog, f = (filter || '').toLowerCase(), hit = (...s) => !f || s.join(' ').toLowerCase().includes(f);
      if (kind === 'people') return c.avatars.filter((a) => hit(a.id, a.name, a.appearance, a.gender)).map((a) => ({ id: a.id, appearance: a.appearance, gender: a.gender, wardrobe: a.wardrobe !== false }));
      if (kind === 'clips') { const names = [...new Set(c.animations.m.clips.concat(c.animations.f.clips).map((x) => x.name))]; return names.filter((n) => hit(n)); }
      if (kind === 'props') return c.props.filter((p) => hit(p.id, p.kind, p.style)).map((p) => ({ id: p.id, kind: p.kind, style: p.style, note: p.note }));
      const k = kind === 'sfx' ? 'sfx' : 'music';
      return c.audio.filter((a) => a.kind === k && hit(a.id, a.mood, a.tag)).map((a) => ({ id: a.id, dur: a.dur, mood: a.mood, loop: a.loop }));
    },
    async load({ script }) {
      const r = await api.liveLoad(script, 40000);
      await settle();
      let clips = [];                                             // every build is checked, so clipping is reported without being asked for
      try { const c = await clipCheck(api, { fps: 4, budgetMs: 12000 }); if (c.list.length) clips = clipReport(c); else if (!c.complete) clips = [`Clipping checked only up to ${c.covered.toFixed(1)}s: run toonstudio_review on the rest.`]; } catch (e) { clips = ['Clipping check failed: ' + (e.message || e)]; }
      return { name: api.S.project.name, duration: api.S.project.duration, objects: objects(), scenes: api.S.film.list(), warnings: [...clips, ...warnings(r.warnings)], voices: r.voices };
    },
    // The film exactly as this page holds it (the script that built it), so Claude can edit without the user pasting anything.
    async get_script() { return { script: api.S.lastScript || null, edited: api.sourceEdited(), scenes: api.S.film.list(), name: api.S.project.name, voices: voices() }; },
    async shot({ t, width }) {
      api.seek(t, true); await settle(15000); api.seek(t, true);
      const src = api.stage.renderer.domElement, w = Math.min(width || 960, src.width), h = Math.round((src.height * w) / src.width);
      const c = document.createElement('canvas'); c.width = w; c.height = h; { const cx = c.getContext('2d'); cx.drawImage(src, 0, 0, w, h); applyLook(cx, w, h, api.S.project); drawScreenFx(cx, w, h, api.S.project, t); drawCaptions(cx, w, h, api.S.project, t); }
      return { mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.86).split(',')[1] };
    },
    async review(a) { await settle(15000); return review(api, a); },
    // ---- asset discovery: ranked search over every asset and capability (see discover.js)
    async find({ query, kind, category, limit = 12, inspect: id }) {
      const ix = searchIndex();
      if (id) { const r = inspectAsset(ix, id); if (r) return { found: true, kitLoaded: kit.ready(), asset: r }; return { found: false, kitLoaded: kit.ready(), didYouMean: ['person', 'prop', 'sound', 'clip', 'kit'].flatMap((k) => suggest(ix, k, id, 2)).slice(0, 5) }; }
      if (!query && !kind && !category) return { kitLoaded: kit.ready(), overview: overview(ix) };
      const results = search(ix, { query, kind, category, limit: Math.max(1, Math.min(40, limit)) });
      return { kitLoaded: kit.ready(), query: query || '', kind: kind || 'any', count: results.length, results };
    },
    // every asset the open film uses and which ones do not exist (works on the live project, so manual edits count)
    async assets() {
      const ix = searchIndex(), films = api.S.film.all();
      return scriptAssets(ix, { scenes: films.map((p) => ({ cast: p.objects.filter((o) => o.avatar).map((o) => ({ avatar: o.avatar })), props: p.objects.filter((o) => o.glb).map((o) => ({ glb: o.glb })), audio: (p.audio || []).filter((a) => a.id).map((a) => ({ id: a.id })) })) });
    },
    // saved custom assets (library.js)
    async asset({ op, name, kind, data, note, changes, pack }) {
      if (op === 'list') return { assets: listAssets() };
      if (op === 'get') { const a = getAsset(name); if (!a) throw new Error('no asset named "' + name + '"'); return { name, ...a }; }
      if (op === 'save') return saveAsset(name, kind, data, note);
      if (op === 'edit') return editAsset(name, changes || {}, note);
      if (op === 'delete') return deleteAsset(name);
      if (op === 'export') return exportAssets();
      if (op === 'import') return importAssets(pack);
      throw new Error('unknown asset action ' + op);
    },
    // voices made by the server (ElevenLabs) are kept in this browser
    async voice_missing({ lines }) { const out = []; for (const l of lines) if (!(await hasVoice(skey({ voice: 'elevenlabs', voiceName: l.voiceName, text: l.text })))) out.push(l); return { missing: out }; },
    async voice_put({ voiceName, text, audio, alignment }) { return { seconds: +(await addVoice(skey({ voice: 'elevenlabs', voiceName, text }), audio, alignment)).toFixed(2) }; },
    // named film snapshots kept in this browser (localStorage), so they survive reloads and sessions
    async project_store({ op, name, to }) {
      const KEY = 'toon.proj.', ok = (n) => /^[\w][\w .\-]{0,59}$/.test(n || '');
      const read = (n) => { const r = localStorage.getItem(KEY + n); return r ? JSON.parse(r) : null; };
      const meta = (n, r) => ({ name: n, saved: r.saved, scenes: r.data.scenes.length, duration: +r.data.scenes.reduce((a, p) => a + p.duration, 0).toFixed(2), kb: Math.round(JSON.stringify(r).length / 1024) });
      const write = (n, data) => { const rec = { saved: new Date().toISOString(), data }; try { localStorage.setItem(KEY + n, JSON.stringify(rec)); } catch (e) { throw new Error('This browser has no room left to store the project (' + e.message + '). Delete an old project first.'); } return meta(n, rec); };
      if (op === 'list') { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(KEY)) { try { out.push(meta(k.slice(KEY.length), JSON.parse(localStorage.getItem(k)))); } catch (e) { /* skip a damaged entry */ } } } return { projects: out.sort((a, b) => (a.saved < b.saved ? 1 : -1)) }; }
      if (!ok(name)) throw new Error('Give the project a name of letters, numbers, spaces, dots, dashes or underscores (max 60).');
      if (op === 'save') return { saved: write(name, api.snapshotFilm()) };
      const r = read(name); if (!r) throw new Error('No saved project named "' + name + '" in this browser. Use action list to see the saved names.');
      if (op === 'load') { const o = api.openProjectData(JSON.parse(JSON.stringify(r.data)), name); return { loaded: { ...meta(name, r), title: o.name } }; }
      if (op === 'delete') { localStorage.removeItem(KEY + name); return { deleted: name }; }
      if (op === 'duplicate') { if (!ok(to)) throw new Error('Give the copy a valid name ("to").'); if (read(to)) throw new Error('A project named "' + to + '" already exists; delete it first or pick another name.'); return { duplicated: write(to, r.data), from: name }; }
      throw new Error('unknown project_store op ' + op);
    },
    async validate({ scene = 'current', step }) {       // production QC: read-only inspection of the built scene(s)
      const f = api.S.film, home = api.S.sceneIdx, total = f.all().length;                  // (film.total() is the total DURATION, not the scene count)
      const targets = scene === 'all' ? Array.from({ length: total }, (_, i) => i) : scene === 'current' ? [home] : [Math.max(0, Math.min(total - 1, +scene || 0))];
      const issues = [];
      for (const i of targets) {
        if (i !== api.S.sceneIdx) { await budget(f.go(i), 30000); await settle(15000); }
        issues.push(...validateScene({ ...api, kit }, { step }));
        for (const c of (await clipCheck(api, { budgetMs: 25000 })).list) issues.push({ severity: 'error', code: 'CLIPPING', scene: api.S.project.name, t: c.a, object: c.who, message: clipLine(c) + '.', fix: 'Move the path, actor, prop or camera-independent staging so the two never cross, then validate again.' });
      }
      if (api.S.sceneIdx !== home) { await budget(f.go(home), 30000); await settle(15000); }
      return { scenes: targets.length, ...summarize(issues) };
    },
    async scenes({ action, index }) {
      const f = api.S.film, idx = api.S.sceneIdx;
      const keep = api.S.lastScript && !api.sourceEdited() ? JSON.parse(JSON.stringify(api.S.lastScript)) : null;
      // the scene switches at once; only its voices may still be preparing, so never wait on them for long
      let r;
      if (action === 'select') r = await budget(f.go(index || 0), 30000);
      else if (action === 'add') r = await budget(f.add(), 30000);
      else if (action === 'duplicate') r = await budget(f.dup(), 30000);
      else if (action === 'remove') r = await budget(f.remove(index == null ? api.S.sceneIdx : index), 30000);
      if (keep && action !== 'select' && action !== 'list') {       // mirror the change in the script so it stays patchable and "not hand-edited"
        let film = keep;
        if (!Array.isArray(film.scenes)) { const { fps, width, height, ...one } = film; film = { name: one.name, fps, width, height, scenes: [one] }; }
        const cur = film.scenes[idx];
        if (action === 'add') film.scenes.splice(idx + 1, 0, { name: api.S.project.name, set: api.S.project.set, cast: [], props: [], audio: [], timeline: [], camera: [] });
        else if (action === 'duplicate' && cur) film.scenes.splice(idx + 1, 0, { ...JSON.parse(JSON.stringify(cur)), name: api.S.project.name });
        else if (action === 'remove' && film.scenes.length > 1) film.scenes.splice(index == null ? idx : index, 1);
        api.setSource(film);
      }
      await settle(15000);
      return { scenes: f.list(), total: f.total(), voices: voices(), note: r === 'timeout' ? 'Scene switched; its voices are still preparing in the background.' : undefined };
    },
    async control({ action, t }) {
      if (action === 'seek') api.seek(t || 0); else if (action === 'play' && !api.S.playing) api.togglePlay(); else if (action === 'pause' && api.S.playing) api.togglePlay();
      return { time: api.S.t, playing: !!api.S.playing };
    },
    // ---- exports run as jobs: start returns at once, progress is reported, status/cancel can be called any time
    async export_start({ kind }) {
      if (api.S.exporting) throw new Error('An export is already running' + (job && job.state === 'running' ? ` (job ${job.id}, ${Math.round(job.frac * 100)}%)` : '') + '. Check its status or cancel it first.');
      if (kind === 'webm' && document.hidden) throw new Error('The ToonStudio tab is hidden. WebM records in real time and needs the tab visible. Use mp4, or ask the user to bring the tab to the front.');
      const id = 'x' + Date.now().toString(36), ac = new AbortController();
      job = { id, kind, state: 'running', frac: 0, msg: 'starting', started: Date.now(), ac };
      emitJob(true);
      api.doExport(kind, { ac, progress: (f, m) => { job.frac = f; job.msg = m; emitJob(); } })
        .then((r) => { job.state = 'done'; job.frac = 1; job.msg = kind === 'still' ? 'saved to Downloads' : 'finished: the file is in the Downloads folder'; job.result = r; emitJob(true); })
        .catch((e) => { job.state = e && e.message === 'cancelled' ? 'cancelled' : 'error'; job.msg = (e && e.message) || String(e); if (job.state === 'cancelled') job.msg = ac.byUser ? 'the Cancel button was pressed in the ToonStudio tab' : 'cancelled by an export cancel command'; emitJob(true); });
      await sleep(400);
      return jobInfo();
    },
    async export_status() { return jobInfo(); },
    async export_cancel() { const was = await cancelAny(); if (job && was) { job.state = 'cancelled'; job.msg = 'cancelled'; emitJob(true); } return { cancelled: was, ...jobInfo() }; },
  };
  H.export = H.export_start;       // older servers


  // ---- network resilience (v7): HTTP long-poll fallback for networks that block WebSockets, heartbeat, wake lock
  class PollSock {                                   // looks like a WebSocket, talks plain HTTPS (works where wss:// is filtered)
    constructor(host, key) { this.page = PAGE; this.base = `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}/poll/`; this.key = encodeURIComponent(key); this.readyState = 0; this.open(); }
    url(op) { return `${this.base}${op}?page=${this.page}&key=${this.key}${this.sid ? '&sid=' + this.sid : ''}`; }
    async open() {
      try {
        const r = await fetch(this.url('open'), { method: 'POST' }); if (!r.ok) throw new Error('http ' + r.status);
        this.sid = (await r.json()).sid; this.readyState = 1; this.onopen && this.onopen(); this.loop();
      } catch (e) { this.end(1006); }
    }
    async loop() {
      let bad = 0;
      while (this.readyState === 1) {
        try {
          const r = await fetch(this.url('get'), { cache: 'no-store' }); if (!r.ok) throw new Error('http ' + r.status);
          const j = await r.json(); bad = 0;
          for (const m of j.msgs || []) if (this.readyState === 1 && this.onmessage) this.onmessage({ data: m });
          if (j.closed) return this.end(j.closed);
        } catch (e) { if (++bad > 3) return this.end(1006); await sleep(1500); }
      }
    }
    send(t) { fetch(this.url('post'), { method: 'POST', body: t }).catch(() => {}); }
    close() { if (this.readyState === 1) fetch(this.url('post') + '&bye=1', { method: 'POST', body: '{}' }).catch(() => {}); this.end(1000); }
    end(code) { if (this.readyState === 3) return; this.readyState = 3; this.onclose && this.onclose({ code }); }
  }
  let lastRx = 0, beat = null, wake = null, claudeAt = 0, opened = false;
  const usePoll = () => { try { return localStorage.getItem('toon.livePoll') === '1'; } catch (e) { return false; } };
  const setPoll = (v) => { try { localStorage.setItem('toon.livePoll', v ? '1' : '0'); } catch (e) { /* ignore */ } };
  async function keepAwake() {
    try { if (want && 'wakeLock' in navigator && !document.hidden && !(wake && !wake.released)) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { /* not allowed: fine */ }
  }
  function startBeat() {                              // a Worker timer is not throttled like a page timer in a background tab
    if (beat) return;
    let last = Date.now();
    const tick = () => {
      const gap = Date.now() - last; last = Date.now();
      if (!ws || ws.readyState !== 1) return; send({ event: 'ping' });
      if (gap > 20000) { lastRx = Date.now(); return; }        // the page itself was frozen (heavy render, sleeping laptop): the link is not dead, give it a chance
      if (Date.now() - lastRx > 45000) { try { ws.close(); } catch (e) { /* ignore */ } } };
    try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(1),10000)'], { type: 'text/javascript' }))); w.onmessage = tick; beat = w; }
    catch (e) { beat = setInterval(tick, 10000); }
  }
  const wake2 = () => { if (!want) return; keepAwake(); if (!ws) { clearTimeout(retry); connect(); } else if (Date.now() - lastRx > 35000) { try { ws.close(); } catch (e) { /* ignore */ } } };

  function connect() {
    if (ws) return;
    label('Live: connecting…', false);
    let sock; opened = false;
    const wsUrl = cloud ? `${/^(localhost|127\.)/.test(cloud) ? 'ws' : 'wss'}://${cloud}/relay?key=${encodeURIComponent(token)}&page=${PAGE}` : `ws://127.0.0.1:${port}/?page=${PAGE}${token ? '&token=' + encodeURIComponent(token) : ''}`;
    try { sock = cloud && (usePoll() || (fails >= 2 && !everOpen)) ? new PollSock(cloud, token) : new WebSocket(wsUrl); } catch (e) { label('Live link', false); return; }
    if (cloud && !(sock instanceof PollSock)) setTimeout(() => { if (ws === sock && sock.readyState === 0) { try { sock.close(); } catch (e) { /* ignore */ } } }, 9000);   // a filtered network never answers
    ws = sock;
    sock.onopen = () => { opened = true; everOpen = true; if (cloud) setPoll(sock instanceof PollSock); lastRx = Date.now(); label('Live: relay up…', true); startBeat(); keepAwake(); };
    sock.onmessage = async (ev) => {
      lastRx = Date.now();
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.pong) return;
      if (m.hello) {
        fails = 0; label('Live: ready, waiting for Claude', true); api.toast('Live link connected. Claude can now build scenes here.', 2500);
        while (outbox.length && ws === sock) sock.send(outbox.shift());
        send({ event: 'sync', script: api.S.lastScript || null, edited: api.sourceEdited(), scenes: api.S.film.list(), name: api.S.project.name, voices: voices(), export: jobInfo() });
        return;
      }
      if (!m.id) return;
      window.dispatchEvent(new CustomEvent('vint:cmd', { detail: m }));      // the progress bar in vint.html
      claudeAt = Date.now(); label('Live: Claude linked', true);
      try { const fn = H[m.cmd]; if (!fn) throw new Error('unknown command ' + m.cmd); if (api.S.exporting && ['load', 'shot', 'review', 'scenes', 'control'].includes(m.cmd)) throw new Error('An export is running in ToonStudio. Wait for it to finish (toonstudio_status) or cancel it with toonstudio_export action cancel.');
        const result = await fn(m); reply({ id: m.id, result }); }
      catch (e) { reply({ id: m.id, error: e.message || String(e) }); }
    };
    sock.onclose = (ev) => {
      if (ws && ws !== sock) return;      // an old socket of ours closing late
      ws = null;
      if (ev && ev.code === 4000) {         // another page took the link: stay quiet instead of fighting for it
        want = false; try { localStorage.setItem('toon.live', '0'); } catch (e) { /* ignore */ }
        label('Live: another tab took over', false); api.toast('Another ToonStudio tab took over the Live link. Click "Live link" here to take it back.', 6000); return;
      }
      fails++;
      if (cloud && !opened && sock instanceof PollSock === false && fails >= 2) setPoll(true);   // wss never worked here: switch to plain HTTPS
      label(want ? (fails > 2 ? 'Live: reconnecting (network)…' : 'Live: reconnecting…') : 'Live link', false);
      if (want) retry = setTimeout(connect, Math.min(15000, 2500 * 1.5 ** Math.min(fails, 6)));
    };
    sock.onerror = () => { /* onclose follows */ };
  }
  function stop() { want = false; clearTimeout(retry); if (ws) ws.close(); ws = null; label('Live link', false); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake2(); });
  window.addEventListener('online', wake2); window.addEventListener('focus', wake2); window.addEventListener('pageshow', wake2);
  btn.onclick = (ev) => {
    if (want) { stop(); try { localStorage.setItem('toon.live', '0'); } catch (e) { /* ignore */ } return; }
    if (!ev.shiftKey && configured && (!cloud || token)) { want = true; fails = 0; try { localStorage.setItem('toon.live', '1'); } catch (e) { /* ignore */ } connect(); return; }   // remembered settings (Shift+click to change them)
    const hosted = /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname);
    const p = prompt('Where is the relay?\n- On this computer: a port number (default 8787)\n- In the cloud: its address, like my-toonstudio.onrender.com' + (hosted ? '\n\n(Leave blank to use ' + location.host + ')' : ''), cloud || (hosted ? '' : String(port)));
    if (p === null) return;
    const v = p.trim().replace(/^(https?|wss?):\/\//, '').replace(/\/.*$/, '');
    if (/^\d+$/.test(v) || (!v && !hosted)) { cloud = ''; port = +v || 8787; }
    else { cloud = v || location.host; const k = prompt('Secret key (the same one you set as TOONSTUDIO_SECRET on the server):', token); if (!k) return; token = k.trim(); }
    want = true; fails = 0; configured = true;
    try { localStorage.setItem('toon.livePort', String(port)); localStorage.setItem('toon.liveCloud', cloud); localStorage.setItem('toon.liveToken', token); localStorage.setItem('toon.live', '1'); } catch (e) { /* ignore */ }
    connect();
  };
  if (want) connect();
}

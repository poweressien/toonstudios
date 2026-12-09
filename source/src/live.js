// Live link: lets Claude (through the ToonStudio Live MCP server on this computer) drive this page.
import { kit } from './kit.js';
import { drawCaptions } from './overlay.js';

export function initLive(api) {
  const btn = document.getElementById('btnLive');
  let ws = null, want = false, retry = null, port = 8787, token = '', cloud = '';
  try { port = +(localStorage.getItem('toon.livePort') || 8787); token = localStorage.getItem('toon.liveToken') || ''; cloud = localStorage.getItem('toon.liveCloud') || ''; want = localStorage.getItem('toon.live') === '1'; } catch (e) { /* storage blocked */ }
  const label = (t, on) => { btn.textContent = t; btn.classList.toggle('primary', !!on); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function settle() {                       // wait for models, wardrobe repaint and voices to finish
    for (let i = 0; i < 3; i++) { await Promise.allSettled([...kit.gltf.values()]); await sleep(i ? 150 : 700); }
    try { await api.stage.ensurePhysics(api.S.project); } catch (e) { /* reported as warning */ }
    api.frame();
  }
  const objects = () => api.S.project.objects.map((o) => ({ id: o.id, kind: o.kind, avatar: o.avatar, glb: o.glb }));
  const warnings = (w = []) => [...w, ...(api.stage.warnings || [])].filter((x, i, a) => a.indexOf(x) === i);

  const H = {
    async state() {
      const p = api.S.project;
      return { kit: kit.status, kitLoaded: kit.ready(), project: p.name, scenes: api.S.film.list(), duration: p.duration, fps: p.fps, size: [p.width, p.height], time: api.S.t, playing: !!api.S.playing, objects: objects(), warnings: warnings(), people: kit.ready() ? kit.catalog.avatars.length : 0 };
    },
    async brief() { return { text: api.realBrief() }; },
    async catalog({ kind, filter }) {
      if (!kit.ready()) throw new Error('Asset kit is not loaded in ToonStudio. Ask the user to press "Load asset kit..." and pick the kit folder.');
      const c = kit.catalog, f = (filter || '').toLowerCase(), hit = (...s) => !f || s.join(' ').toLowerCase().includes(f);
      if (kind === 'people') return c.avatars.filter((a) => hit(a.id, a.name, a.appearance, a.gender)).map((a) => ({ id: a.id, appearance: a.appearance, gender: a.gender, wardrobe: a.wardrobe !== false }));
      if (kind === 'clips') { const names = [...new Set(c.animations.m.clips.concat(c.animations.f.clips).map((x) => x.name))]; return names.filter((n) => hit(n)); }
      if (kind === 'props') return c.props.filter((p) => hit(p.id, p.kind, p.style)).map((p) => ({ id: p.id, kind: p.kind, style: p.style, note: p.note }));
      const k = kind === 'sfx' ? 'sfx' : 'music';
      return c.audio.filter((a) => a.kind === k && hit(a.id, a.mood, a.tag)).map((a) => ({ id: a.id, dur: a.dur, mood: a.mood, loop: a.loop }));
    },
    async load({ script }) {
      const r = await api.liveLoad(script);
      await settle();
      return { name: api.S.project.name, duration: api.S.project.duration, objects: objects(), scenes: api.S.film.list(), warnings: warnings(r.warnings) };
    },
    async shot({ t, width }) {
      api.seek(t, true); await settle(); api.seek(t, true);
      const src = api.stage.renderer.domElement, w = Math.min(width || 960, src.width), h = Math.round((src.height * w) / src.width);
      const c = document.createElement('canvas'); c.width = w; c.height = h; { const cx = c.getContext('2d'); cx.drawImage(src, 0, 0, w, h); drawCaptions(cx, w, h, api.S.project, t); }
      return { mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.86).split(',')[1] };
    },
    async scenes({ action, index }) {
      const f = api.S.film;
      if (action === 'select') await f.go(index || 0);
      else if (action === 'add') await f.add();
      else if (action === 'duplicate') await f.dup();
      else if (action === 'remove') await f.remove(index == null ? api.S.sceneIdx : index);
      await settle();
      return { scenes: f.list(), total: f.total() };
    },
    async control({ action, t }) {
      if (action === 'seek') api.seek(t || 0); else if (action === 'play' && !api.S.playing) api.togglePlay(); else if (action === 'pause' && api.S.playing) api.togglePlay();
      return { time: api.S.t, playing: !!api.S.playing };
    },
    async export({ kind }) {
      if (document.hidden) throw new Error('The ToonStudio tab is hidden. Ask the user to bring it to the front (video export needs the tab visible).');
      await api.doExport(kind);
      return { done: true, note: kind === 'still' ? 'Still saved to downloads.' : 'Export finished. The file is in the user\'s downloads folder.' };
    },
  };

  function connect() {
    if (ws) return;
    label('Live: connecting…', false);
    let sock;
    try { sock = new WebSocket(cloud ? `${/^(localhost|127\.)/.test(cloud) ? 'ws' : 'wss'}://${cloud}/relay?key=${encodeURIComponent(token)}` : `ws://127.0.0.1:${port}/${token ? '?token=' + encodeURIComponent(token) : ''}`); } catch (e) { label('Live link', false); return; }
    ws = sock;
    sock.onopen = () => label('Live: Claude can connect', true);
    sock.onmessage = async (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.hello) { label('Live: connected', true); api.toast('Live link connected. Claude can now build scenes here.', 2500); return; }
      if (!m.id) return;
      try { const fn = H[m.cmd]; if (!fn) throw new Error('unknown command ' + m.cmd); const result = await fn(m); sock.send(JSON.stringify({ id: m.id, result })); }
      catch (e) { sock.send(JSON.stringify({ id: m.id, error: e.message || String(e) })); }
    };
    sock.onclose = () => { ws = null; label(want ? 'Live: waiting for Claude…' : 'Live link', false); if (want) retry = setTimeout(connect, 2500); };
    sock.onerror = () => { /* onclose follows */ };
  }
  function stop() { want = false; clearTimeout(retry); if (ws) ws.close(); ws = null; label('Live link', false); }
  btn.onclick = () => {
    if (want) { stop(); try { localStorage.setItem('toon.live', '0'); } catch (e) { /* ignore */ } return; }
    const hosted = /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname);
    const p = prompt('Where is the relay?\n- On this computer: a port number (default 8787)\n- In the cloud: its address, like my-toonstudio.onrender.com' + (hosted ? '\n\n(Leave blank to use ' + location.host + ')' : ''), cloud || (hosted ? '' : String(port)));
    if (p === null) return;
    const v = p.trim().replace(/^(https?|wss?):\/\//, '').replace(/\/.*$/, '');
    if (/^\d+$/.test(v) || (!v && !hosted)) { cloud = ''; port = +v || 8787; }
    else { cloud = v || location.host; const k = prompt('Secret key (the same one you set as TOONSTUDIO_SECRET on the server):', token); if (!k) return; token = k.trim(); }
    want = true;
    try { localStorage.setItem('toon.livePort', String(port)); localStorage.setItem('toon.liveCloud', cloud); localStorage.setItem('toon.liveToken', token); localStorage.setItem('toon.live', '1'); } catch (e) { /* ignore */ }
    connect();
  };
  if (want) connect();
}

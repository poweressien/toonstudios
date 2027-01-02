import { blurOf } from './lively.js';
import { seekExact } from './video.js';
// Film = several scenes (each one a normal ToonStudio project) played back to back and exported as ONE video.
// S.project is always the scene being edited; S.scenes[S.sceneIdx] points at it.
import { exportMP4, frameTime } from './exporter.js';
import { kit } from './kit.js';
import { newProject } from './model.js';
import { drawCaptions, drawScreenFx, activeCaptions, applyLook, hasLookFx } from './overlay.js';

export function initFilm(api) {
  const { S, stage } = api;
  const $ = (s) => document.querySelector(s);
  S.scenes = [S.project]; S.sceneIdx = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const commit = () => { S.scenes[S.sceneIdx] = S.project; };
  const film = {
    commit,
    all() { commit(); return S.scenes; },
    total() { return film.all().reduce((a, p) => a + p.duration, 0); },
    reset(p) { S.scenes = [p]; S.sceneIdx = 0; render(); },
    async go(i) {
      commit(); i = Math.max(0, Math.min(S.scenes.length - 1, i));
      S.sceneIdx = i; S.project = S.scenes[i]; S.selected = null; S.t = 0; S.playing = false; S.history.length = 0;
      api.stopAudio(); api.afterProjectChange(true); render(); api.prepareVoices(false);   // not awaited: a voice download must not block scene switching
    },
    async add(p, at) {
      commit(); const cur = S.project;
      const np = p || Object.assign(newProject(cur.set), { fps: cur.fps, width: cur.width, height: cur.height, twos: cur.twos, name: 'Scene ' + (S.scenes.length + 1) });
      const idx = at == null ? S.sceneIdx + 1 : at; S.scenes.splice(idx, 0, np); await film.go(idx); return idx;
    },
    async dup() { commit(); const c = JSON.parse(JSON.stringify(S.project)); c.name = (c.name || 'Scene') + ' copy'; return film.add(c); },
    async remove(i = S.sceneIdx) {
      if (S.scenes.length < 2 || !Number.isInteger(i) || i < 0 || i >= S.scenes.length) return false;
      commit(); const cur = S.sceneIdx; S.scenes.splice(i, 1);
      // re-point the editor BEFORE go(): go() commits S.project into S.scenes[S.sceneIdx]
      const next = i < cur ? cur - 1 : Math.min(cur, S.scenes.length - 1);
      S.sceneIdx = next; S.project = S.scenes[next];
      await film.go(next); return true;
    },
    async move(dir) {
      commit(); const i = S.sceneIdx, j = i + dir; if (j < 0 || j >= S.scenes.length) return;
      [S.scenes[i], S.scenes[j]] = [S.scenes[j], S.scenes[i]]; S.sceneIdx = j; render();
    },
    list() { commit(); return S.scenes.map((p, i) => ({ index: i, name: p.name, duration: p.duration, set: p.set, objects: p.objects.length, current: i === S.sceneIdx })); },
    // whole film as one MP4 (all scenes in the page's current size/fps = first scene's)
    async exportMp4(prog, signal) {
      const scenes = film.all(), first = scenes[0], fps = first.fps, W = first.width, H = first.height;
      const outP = { ...first, name: scenes.length > 1 ? (first.name || 'film') + '_film' : first.name, width: W, height: H, fps, duration: film.total() };
      const frames = scenes.map((p) => Math.max(1, Math.round(p.duration * fps)));
      const total = frames.reduce((a, b) => a + b, 0);
      // sound: one buffer per scene, laid end to end
      const sr0 = 44100; let parts = [], sr = sr0;
      for (const [i, p] of scenes.entries()) {
        prog(0, `Preparing scene ${i + 1}/${scenes.length}…`);
        stage.rebuild(p); stage.setSize(W, H); await api.prepareAll(p, (m) => prog(0, m));
        const b = await api.mixToBuffer(p); parts.push(b || null); if (b) sr = b.sampleRate;
      }
      let buffer = null;
      if (parts.some(Boolean)) {
        const len = frames.reduce((a, f) => a + Math.round((f / fps) * sr), 0);
        const L = new Float32Array(len), R = new Float32Array(len); let off = 0;
        parts.forEach((b, i) => {
          const n = Math.round((frames[i] / fps) * sr);
          if (b) { const l = b.getChannelData(0), r = b.numberOfChannels > 1 ? b.getChannelData(1) : l; const m = Math.min(n, b.length); L.set(l.subarray(0, m), off); R.set(r.subarray(0, m), off); }
          off += n;
        });
        buffer = { sampleRate: sr, length: len, numberOfChannels: 2, getChannelData: (c) => (c ? R : L) };
      }
      let cur = -1, start = 0; const starts = []; frames.reduce((a, f) => (starts.push(a), a + f), 0);
      const comp = document.createElement('canvas'); comp.width = W; comp.height = H; const cx = comp.getContext('2d');
      const draw = async (i) => {
        let s = starts.length - 1; while (starts[s] > i) s--;
        const p = scenes[s], f = i - starts[s], cine = p.quality === 'cinema', ss = cine ? 2 : 1, nb = blurOf(p) > 0 ? Math.min(8, Math.max(2, Math.round(blurOf(p) * 8))) : cine ? 4 : 1;
        if (s !== cur) { cur = s; stage.rebuild(p); stage.setSize(W * ss, H * ss); await Promise.allSettled([...kit.gltf.values()]); await sleep(120); await stage.ensurePhysics(p); }
        const t = frameTime(p, f); await seekExact(p, t);
        const fade = p.fade; let a = 0;
        if (fade) { const tin = fade[0] || 0, tout = fade[1] || 0, d = frames[s] / fps, tt = f / fps; if (tin && tt < tin) a = 1 - tt / tin; if (tout && tt > d - tout) a = Math.max(a, (tt - (d - tout)) / tout); }
        const post = a > 0.003 || activeCaptions(p, t).length || hasLookFx(p) || ss > 1 || nb > 1;
        if (!post) { stage.render(p, t, { gizmos: false }); return stage.canvas; }
        const shutter = (p.shutter ?? 0.5) / fps;           // 180 degree shutter: sub-frames averaged = motion blur
        for (let k = 0; k < nb; k++) { stage.render(p, nb > 1 ? Math.max(0, t + (k / (nb - 1) - 0.5) * shutter) : t, { gizmos: false }); cx.globalAlpha = 1 / (k + 1); cx.drawImage(stage.canvas, 0, 0, W, H); }
        cx.globalAlpha = 1;
        applyLook(cx, W, H, p); drawScreenFx(cx, W, H, p, t); drawCaptions(cx, W, H, p, t); if (a > 0.003) { cx.fillStyle = `rgba(0,0,0,${Math.min(1, a)})`; cx.fillRect(0, 0, W, H); }
        return comp;
      };
      const hold = document.createElement('canvas'), mix = document.createElement('canvas'); hold.width = mix.width = W; hold.height = mix.height = H;
      const blend = async (i) => {
        const src = await draw(i); let s = starts.length - 1; while (starts[s] > i) s--;
        const n = s && scenes[s].transition ? Math.round(scenes[s].transition * fps) : 0, f = i - starts[s];
        let out = src;
        if (f < n) { const m = mix.getContext('2d'); m.globalAlpha = 1; m.drawImage(src, 0, 0, W, H); m.globalAlpha = 1 - (f + 1) / (n + 1); m.drawImage(hold, 0, 0); out = mix; }
        if (i + 1 === starts[s + 1]) hold.getContext('2d').drawImage(src, 0, 0, W, H);      // last frame, kept for the next crossfade
        return out;
      };
      try { return await exportMP4(stage, outP, prog, signal, { buffer }, { total, draw: blend }); }
      finally { await film.go(S.sceneIdx); }
    },
  };
  // ---- UI (left panel)
  function render() {
    const sel = $('#sceneSel'); if (!sel) return; commit();
    sel.innerHTML = S.scenes.map((p, i) => `<option value="${i}">${i + 1}. ${(p.name || 'Scene').replace(/</g, '&lt;')} (${p.duration}s)</option>`).join('');
    sel.value = String(S.sceneIdx);
    $('#sceneInfo').textContent = S.scenes.length > 1 ? `${S.scenes.length} scenes, ${film.total().toFixed(1)} s total. Export the whole film as one MP4.` : 'One scene. Add more to make a film.';
  }
  $('#sceneSel').onchange = (e) => film.go(+e.target.value);
  $('#scAdd').onclick = () => film.add();
  $('#scDup').onclick = () => film.dup();
  $('#scDel').onclick = () => { if (S.scenes.length > 1 && confirm('Delete this scene?')) film.remove(); };
  $('#scUp').onclick = () => film.move(-1);
  $('#scDn').onclick = () => film.move(1);
  film.render = render; render();
  return film;
}

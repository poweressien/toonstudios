import { screenTime } from './timewarp.js';
// Speech, lip-sync and sound for realistic actors.
//  - Lip-sync: text -> viseme sequence, shaped by the loudness of real audio when we have it.
//  - Voices: "browser" (speechSynthesis, live preview only), "kokoro" (neural, runs in your browser, can be exported),
//            "file" (any WAV/MP3/OGG, e.g. generated with YarnGPT / recorded / from the kit's dialogue folder).
//  - Audio engine: plays speech + music/sfx during playback, and mixes them to a WAV for export.
import { kit } from './kit.js';
import { synth } from './eleven.js';
import { workerTTS } from './ttsworker.js';

// ---------------------------------------------------------------- lip-sync
const VOWEL = { a: 'aa', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I' };
const CONS = {
  p: 'PP', b: 'PP', m: 'PP', f: 'FF', v: 'FF', d: 'DD', t: 'DD', n: 'nn', l: 'nn', k: 'kk', g: 'kk', c: 'kk', q: 'kk',
  s: 'SS', z: 'SS', j: 'CH', r: 'RR', h: 'aa', w: 'U', x: 'SS',
};

// -> [{v: viseme name, d: relative duration}]
export function visemeSeq(text) {
  const s = (text || '').toLowerCase(), out = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i], two = s.slice(i, i + 2), at = i, had = out.length;
    if (two === 'th') { out.push({ v: 'TH', d: 0.8 }); i++; }
    else if (two === 'ch' || two === 'sh') { out.push({ v: 'CH', d: 0.9 }); i++; }
    else if (two === 'ng') { out.push({ v: 'kk', d: 0.7 }); i++; }
    else if (two === 'oo') { out.push({ v: 'U', d: 1.6 }); i++; }
    else if (two === 'ee') { out.push({ v: 'I', d: 1.6 }); i++; }
    else if (VOWEL[c]) out.push({ v: VOWEL[c], d: 1.5 });
    else if (CONS[c]) out.push({ v: CONS[c], d: 0.7 });
    else if (c === ' ') out.push({ v: 'sil', d: 0.5 });
    else if (/[.,;:!?—-]/.test(c)) out.push({ v: 'sil', d: 1.4 });
    if (out.length > had) { out[had].i = at; out[had].j = i; }
  }
  const tot = out.reduce((a, b) => a + b.d, 0) || 1;
  let acc = 0;
  for (const o of out) { o.a = acc / tot; acc += o.d; o.b = acc / tot; }
  return out;
}

export const estDur = (text) => Math.max(0.6, ((text || '').trim().split(/\s+/).length) * 0.4 + 0.2);

// mouth shapes timed from real per-character timestamps (ElevenLabs)
export function alignedSeq(al, dur) {
  if (!al || !al.characters || !dur) return null;
  const st = al.character_start_times_seconds, en = al.character_end_times_seconds;
  return visemeSeq(al.characters.map((c) => c[0] || ' ').join('')).map((o) => ({ v: o.v, a: st[o.i] / dur, b: en[o.j] / dur }));
}

// ---------------------------------------------------------------- saved voice files (survive a page reload)
const store = (mode, fn) => new Promise((res) => {
  try {
    const r = indexedDB.open('toonstudio.voices', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('v');
    r.onerror = () => res(null);
    r.onsuccess = () => { const tx = r.result.transaction('v', mode), q = fn(tx.objectStore('v')); tx.oncomplete = () => { r.result.close(); res(q.result ?? null); }; tx.onerror = tx.onabort = () => { r.result.close(); res(null); }; };
  } catch (e) { res(null); }
});
const savedVoice = (k) => store('readonly', (s) => s.get(k));
export const hasVoice = async (k) => cache.has(k) || !!(await savedVoice(k));
async function useVoice(k, rec) {
  const b = await decodeBytes(rec.bytes);
  cache.set(k, { buffer: b, env: envelope(b), dur: b.duration, seq: alignedSeq(rec.alignment, b.duration) });
  return b.duration;
}
export async function addVoice(k, base64, alignment) {
  const bin = atob(base64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const rec = { bytes: u.buffer, alignment };
  await store('readwrite', (s) => s.put(rec, k));
  return useVoice(k, rec);
}

// ---------------------------------------------------------------- caches
export const cache = new Map();      // key -> { buffer: AudioBuffer, env: Float32Array, dur }
export const userAudio = new Map();  // file name -> ArrayBuffer (imported by the user this session)
const seqCache = new Map();
const seqOf = (text) => { let s = seqCache.get(text); if (!s) { s = visemeSeq(text); seqCache.set(text, s); } return s; };

export const skey = (e) => (e.file ? 'file:' + e.file : `${e.voice || 'browser'}|${e.voiceName || ''}|${e.text}`);
export const entryDur = (e) => {
  if (e.dur) return e.dur;
  const c = cache.get(skey(e));
  return c ? c.dur : estDur(e.text);
};

function envelope(buffer) {
  const ch = buffer.getChannelData(0), hop = Math.floor(buffer.sampleRate / 50), n = Math.ceil(ch.length / hop);
  const env = new Float32Array(n);
  let mx = 1e-6;
  for (let i = 0; i < n; i++) {
    let s = 0; const a = i * hop, b = Math.min(ch.length, a + hop);
    for (let j = a; j < b; j++) s += ch[j] * ch[j];
    env[i] = Math.sqrt(s / Math.max(1, b - a)); if (env[i] > mx) mx = env[i];
  }
  for (let i = 0; i < n; i++) env[i] = Math.min(1, env[i] / (mx * 0.6));
  return env;
}

// returns the mouth/face state for an actor at time t: { v, w, jaw, mood, moodW }
export function speechState(project, id, t) {
  const list = project.speech && project.speech[id];
  if (!list) return null;
  const now = screenTime(project, t);      // t is action time; a line is spoken at normal speed from the moment it starts on screen
  for (const e of list) {
    const dur = entryDur(e), t = e.t + now - screenTime(project, e.t);
    if (t < e.t || t > e.t + dur + 0.15) continue;
    const u = (t - e.t) / dur;
    const c = cache.get(skey(e));
    let loud = 1;
    if (c) loud = c.env[Math.min(c.env.length - 1, Math.max(0, Math.floor((t - e.t) * 50)))] || 0;
    const mood = e.mood || null, moodW = Math.min(1, (t - e.t + 0.2) / 0.3, (e.t + dur + 0.15 - t) / 0.3);
    if (u > 1) return { v: 'sil', w: 0, jaw: 0, mood, moodW: Math.max(0, moodW) };
    const seq = (c && c.seq) || seqOf(e.text);
    let cur = null;
    for (const s of seq) if (u >= s.a && u < s.b) { cur = s; break; }
    if (!cur || cur.v === 'sil') return { v: 'sil', w: 0, jaw: 0.03 * loud, mood, moodW };
    const k = (u - cur.a) / Math.max(1e-6, cur.b - cur.a);
    const shape = 0.35 + 0.65 * Math.sin(Math.PI * k);
    const w = Math.min(1, shape * loud * (e.energy ?? 1) * 1.05);
    return { v: cur.v, w, jaw: w * (cur.v === 'aa' || cur.v === 'O' ? 0.5 : 0.22), mood, moodW };
  }
  return null;
}

// ---------------------------------------------------------------- audio context + decoding
let ctx = null;
export const audioCtx = () => (ctx || (ctx = new (window.AudioContext || window.webkitAudioContext)()));
const decoded = new Map();
async function decodeBytes(buf) { return audioCtx().decodeAudioData(buf.slice(0)); }
export async function loadKitAudio(path) {
  if (decoded.has(path)) return decoded.get(path);
  const b = await decodeBytes(await kit.bytes(path));
  decoded.set(path, b); return b;
}

export async function importAudioFile(file) {
  const buf = await file.arrayBuffer();
  userAudio.set(file.name, buf);
  await store('readwrite', (s) => s.put({ bytes: buf.slice(0) }, 'file:' + file.name));
  return useVoice('file:' + file.name, { bytes: buf });
}

async function ensureFile(e) {
  const k = skey(e);
  if (cache.has(k)) return;
  if (!userAudio.has(e.file)) { const rec = await savedVoice(k); if (rec) { await useVoice(k, rec); return; } }
  let b;
  if (userAudio.has(e.file)) b = await decodeBytes(userAudio.get(e.file));
  else {
    const path = kit.catalog && (kit.files.size || kit.base !== null) ? 'dialogue/' + e.file : null;
    if (!path) throw new Error(`Audio file "${e.file}" is not loaded - import it or put it in the kit's dialogue folder`);
    b = await decodeBytes(await kit.bytes(path));
  }
  cache.set(k, { buffer: b, env: envelope(b), dur: b.duration });
}

// ---------------------------------------------------------------- voices
export const KOKORO_VOICES = [
  ['af_heart', 'Heart (US woman)'], ['af_bella', 'Bella (US woman)'], ['af_nicole', 'Nicole (US woman)'], ['af_sky', 'Sky (US woman)'],
  ['af_alloy', 'Alloy (US woman)'], ['af_aoede', 'Aoede (US woman)'], ['af_jessica', 'Jessica (US woman)'], ['af_kore', 'Kore (US woman)'],
  ['af_nova', 'Nova (US woman)'], ['af_river', 'River (US woman)'], ['af_sarah', 'Sarah (US woman)'],
  ['am_adam', 'Adam (US man)'], ['am_michael', 'Michael (US man)'], ['am_fenrir', 'Fenrir (US man)'], ['am_puck', 'Puck (US man)'],
  ['am_echo', 'Echo (US man)'], ['am_eric', 'Eric (US man)'], ['am_liam', 'Liam (US man)'], ['am_onyx', 'Onyx (US man)'], ['am_santa', 'Santa (US man, deep)'],
  ['bf_emma', 'Emma (UK woman)'], ['bf_isabella', 'Isabella (UK woman)'], ['bf_alice', 'Alice (UK woman)'], ['bf_lily', 'Lily (UK woman)'],
  ['bm_george', 'George (UK man)'], ['bm_daniel', 'Daniel (UK man)'], ['bm_fable', 'Fable (UK man)'], ['bm_lewis', 'Lewis (UK man)'],
];
let kokoro = null, kokoroLoading = null, kokoroPct = 0, kokoroErr = '';
export function kokoroStatus() { return kokoro ? 'ready' : kokoroLoading ? `loading ${kokoroPct}%` : kokoroErr ? 'failed: ' + kokoroErr : 'not loaded'; }
// The small 8-bit model (about 90 MB, wasm) works on every device and downloads fastest. GPU mode (about 320 MB) is opt-in:
// localStorage.setItem('toon.kokoroGpu','1')
export async function loadKokoro(onMsg) {
  if (kokoro) return kokoro;
  if (kokoroLoading) return kokoroLoading;
  kokoroLoading = (async () => {
    kokoroPct = 0; kokoroErr = '';
    onMsg && onMsg('Downloading the neural voice engine (about 90 MB, once)…');
    // Code: this site's own copy first, then two public mirrors. Model: retried, because a dropped download was the usual failure.
    const web = /^https?:$/.test(location.protocol);
    const urls = [...(web ? [location.origin + '/vendor/kokoro/kokoro.bundle.js'] : []), 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm', 'https://esm.sh/kokoro-js@1.2.1'];
    let gpu = false; try { gpu = !!navigator.gpu && localStorage.getItem('toon.kokoroGpu') === '1'; } catch (e) { /* storage blocked */ }
    const files = {};
    const progress_callback = (p) => {
      if (!p || p.status !== 'progress' || !p.total) return;
      files[p.file] = [p.loaded, p.total];
      let l = 0, t = 0; for (const [a, b] of Object.values(files)) { l += a; t += b; }
      kokoroPct = Math.min(99, Math.round((l / t) * 100));
      onMsg && onMsg(`Downloading voice engine ${kokoroPct}% (${(l / 1048576).toFixed(0)} of ${(t / 1048576).toFixed(0)} MB)`);
    };
    const model = 'onnx-community/Kokoro-82M-v1.0-ONNX';
    const retrying = () => onMsg && onMsg('Voice download failed, trying again…');
    const giveUp = (e) => new Error('the voice model could not be downloaded from huggingface.co after 3 tries (' + e.message + '). Use ElevenLabs or an audio file instead.');
    // Preferred: in a background worker, so the page stays responsive while lines are spoken.
    try {
      kokoro = await workerTTS({ urls, ortBase: web ? location.origin + '/vendor/ort/' : '', gpu, model, onProgress: progress_callback, onRetry: retrying });
    } catch (e) {
      if (!e.noWorker) throw giveUp(e);
      console.warn('Voice worker unavailable, using the page thread:', e.message);
      let mod = null, why = '';
      for (const url of urls) {
        try { mod = await import(/* @vite-ignore */ url); break; } catch (err) { why = `${new URL(url).host}: ${err.message}`; }
      }
      if (!mod) throw new Error('the voice engine code could not be loaded (' + why + ')');
      // The voice engine's WebAssembly (22 MB) is served from this site when it is there (a CDN fetch of it is what fails on some networks).
      try {
        const base = location.origin + '/vendor/ort/', r = await fetch(base + 'ort-wasm-simd-threaded.jsep.wasm', { method: 'HEAD' });
        if (r.ok) { const env = mod.env || (await import(/* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/+esm')).env; env.backends.onnx.wasm.wasmPaths = base; }
      } catch (err) { /* no local copy: the library's CDN default is used */ }
      const get = (useGpu) => mod.KokoroTTS.from_pretrained(model, useGpu ? { dtype: 'fp32', device: 'webgpu', progress_callback } : { dtype: 'q8', device: 'wasm', progress_callback });
      for (let tries = 0; ; tries++) {
        try { kokoro = await get(gpu && tries === 0); break; } catch (err) {
          if (tries >= 2) throw giveUp(err);
          retrying(); await new Promise((r) => setTimeout(r, 2000 * (tries + 1)));
        }
      }
    }
    kokoroPct = 100;
    return kokoro;
  })();
  try { return await kokoroLoading; } catch (e) { kokoroErr = e.message || String(e); throw e; } finally { kokoroLoading = null; }
}

let genChain = Promise.resolve();
const serial = (fn) => { const r = genChain.then(fn, fn); genChain = r.catch(() => {}); return r; };

export async function prepareEntry(e, onMsg) {
  const k = skey(e);
  if (cache.has(k)) return;
  if (e.file) return ensureFile(e);
  if (e.voice === 'elevenlabs') {
    const rec = await savedVoice(k); if (rec) { await useVoice(k, rec); return; }
    let key = ''; try { key = localStorage.getItem('toon.elevenKey') || ''; } catch (err) { /* storage blocked */ }
    if (!key) throw new Error('ElevenLabs voice not made yet: add your key in Say… > ElevenLabs, or set ELEVENLABS_API_KEY on the live server');
    onMsg && onMsg('ElevenLabs: ' + e.text.slice(0, 40));
    const r = await synth(key, { voice: e.voiceName, text: e.text, speed: e.speed });
    await addVoice(k, r.audio, r.alignment); return;
  }
  if (e.voice === 'kokoro') {
    const tts = await loadKokoro(onMsg);
    await serial(async () => {                       // one line at a time: the voice engine cannot run two at once
      if (cache.has(k)) return;
      onMsg && onMsg('Speaking: ' + e.text.slice(0, 40));
      const a = await tts.generate(e.text, { voice: e.voiceName || 'af_heart', speed: e.speed || 1 });
      const buf = audioCtx().createBuffer(1, a.audio.length, a.sampling_rate);
      buf.copyToChannel(a.audio, 0);
      cache.set(k, { buffer: buf, env: envelope(buf), dur: buf.duration });
      if (!tts.inWorker) await new Promise((r) => setTimeout(r, 30));      // let the page breathe between lines
    });
  }
}

export async function prepareAll(project, onMsg, signal) {
  const errs = [];
  for (const id of Object.keys(project.speech || {})) {
    for (const e of project.speech[id]) {
      if (signal && signal.aborted) throw new Error('cancelled');
      try { await prepareEntry(e, onMsg); } catch (err) { errs.push(`${e.text || e.file}: ${err.message}`); }
    }
  }
  return errs;
}

export function browserVoices() {
  try { return (speechSynthesis.getVoices() || []).map((v) => ({ name: v.name, lang: v.lang })); } catch (e) { return []; }
}

// ---------------------------------------------------------------- playback engine
const live = { sources: [], timers: [], token: 0 };
export const pathOf = (a) => a.path || (kit.catalog && (kit.catalog.audio.find((x) => x.id === a.id) || {}).file) || null;

// a looped sound with a length covers a stretch of the action, so it stretches with slow motion
const loopLen = (p, a) => (!a.dur ? 0 : a.loop ? screenTime(p, a.t + a.dur) - screenTime(p, a.t) : a.dur);
export function stopAudio() {
  live.token++;
  for (const s of live.sources) { try { s.stop(); } catch (e) { /* ignore */ } }
  live.sources = [];
  for (const t of live.timers) clearTimeout(t);
  live.timers = [];
  try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
}

function playBuffer(buf, when, offset, vol = 1, loop = false, dur = 0, duck = null, skip = 0, tn = null) {
  const c = audioCtx(), src = c.createBufferSource(), g = c.createGain();
  src.buffer = tn ? pitched(c, buf, tn.pitch) : buf; src.loop = loop; g.gain.value = vol;
  if (duck && !dur) schedule(g.gain, vol, duck.wins, duck.opt, c.currentTime - duck.t);        // music dips under dialogue (opt-in per scene)
  src.connect(g); connect(c, tn, g, c.destination);
  const st = c.currentTime + Math.max(0, when);
  src.start(st, loop ? (Math.max(0, offset) + skip) % buf.duration : Math.max(0, offset) + skip);
  if (dur) { const end = st + Math.max(0.05, dur - Math.max(0, offset)); g.gain.setValueAtTime(vol, Math.max(st, end - 0.12)); g.gain.linearRampToValueAtTime(0, end); src.stop(end + 0.02); }
  live.sources.push(src);
}

// Start every sound that should be heard from time t onward (call when playback starts or restarts).
export async function startAudio(project, t) {
  stopAudio();
  if (ctx && ctx.state === 'suspended') ctx.resume();
  for (const id of Object.keys(project.speech || {})) {
    const o = project.objects.find((x) => x.id === id);
    for (const e of project.speech[id]) {
      const dur = entryDur(e);
      const at = screenTime(project, e.t);
      if (at + dur < t) continue;
      const c = cache.get(skey(e));
      if (c) playBuffer(c.buffer, at - t, t - at, e.volume ?? 1, false, 0, null, 0, e.tune || getTune(project, 'voice', id));
      else if ((e.voice || 'browser') === 'browser' && !e.file && 'speechSynthesis' in window) {
        const delay = Math.max(0, at - t) * 1000;
        live.timers.push(setTimeout(() => {
          const u = new SpeechSynthesisUtterance(e.text);
          const v = speechSynthesis.getVoices().find((x) => x.name === e.voiceName);
          if (v) { u.voice = v; u.lang = v.lang; }
          const tn = e.tune || getTune(project, 'voice', id); if (tn) u.pitch = 2 ** ((tn.pitch || 0) / 12);
          u.rate = e.speed || 1; u.volume = e.volume ?? 1;
          speechSynthesis.speak(u);
        }, delay));
      }
    }
  }
  for (const v of videoAudioEntries(project)) { const at = screenTime(project, v.t); if (at + v.dur >= t) playBuffer(v.buf, at - t, t - at, v.vol, false, 0); }
  const tok = live.token;
  const dk = duckOptions(project), dw = dk ? mergeWindows(windowsOf(project, dk, (e) => { const c = cache.get(skey(e)); return c ? c.buffer.duration : entryDur(e); }, (x) => screenTime(project, x)), dk.attack + dk.release) : null;
  for (const a of [...(project.audio || []), ...(project.autoAudio || [])]) {
    const path = pathOf(a); if (!path) continue;
    const duck = dk && dw.length && isDuckable(path, dk) ? { wins: dw, opt: dk, t } : null;
    const go = (buf) => { const at = screenTime(project, a.t), len = loopLen(project, a); if (tok === live.token && at + (len ? len : a.loop ? 1e9 : buf.duration) >= t) playBuffer(buf, at - t, t - at, a.vol ?? 0.8, !!a.loop, len, duck, a.offset || 0, a.tune || getTune(project, 'sound', a.id || a.sfx || a.music)); };
    const buf = decoded.get(path);
    if (buf) go(buf); else loadKitAudio(path).then(go).catch(() => {});
  }
}

export async function prepareSceneAudio(project) {
  for (const a of [...(project.audio || []), ...(project.autoAudio || [])]) { try { await loadKitAudio(pathOf(a)); } catch (e) { /* reported at export */ } }
}

// ---------------------------------------------------------------- mix to WAV
import { videoAudioEntries } from './video.js';
import { getTune, pitched, connect } from './tune.js';
import { duckOptions, isDuckable, windowsOf, mergeWindows, schedule } from './duck.js';
export async function mixToBuffer(project) {
  const sr = 44100, len = Math.ceil(project.duration * sr);
  const oc = new OfflineAudioContext(2, len, sr);
  let n = 0;
  const dk = duckOptions(project), dw = dk ? mergeWindows(windowsOf(project, dk, (e) => { const c = cache.get(skey(e)); return c ? c.buffer.duration : entryDur(e); }, (x) => screenTime(project, x)), dk.attack + dk.release) : null;
  const add = (buf, t, vol, loop, dur = 0, duck = false, skip = 0, tn = null) => {
    const s = oc.createBufferSource(), g = oc.createGain();
    s.buffer = tn ? pitched(oc, buf, tn.pitch) : buf; s.loop = loop; g.gain.value = vol; s.connect(g); connect(oc, tn, g, oc.destination);
    if (duck && dw && dw.length && !dur) schedule(g.gain, vol, dw, dk, 0);                         // music dips under dialogue (opt-in per scene)
    s.start(Math.max(0, t), loop ? ((t < 0 ? -t : 0) + skip) % buf.duration : (t < 0 ? -t : 0) + skip);
    if (dur) { const end = Math.min(project.duration, t + dur); g.gain.setValueAtTime(vol, Math.max(0, end - 0.12)); g.gain.linearRampToValueAtTime(0, end); s.stop(end + 0.02); }
    else if (loop) s.stop(project.duration);
    n++;
  };
  for (const id of Object.keys(project.speech || {})) for (const e of project.speech[id]) {
    const c = cache.get(skey(e)); if (c) add(c.buffer, screenTime(project, e.t), e.volume ?? 1, false, 0, false, 0, e.tune || getTune(project, 'voice', id));
  }
  for (const a of [...(project.audio || []), ...(project.autoAudio || [])]) {
    const path = pathOf(a); if (!path) continue;
    let b = decoded.get(path);
    if (!b) { try { b = await loadKitAudio(path); } catch (e) { continue; } }
    add(b, screenTime(project, a.t), a.vol ?? 0.8, !!a.loop, loopLen(project, a), !!dk && isDuckable(path, dk), a.offset || 0, a.tune || getTune(project, 'sound', a.id || a.sfx || a.music));
  }
  for (const v of videoAudioEntries(project)) add(v.buf, screenTime(project, v.t), v.vol, false, v.dur);
  if (!n) return null;
  const out = await oc.startRendering();
  let peak = 0;                                                     // impacts piling up on one frame would clip: scale the whole mix down instead
  for (let c = 0; c < out.numberOfChannels; c++) for (const v of out.getChannelData(c)) if (Math.abs(v) > peak) peak = Math.abs(v);
  if (peak > 0.97) for (let c = 0; c < out.numberOfChannels; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= 0.97 / peak; }
  return out;
}
export async function mixToWav(project) { const b = await mixToBuffer(project); return b ? encodeWav(b) : null; }
export const hasBrowserVoices = (project) => Object.values(project.speech || {}).some((l) => l.some((e) => e.text && (e.voice === undefined || e.voice === 'browser')));

function encodeWav(buf) {
  const ch = buf.numberOfChannels, n = buf.length, ab = new ArrayBuffer(44 + n * ch * 2), v = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, ch, true); v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * ch * 2, true);
  v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const d = []; for (let c = 0; c < ch; c++) d.push(buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, d[c][i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  return new Blob([ab], { type: 'audio/wav' });
}

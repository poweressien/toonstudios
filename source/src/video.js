import { actionTime } from './timewarp.js';
// Imported videos: used as a scene BACKDROP (a video behind the 3D people) or as a whole CUT-IN scene ("clip").
// project.backdrop = { video:"name.mp4", at:0, off:0, dur:null, vol:1, audio:true, full:false }
// Files live in this page (and in the browser's IndexedDB so they survive a reload); Claude refers to them by file name.
import * as THREE from 'three';

export const videos = new Map();     // name -> { name, url, el, dur, w, h, audio:AudioBuffer|null, tex }
const DB = 'toonstudio-videos';
const idb = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function persist(name, blob) { try { const d = await idb(); await new Promise((res, rej) => { const tx = d.transaction('f', 'readwrite'); tx.objectStore('f').put(blob, name); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch (e) { /* storage may be blocked: the video still works this session */ } }
export async function forgetVideo(name) {
  const v = videos.get(name); if (v) { try { URL.revokeObjectURL(v.url); } catch (e) { /* ignore */ } videos.delete(name); }
  try { const d = await idb(); d.transaction('f', 'readwrite').objectStore('f').delete(name); } catch (e) { /* ignore */ }
}

let actx = null;
async function decodeAudio(blob) {
  try {
    actx = actx || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 44100, 44100);
    return await actx.decodeAudioData(await blob.arrayBuffer());
  } catch (e) { return null; }       // no audio track, or too big/odd to decode: the picture still works
}

export async function addVideo(name, blob) {
  if (videos.has(name)) { try { URL.revokeObjectURL(videos.get(name).url); } catch (e) { /* ignore */ } }
  const url = URL.createObjectURL(blob);
  const el = document.createElement('video');
  el.muted = true; el.playsInline = true; el.preload = 'auto'; el.crossOrigin = 'anonymous'; el.src = url;
  await new Promise((res, rej) => { el.onloadedmetadata = res; el.onerror = () => rej(new Error('this browser cannot play that video (try an MP4 with H.264)')); setTimeout(() => rej(new Error('video took too long to open')), 20000); });
  await new Promise((res) => { el.onloadeddata = res; setTimeout(res, 4000); });
  const audio = await decodeAudio(blob);
  const tex = new THREE.VideoTexture(el); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const v = { name, url, el, dur: el.duration, w: el.videoWidth, h: el.videoHeight, audio, tex };
  videos.set(name, v); return v;
}
export async function importVideoFile(file) { const v = await addVideo(file.name, file); persist(file.name, file); return v; }
export async function restoreVideos() {
  try {
    const d = await idb(), tx = d.transaction('f', 'readonly'), st = tx.objectStore('f');
    const keys = await new Promise((res) => { const r = st.getAllKeys(); r.onsuccess = () => res(r.result); r.onerror = () => res([]); });
    for (const k of keys) { const blob = await new Promise((res) => { const r = d.transaction('f', 'readonly').objectStore('f').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); if (blob) { try { await addVideo(k, blob); } catch (e) { /* skip a broken one */ } } }
  } catch (e) { /* no IndexedDB */ }
}
export const videoList = () => [...videos.values()].map((v) => ({ name: v.name, seconds: +v.dur.toFixed(2), size: [v.w, v.h], audio: !!v.audio }));

// ---- which video (if any) is on screen at time t, and which second of it
export function activeBackdrop(project, t) {
  const b = project && project.backdrop; if (!b || !b.video) return null;
  const v = videos.get(b.video); if (!v) return null;
  const off = b.off || 0, len = b.dur || Math.max(0.1, v.dur - off);
  const at = b.at || 0; if (t < at - 1e-6 || t > at + len + 1e-6) return null;
  return { b, v, local: Math.min(v.dur - 0.01, Math.max(0, t - at + off)) };
}
export function missingVideo(project) { const b = project && project.backdrop; return b && b.video && !videos.has(b.video) ? b.video : null; }

// export: put the video on exactly this frame (waits for the browser to decode it)
export async function seekExact(project, t) {
  const a = activeBackdrop(project, actionTime(project, t)); if (!a) return;
  const el = a.v.el; if (!el.paused) el.pause();
  if (Math.abs(el.currentTime - a.local) > 0.0005) {
    await new Promise((res) => { const done = () => { el.removeEventListener('seeked', done); res(); }; el.addEventListener('seeked', done); el.currentTime = a.local; setTimeout(done, 4000); });
  }
  a.v.tex.needsUpdate = true;
}
// preview: follow the timeline cheaply
export function syncPreview(project, t, playing) {
  const a = activeBackdrop(project, t);
  for (const v of videos.values()) if (!a || a.v !== v) { if (!v.el.paused) v.el.pause(); }
  if (!a) return;
  const el = a.v.el;
  if (playing) { if (el.paused) { el.currentTime = a.local; el.play().catch(() => {}); } else if (Math.abs(el.currentTime - a.local) > 0.25) el.currentTime = a.local; }
  else { if (!el.paused) el.pause(); if (Math.abs(el.currentTime - a.local) > 0.03) el.currentTime = a.local; }
  a.v.tex.needsUpdate = true;
}
// cover-fit the video to the frame
export function fitTexture(v, aspect) {
  const tex = v.tex, va = (v.w || 16) / (v.h || 9);
  tex.repeat.set(1, 1); tex.offset.set(0, 0);
  if (va > aspect) { tex.repeat.x = aspect / va; tex.offset.x = (1 - tex.repeat.x) / 2; } else { tex.repeat.y = va / aspect; tex.offset.y = (1 - tex.repeat.y) / 2; }
}
// sound track of the backdrop as mixer entries
export function videoAudioEntries(project) {
  const b = project && project.backdrop; if (!b || !b.video || b.audio === false) return [];
  const v = videos.get(b.video); if (!v || !v.audio) return [];
  const off = b.off || 0, len = b.dur || Math.max(0.1, v.dur - off), at = b.at || 0;
  return [{ buf: v.audio, t: at - off, vol: b.vol ?? 1, dur: len + off }];
}

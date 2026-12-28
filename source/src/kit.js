// Asset Kit loader. The kit is a folder with catalog.json + avatars/*.glb + animations/*.glb + props, audio...
// Works two ways:
//  1) "Load asset kit..." - pick the kit folder (works when you double-click ToonStudio.html, no server needed)
//  2) ToonStudio.html sits in the kit folder and is served over http (python -m http.server) - auto-detected.
import { buildHandbag } from './handbag.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export const kit = {
  files: new Map(),       // normalized path -> File (folder-picker mode)
  base: null,             // '' when served over http next to catalog.json
  catalog: null,
  gltf: new Map(),        // path -> Promise<gltf>
  loaded: new Map(),      // path -> gltf (resolved)
  audioBuf: new Map(),    // path -> Promise<ArrayBuffer>
  onChange: null,         // called when something new finishes loading
  status: 'No asset kit loaded',
};

const norm = (p) => p.replace(/\\/g, '/').replace(/^\.?\//, '');

kit.ready = () => !!kit.catalog;

kit.loadFolder = async (fileList) => {
  const files = [...fileList];
  if (!files.length) return false;
  const picked = new Map();
  // strip the picked folder's own name from webkitRelativePath
  for (const f of files) {
    const rel = norm(f.webkitRelativePath || f.name);
    picked.set(rel.includes('/') ? rel.slice(rel.indexOf('/') + 1) : rel, f);
  }
  // check the new folder first, so a wrong pick leaves the loaded kit alone
  let catalog = null;
  try { catalog = JSON.parse(await picked.get('catalog.json').text()); } catch (e) { /* missing or broken */ }
  if (!catalog || !catalog.avatars || !catalog.animations) {
    kit.status = 'That folder has no usable catalog.json' + (kit.catalog ? ' - keeping the current asset kit' : ' - pick the AssetKit folder');
    return false;
  }
  kit.files = picked; kit.gltf.clear(); kit.loaded.clear(); kit.audioBuf.clear();
  kit.catalog = catalog;
  kit.base = null;
  kit.status = `Asset kit loaded (${catalog.avatars.length} people, ${Object.keys(catalog.animations).length} animation sets)`;
  return true;
};

kit.tryServer = async () => {
  if (!/^https?:$/.test(location.protocol)) return false;
  try {
    const r = await fetch('catalog.json', { cache: 'no-cache' });
    if (!r.ok) return false;
    kit.catalog = await r.json(); kit.base = '';
    kit.status = `Asset kit loaded (${kit.catalog.avatars.length} people, ${Object.keys(kit.catalog.animations).length} animation sets)`;
    return true;
  } catch (e) { return false; }
};

// fetch with a timeout and one retry, so one stalled download can never hang the whole page
async function fetchRetry(url, tries = 2, ms = 60000) {
  let err;
  for (let i = 0; i < tries; i++) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try { const r = await fetch(url, { signal: ac.signal, cache: "no-cache" /* revalidate: a replaced model is picked up after a deploy */ }); clearTimeout(t); return r; } catch (e) { clearTimeout(t); err = e.name === 'AbortError' ? new Error('timed out downloading ' + url) : e; }
  }
  throw err;
}

kit.bytes = (path) => {
  path = norm(path);
  if (kit.audioBuf.has(path)) return kit.audioBuf.get(path);
  let p;
  if (kit.files.size) {
    const f = kit.files.get(path);
    p = f ? f.arrayBuffer() : Promise.reject(new Error('Not in kit folder: ' + path));
  } else if (kit.base !== null) p = fetchRetry(kit.base + path).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + path); return r.arrayBuffer(); });
  else p = Promise.reject(new Error('Asset kit not loaded'));
  kit.audioBuf.set(path, p);
  p.catch(() => kit.audioBuf.delete(path));
  return p;
};

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
kit.load = (path) => {
  path = norm(path);
  if (kit.gltf.has(path)) return kit.gltf.get(path);
  const p = kit.bytes(path).then((buf) => new Promise((res, rej) => loader.parse(buf.slice(0), '', res, rej)))
    .then((g) => { kit.loaded.set(path, g); kit.audioBuf.delete(path); if (kit.onChange) kit.onChange(path); return g; });
  kit.gltf.set(path, p);
  p.catch((e) => { kit.gltf.delete(path); console.warn('kit load failed', path, e); });
  return p;
};

// ---- lookups
kit.avatarInfo = (id) => (kit.catalog && kit.catalog.avatars.find((a) => a.id === id)) || null;

// Synchronous: returns a fresh clone of the avatar scene, or null while it is still loading (loading is kicked off).
kit.avatarSync = (id) => {
  const info = kit.avatarInfo(id); if (!info) return null;
  const g = kit.loaded.get(norm(info.file));
  if (!g) { kit.load(info.file).catch(() => {}); return null; }
  return SkeletonUtils.clone(g.scene);
};

// Synchronous: map name -> AnimationClip for an animation set ("m"/"f"), or null while loading.
kit.clipsSync = (set) => {
  const a = kit.catalog && kit.catalog.animations[set]; if (!a) return null;
  if (a._byName) return a._byName;
  const files = a.files || [a.file];
  let ready = true;
  for (const f of files) if (!kit.loaded.get(norm(f))) { ready = false; kit.load(f).catch(() => {}); }
  if (!ready) return null;
  const by = {};
  for (const f of files) for (const c of kit.loaded.get(norm(f)).animations) by[c.name] = c;
  a._byName = by; return by;
};

kit.clipNames = (set) => (kit.catalog && kit.catalog.animations[set] ? kit.catalog.animations[set].clips.map((c) => c.name) : []);

// Props (GLB scenes), cloned
kit.propSync = (id) => {
  const info = kit.catalog && kit.catalog.props.find((p) => p.id === id); if (!info) return null;
  if (id === 'handbag') return buildHandbag();                       // the shipped file is a plain box
  const g = kit.loaded.get(norm(info.file));
  if (!g) { kit.load(info.file).catch(() => {}); return null; }
  return SkeletonUtils.clone(g.scene);
};

// Animation clips of an animated prop GLB (animals, creatures), or [] while loading.
kit.propClips = (id) => {
  const info = kit.catalog && kit.catalog.props.find((p) => p.id === id); if (!info) return [];
  const g = kit.loaded.get(norm(info.file)); return g ? g.animations : [];
};

export { THREE };

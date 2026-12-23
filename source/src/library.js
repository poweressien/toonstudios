// Custom asset library: named, editable presets of people, props and built objects, kept in this browser.
// In a script: {"id":"hero","asset":"my_hero","at":[0,0]}. Anything written beside "asset" overrides the saved value.
const KEY = 'toon.assets';
let mem = null;
const load = () => { if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { mem = {}; } } return mem; };
const store = () => { if (typeof window !== 'undefined') setTimeout(() => window.dispatchEvent(new Event('toon-assets')), 0); try { localStorage.setItem(KEY, JSON.stringify(mem)); return true; } catch (e) { return false; } };
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
export const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) { if (v === null) delete out[k]; else out[k] = isObj(v) && isObj(out[k]) ? merge(out[k], v) : v; }
  return out;
};
const NAME = /^[\w][\w .\-]{0,59}$/;

export const getAsset = (name) => load()[name] || null;
export const listAssets = () => Object.entries(load()).map(([name, a]) => ({ name, kind: a.kind, base: a.data.avatar || a.data.glb || a.data.preset || '', note: a.note || '' }));
export function saveAsset(name, kind, data, note) {
  if (!NAME.test(name || '')) throw new Error('asset name: letters, numbers, spaces, dots, dashes, underscores (max 60)');
  if (!['cast', 'prop'].includes(kind)) throw new Error('asset kind must be "cast" or "prop"');
  if (!isObj(data)) throw new Error('asset data must be an object, e.g. {"avatar":"..."} or {"glb":"..."}');
  const clean = { ...data }; delete clean.id; delete clean.at; delete clean.asset;
  load()[name] = { kind, data: clean, note: note || '' };
  return { name, kind, kept: store() };
}
export function editAsset(name, changes, note) {           // null removes a field
  const a = load()[name]; if (!a) throw new Error('no asset named "' + name + '"');
  a.data = merge(a.data, changes); if (note != null) a.note = note;
  return { name, kind: a.kind, data: a.data, kept: store() };
}
export function deleteAsset(name) { if (!load()[name]) throw new Error('no asset named "' + name + '"'); delete mem[name]; store(); return { deleted: name }; }
export const exportAssets = () => ({ toonstudioAssets: 1, assets: load() });
export function importAssets(pack) {
  if (!pack || !isObj(pack.assets)) throw new Error('not a ToonStudio asset pack');
  let n = 0; for (const [k, a] of Object.entries(pack.assets)) if (NAME.test(k) && a && isObj(a.data)) { load()[k] = a; n++; }
  store(); return { imported: n };
}

export function expandAssets(script, warnings) {
  if (!script || typeof script !== 'object') return script;
  const expand = (kind) => (o) => {
    if (!o || !o.asset) return o;
    const a = getAsset(o.asset) || (script.assets && script.assets[o.asset]);    // a film may also carry its own "assets"
    if (!a) { warnings.push(`unknown saved asset "${o.asset}"`); return o; }
    if (a.kind && a.kind !== kind) warnings.push(`asset "${o.asset}" is a ${a.kind}, used as a ${kind}`);
    const { asset, ...own } = o;
    return merge(a.data || a, own);
  };
  return { ...script, cast: (script.cast || []).map(expand('cast')), props: (script.props || []).map(expand('prop')) };
}

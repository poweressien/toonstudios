// DISCOVERY: ranked search over every asset and capability, so Claude never has to guess an id.
// Pure code (no DOM / three.js): runs in the page, in the MCP tool and in plain Node tests.
//   buildIndex(catalog, extras) -> index      search(index, {query, kind, category, limit}) -> ranked results
//   inspect(index, id)          -> full detail + ready-to-paste snippet + related assets
//   overview(index)             -> counts and categories ("start here")
//   suggest(index, kind, badId) -> closest real ids (used by the quality check: "did you mean ...")
//   scriptAssets(index, script) -> every asset a script uses, and which ones do not exist
// kinds: person, prop, kit (procedural props: tunnel, bridge, water, car, shapes), sound, music, clip (mocap), command, world, style, mood

const SYN = {
  car: ['vehicle', 'drivable', 'sedan', 'ferrari'], sports: ['ferrari', 'racing', 'supercar', 'fast'], sportscar: ['ferrari', 'car', 'vehicle'], supercar: ['ferrari', 'car', 'vehicle'], racing: ['race', 'ferrari', 'track'], old: ['elderly', 'older', 'senior', 'grey', 'gray', 'aged'], elderly: ['old', 'senior', 'grey'], young: ['youth', 'kid', 'teen'], child: ['boy', 'girl', 'kid'], kid: ['boy', 'girl', 'child'], cars: ['vehicle', 'drivable', 'sedan'], truck: ['lorry', 'pickup', 'van', 'vehicle'], bike: ['bicycle', 'motorcycle', 'motorbike'], plane: ['aircraft', 'airplane', 'jet'], boat: ['ship', 'vessel', 'yacht'],
  house: ['building', 'home', 'cottage'], home: ['house', 'building'], shop: ['store', 'market', 'commercial'], office: ['desk', 'business'], city: ['street', 'urban', 'town'], road: ['street', 'highway', 'asphalt'],
  man: ['male'], woman: ['female'], girl: ['female'], boy: ['male'], guy: ['male'], lady: ['female'], person: ['people', 'character'], character: ['people', 'person'], doctor: ['medical', 'nurse', 'hospital'], police: ['cop', 'officer', 'security'], soldier: ['military', 'army'], chef: ['cook', 'kitchen'], worker: ['construction', 'labour'],
  gun: ['weapon', 'pistol', 'rifle', 'shot', 'shoot'], shoot: ['gun', 'shot', 'gunshot'], explosion: ['explode', 'blast', 'bomb', 'boom'], bomb: ['explosion', 'blast'], punch: ['hit', 'fight', 'impact', 'boxing'], kick: ['fight', 'impact'], fight: ['punch', 'kick', 'combat', 'boxing', 'martial'],
  footsteps: ['footstep', 'walk', 'steps'], step: ['footstep', 'walk'], crowd: ['audience', 'people', 'cheer', 'applause'], rain: ['storm', 'weather', 'drizzle'], wind: ['breeze', 'storm', 'weather'], fire: ['flame', 'burn', 'blaze'],
  door: ['doors', 'gate', 'entrance'], glass: ['window', 'shatter', 'break'], crash: ['collision', 'impact', 'smash', 'wreck'], smash: ['break', 'crash', 'shatter'], break: ['smash', 'shatter', 'destroy', 'fragment'], destroy: ['break', 'smash', 'demolish'],
  fall: ['drop', 'stumble', 'trip', 'knockdown'], knockdown: ['fall', 'ragdoll', 'hit'], sit: ['seat', 'chair', 'sofa'], dance: ['dancing', 'party'], run: ['sprint', 'jog', 'chase'], walk: ['stroll', 'pace'], talk: ['speak', 'conversation', 'say'],
  chair: ['seat', 'furniture', 'stool'], table: ['desk', 'furniture'], bed: ['bedroom', 'furniture', 'sleep'], tree: ['forest', 'nature', 'plant'], dog: ['animal', 'pet'], cat: ['animal', 'pet'], horse: ['animal'], tunnel: ['underground', 'expressway', 'subway'], bridge: ['suspension', 'overpass', 'crossing'], sea: ['water', 'ocean', 'lake', 'river'], water: ['sea', 'ocean', 'river'],
  music: ['song', 'soundtrack', 'score', 'theme'], ambient: ['ambience', 'background', 'atmosphere'], scary: ['horror', 'tense', 'dark'], happy: ['upbeat', 'cheerful', 'joy'], sad: ['melancholy', 'emotional'],
};
const KIND_WORDS = { person: 'person', people: 'person', character: 'person', characters: 'person', avatar: 'person', actor: 'person', prop: 'prop', props: 'prop', object: 'prop', sound: 'sound', sounds: 'sound', sfx: 'sound', music: 'music', song: 'music', clip: 'clip', clips: 'clip', motion: 'clip', animation: 'clip', command: 'command', commands: 'command' };
// extra search words for hero assets whose id does not say what they are
const ALIASES = { 'ferrari-458': ['sports', 'car', 'supercar', 'sportscar', 'red', 'racing', 'convertible', 'spider', 'realistic'], 'police-car': ['cop', 'patrol'], 'proc-car': ['simple', 'basic'] };
const KIND_WEIGHT = { clip: 0.55, command: 0.8, world: 0.7, style: 0.6, mood: 0.6 };
const STOP = new Set(['a', 'an', 'the', 'of', 'for', 'with', 'and', 'or', 'in', 'on', 'to', 'some', 'any', 'my', 'me', 'find', 'need', 'want', 'get', 'show', 'looking', 'something', 'like', 'that', 'is', 'are']);

const stem = (w) => (w.length > 4 && w.endsWith('ing') ? w.slice(0, -3) : w.length > 3 && w.endsWith('es') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
const toks = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const J = (o) => JSON.stringify(o);

// ---- procedural capabilities (always available, no asset kit needed)
const kitDocs = (x = {}) => {
  const d = [];
  const add = (id, kind, cat, name, text, use, meta = {}) => d.push({ id, kind, cat, name, text, use, meta });
  add('proc-tunnel', 'kit', 'environment', 'road tunnel', 'underground expressway tunnel concrete walls lights sodium portal metres z axis', J({ id: 'tun', glb: 'proc-tunnel', at: [0, -60], length: 80, width: 16, height: 7 }), { params: 'length width height lights lightColor color', note: 'runs along z, road at y=0, scenery (no collision)' });
  add('proc-bridge', 'kit', 'environment', 'suspension bridge', 'suspension bridge towers cables hangers deck railings road sea crossing', J({ id: 'brg', glb: 'proc-bridge', at: [0, -180], length: 160, width: 16, towerHeight: 34 }), { params: 'length width towerHeight towers color', note: 'runs along z; add proc-water 8-10 below' });
  add('proc-water', 'kit', 'environment', 'animated sea', 'sea ocean water lake river waves animated surface', J({ id: 'sea', glb: 'proc-water', at: [0, -180], size: 600, y: -9, wave: 0.5 }), { params: 'size color wave speed', note: 'set y negative to sit below a bridge' });
  add('proc-car', 'kit', 'vehicle', 'simple drivable car', 'car sedan vehicle drivable doors low-poly simple procedural seats steering', J({ id: 'car', glb: 'proc-car', at: [0, 0], color: '#2255aa' }), { note: 'low-poly; for a realistic car use ferrari-458' });
  add('proc-briefcase', 'kit', 'prop', 'briefcase', 'briefcase case bag carry hand', J({ id: 'case', glb: 'proc-briefcase', at: [0, 0] }), {});
  for (const id of x.presets || []) add('shape:' + id, 'kit', 'editable shape', id + ' (editable shape)', 'editable shape preset building object library parts destroy shatter ' + id, J({ id: id.slice(0, 8), glb: 'proc-shape', preset: id, at: [0, 0] }), { note: 'edit with part ids; can be destroyed or shattered with the v7 shape system' });
  for (const id of x.worlds || []) add('world:' + id, 'world', 'world builder', id + ' world', 'world builder environment generate scenery ' + id, '"world":' + J({ type: id, seed: 1, size: 40 }), {});
  for (const id of x.styles || []) add('style:' + id, 'style', 'look', id + ' style', 'style look render ' + id, '"style":"' + id + '"', {});
  for (const id of x.moods || []) add('mood:' + id, 'mood', 'face', id + ' mood', 'face expression emotion mood ' + id, J({ who: 'a', do: 'express', mood: id, t: 0 }), {});
  const cmd = (id, text, use, note) => add('cmd:' + id, 'command', 'command', id, text, use, { note });
  cmd('punch', 'punch fight strike blow hit a person connect two people boxing', J({ who: 'a', do: 'punch', target: 'b', t: 2 }), 'paired move: steps in, fist lands on the head, victim reacts and gets up ("result":"stagger" stays up)');
  cmd('tackle', 'tackle charge rugby football take down two people fall together fight', J({ who: 'a', do: 'tackle', target: 'b', t: 2 }), 'paired move: runs in and both fall together, then get up');
  cmd('hit', 'hit knock down knockdown punch ragdoll physics fall flung thrown', J({ who: 'tunde', do: 'hit', t: 2, push: [1, 0], force: 7 }), 'physics knock-down, gets back up; collides with props and cars');
  cmd('ragdoll', 'ragdoll physics knocked out unconscious fall limp body thrown car crash', J({ who: 'tunde', do: 'ragdoll', t: 2, push: [1, 0], force: 7, dur: 3, recover: false }), 'full control: force, lift, dur, recover, blend, sound');
  cmd('break', 'break smash destroy fragments wood glass stone shatter table window crate wall explosion', J({ who: 'table', do: 'break', t: 3, type: 'wood', from: [-3, 0], force: 6 }), 'any prop breaks into physics fragments; type glass|wood|stone|plaster|metal');
  cmd('breakable', 'breakable explosion fence wall crate blast damage', '"breakable":"wood"  (prop flag)', 'breaks by itself when an explosion fx reaches it');
  cmd('destroy', 'destroy demolish collapse tower building shape parts', J({ who: 'tw', do: 'destroy', part: '*', t: 2 }), 'editable shapes use the v7 part system; other props use physics fragments');
  cmd('shatter', 'shatter glass window mirror burst shards', J({ who: 'shop', do: 'shatter', part: 'window', t: 1.5 }), 'editable shapes: glass parts burst; other props: glass fragments');
  cmd('fall', 'fall stunt trip tumble scripted knockdown', J({ who: 'a1', do: 'fall', t: 1, dir: 'back', dist: 1.5 }), 'scripted stunt fall (v7)');
  cmd('validate', 'validate quality check qa errors problems missing assets floating overlap camera audio', 'toonstudio_validate', 'run after building a scene; fix every error');
  const CMDX = {                                                // syntax copied from the brief (v7 camera macros, seating, editing)
    orbit: ['orbit camera around a subject circle dolly turntable reveal', J({ who: 'camera', do: 'orbit', center: [0, 1.5, 0], radius: 8, h: 3, from: 0, to: 180, dur: 4, t: 0 }), 'camera circles a point'],
    sweep: ['sweep camera dolly crane push in pull out move from to', J({ who: 'camera', do: 'sweep', from: { pos: [0, 2, 10], look: [0, 1.5, 0], fov: 40 }, to: { pos: [0, 2, 4], look: [0, 1.5, 0], fov: 40 }, dur: 3, t: 0 }), 'dolly / crane / push-in between two views'],
    whip: ['whip pan fast camera swish transition', J({ who: 'camera', do: 'whip', pos: [6, 2, 6], look: [0, 1.5, 0], dur: 0.3, t: 2 }), 'very fast pan to a new view'],
    slowmo: ['slow motion slow-mo speed ramp bullet time freeze dramatic impact', J({ who: 'camera', do: 'slowmo', t: 2, dur: 1, rate: 0.25, ramp: 0.25 }), 'slow motion or speed ramp'],
    focus: ['depth of field focus rack pull blur background bokeh cinematic', J({ who: 'camera', do: 'focus', target: [0, 1.5, 0], blur: 0.6, t: 0 }), 'depth of field and rack focus'],
    ots: ['over the shoulder conversation dialogue reverse shot camera', J({ who: 'camera', do: 'ots', from: 'PERSON_A', to: 'PERSON_B', side: 'right', t: 0 }), 'over-the-shoulder shot'],
    frame: ['framing close up closeup medium full wide shot two shot auto frame camera', J({ who: 'camera', do: 'frame', target: 'PERSON_A', shot: 'close', t: 0 }), 'auto-framed shot of one or more people'],
    dollyzoom: ['dolly zoom vertigo effect realisation shock camera', J({ who: 'camera', do: 'dollyzoom', target: 'PERSON_A', from: 50, fov: 18, dur: 3, t: 0 }), 'vertigo effect'],
    crashzoom: ['crash zoom camera dramatic shock push zoom in', J({ who: 'camera', do: 'crashzoom', fov: 14, dur: 0.25, t: 2 }), 'sudden zoom in'],
    handheld: ['handheld camera shake documentary tension shaky', J({ who: 'camera', do: 'handheld', amount: 0.4, dur: 4, t: 0 }), 'adds hand-held camera shake'],
    shot: ['camera shot angle closeup close up wide hero over shoulder orbit crane push in smooth framing view', J({ who: 'camera', do: 'shot', type: 'closeup', target: 'ada', move: 'push_in', t: 0, dur: 3 }), 'automatic smooth framing on a person or object'],
    seat: ['seat sit car vehicle driver passenger get in enter', J({ who: 'chidi', do: 'seat', car: 'car', seat: 'driver' }), 'put a person in a car seat (then travel the car)'],
    edit: ['edit change part colour scale move hide editable shape', J({ who: 'tower', do: 'edit', part: 'roof', color: '#c00', scale: 1.5, t: 2 }), 'change a part of an editable shape'],
  };
  for (const c of x.commands || []) if (CMDX[c] && !d.some((q) => q.id === 'cmd:' + c)) cmd(c, CMDX[c][0], CMDX[c][1], CMDX[c][2]);
  return d;
};

export function buildIndex(catalog, extras = {}) {
  const docs = [];
  const c = catalog || { avatars: [], props: [], audio: [], animations: {} };
  for (const a of c.avatars || []) docs.push({ id: a.id, kind: 'person', cat: a.gender || '', name: a.name || a.id, text: [a.appearance, a.note, a.gender, a.id.replace(/_/g, ' ')].join(' '), use: J({ id: a.id.split('_')[0].slice(0, 8), avatar: a.id, at: [0, 0], face: 180 }), meta: { height_m: a.height_m, gender: a.gender, appearance: a.appearance, wardrobe: a.wardrobe !== false, license: a.license } });
  for (const p of c.props || []) docs.push({ id: p.id, kind: 'prop', cat: p.kind || '', name: p.name || p.id, text: [p.style, p.note, p.kind].join(' ') + (p.vehicle ? ' drivable vehicle car seat drive' : '') + (p.anim || p.clips ? ' animated' : ''), use: J({ id: p.id.split('-')[0].slice(0, 8), glb: p.id, at: [0, 0] }) + (p.vehicle ? '   (drivable: seat + travel/drive)' : ''), meta: { style: p.style, scale: p.scale, note: p.note, license: p.license, drivable: !!p.vehicle } });
  for (const a of c.audio || []) docs.push({ id: a.id, kind: a.kind === 'music' ? 'music' : 'sound', cat: a.tag || a.kind || '', name: a.name || a.id, text: [a.tag, a.note, a.kind, a.id.replace(/-/g, ' ')].join(' '), use: J({ t: 0, id: a.id, vol: a.kind === 'music' ? 0.4 : 0.8, ...(a.loop ? { loop: true } : {}) }), meta: { dur: a.dur, loop: !!a.loop, license: a.license } });
  const clips = new Map();
  for (const g of ['m', 'f']) for (const k of ((c.animations || {})[g] || {}).clips || []) { const e = clips.get(k.name) || { ...k, g: '' }; if (!e.g.includes(g)) e.g += g; clips.set(k.name, e); }
  for (const k of clips.values()) docs.push({ id: k.name, kind: 'clip', cat: k.category || '', name: k.name.replace(/_/g, ' '), text: [k.category, k.name.replace(/_/g, ' ')].join(' '), use: J({ who: 'a', do: 'play', clip: k.name, t: 0 }), meta: { dur: k.dur, for: k.g === 'mf' || k.g === 'fm' ? 'male and female' : k.g === 'm' ? 'male' : 'female' } });
  docs.push(...kitDocs(extras));
  for (const d of docs) { d.idl = d.id.toLowerCase(); d.idt = toks(d.id).concat(ALIASES[d.id] || []); d.namel = String(d.name || '').toLowerCase(); d.catl = String(d.cat || '').toLowerCase(); d.hay = String(d.text || '').toLowerCase(); }
  return { docs, byId: new Map(docs.map((d) => [d.idl, d])), ready: !!(c.props && c.props.length) };
}

const expand = (words) => { const out = []; for (const w of words) { const s = stem(w); out.push({ w, s, syn: (SYN[w] || SYN[s] || []).map(stem) }); } return out; };
const parse = (q) => {
  let kind = null; const words = [];
  for (const t of toks(q)) { if (STOP.has(t)) continue; if (KIND_WORDS[t] && !kind) { kind = KIND_WORDS[t]; if (t !== 'music' && t !== 'song') continue; } words.push(t); }
  return { kind, words };
};
function score(d, terms) {
  let total = 0, hit = 0;
  for (const t of terms) {
    let best = 0;
    const m = (field, w) => field.includes(w);
    if (d.idl === t.w) best = 60;
    else if (d.idt.includes(t.w) || d.idt.includes(t.s)) best = 32;
    else if (m(d.idl, t.s)) best = 16;
    else if (m(d.namel, t.s)) best = 11;
    else if (m(d.catl, t.s)) best = 7;
    else if (m(d.hay, t.s)) best = 3.5;
    if (!best) for (const s of t.syn) { const v = d.idt.includes(s) ? 18 : m(d.idl, s) ? 10 : m(d.namel, s) ? 7 : m(d.catl, s) ? 4 : m(d.hay, s) ? 2 : 0; if (v) { best = Math.max(best, v * 0.6); } }
    if (best) hit++;
    total += best;
  }
  return { total, hit };
}
export function search(index, { query = '', kind, category, limit = 12 } = {}) {
  const p = parse(query), k = kind && kind !== 'any' ? kind : p.kind, terms = expand(p.words), cat = (category || '').toLowerCase();
  const pool = index.docs.filter((d) => (!k || d.kind === k || (k === 'sound' && d.kind === 'music' && false)) && (!cat || d.catl.includes(cat)));
  if (!terms.length) return pool.slice(0, limit).map(shape);
  const out = [];
  for (const d of pool) { const { total, hit } = score(d, terms), cov = hit / terms.length; if (!hit || (terms.length > 1 && cov < 0.5)) continue; out.push({ d, s: total * (0.5 + 0.5 * cov) }); }
  for (const o of out) { if (!k) o.s *= KIND_WEIGHT[o.d.kind] || 1; if (o.d.meta && o.d.meta.style === 'realistic') o.s *= 1.12; }                       // no kind asked for: people/props/sounds first, motion clips after
  out.sort((a, b) => b.s - a.s || a.d.id.length - b.d.id.length);
  if (!out.length && terms.length) return fuzzyRows(pool, p.words).slice(0, limit);       // typos: closest ids by edit distance
  return out.slice(0, limit).map((x) => ({ ...shape(x.d), score: +x.s.toFixed(1) }));
}
// edit distance (typos): small strings only
const lev = (a, b) => { if (Math.abs(a.length - b.length) > 4) return 9; const m = []; for (let i = 0; i <= a.length; i++) { m[i] = [i]; } for (let j = 1; j <= b.length; j++) m[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return m[a.length][b.length]; };
const fuzzyRows = (pool, words) => {
  const rows = [];
  for (const d of pool) { let best = 9; for (const w of words) { best = Math.min(best, lev(w, d.idl), ...d.idt.map((t) => lev(w, t))); if (words.length === 1) best = Math.min(best, lev(w, d.namel)); } const lim = Math.max(1, Math.floor(Math.min(...words.map((w) => w.length)) / 4)); if (best <= lim + (words.length === 1 && words[0].length > 5 ? 1 : 0)) rows.push({ d, best }); }
  rows.sort((a, b) => a.best - b.best || a.d.id.length - b.d.id.length);
  return rows.map((r) => ({ ...shape(r.d), score: 0, fuzzy: true }));
};
const shape = (d) => ({ id: d.id, kind: d.kind, category: d.cat, name: d.name, info: describe(d), use: d.use });
const describe = (d) => {
  const m = d.meta || {}; const bits = [];
  if (d.kind === 'person') bits.push(m.gender, m.height_m && m.height_m + ' m', m.appearance);
  else if (d.kind === 'prop') bits.push(m.style, m.scale && m.scale !== 1 ? 'scale ' + m.scale : '', m.drivable ? 'drivable' : '');
  else if (d.kind === 'sound' || d.kind === 'music') bits.push(m.dur != null ? m.dur + ' s' : '', m.loop ? 'loops' : '');
  else if (d.kind === 'clip') bits.push(m.dur != null ? m.dur + ' s' : '', m.for);
  else bits.push(m.note, m.params && 'params: ' + m.params);
  return bits.filter(Boolean).join(', ');
};

export function inspect(index, id) {
  const d = index.byId.get(String(id).toLowerCase()) || index.byId.get('cmd:' + String(id).toLowerCase()) || index.byId.get('shape:' + String(id).toLowerCase());
  if (!d) return null;
  const rel = index.docs.filter((x) => x !== d && x.kind === d.kind && x.catl === d.catl).slice(0, 6).map((x) => x.id);
  return { id: d.id, kind: d.kind, category: d.cat, name: d.name, description: d.text.trim().slice(0, 300), details: d.meta, use: d.use, related: rel };
}

export function overview(index) {
  const by = {}; for (const d of index.docs) { (by[d.kind] = by[d.kind] || { n: 0, cats: {} }).n++; by[d.kind].cats[d.cat || '-'] = (by[d.kind].cats[d.cat || '-'] || 0) + 1; }
  const top = (o, n = 14) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} (${v})`);
  return { loaded: index.ready, total: index.docs.length, kinds: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, { count: v.n, categories: top(v.cats) }])) };
}

// closest real ids for a wrong one
export function suggest(index, kind, badId, n = 3) {
  const q = String(badId).replace(/[_\-]+/g, ' ').replace(/\d+/g, ' ');
  let r = search(index, { query: q, kind, limit: n });
  if (!r.length) { const pool = index.docs.filter((d) => !kind || d.kind === kind); const lw = String(badId).toLowerCase(); const rows = pool.map((d) => ({ d, e: Math.min(lev(lw, d.idl), ...d.idt.map((t) => (lw.length > 3 ? lev(lw.split(/[^a-z0-9]+/)[0], t) : 9))) })).filter((x) => x.e <= Math.max(2, Math.floor(lw.length / 4))).sort((a, b) => a.e - b.e || a.d.id.length - b.d.id.length); r = rows.slice(0, n).map((x) => shape(x.d)); }
  if (!r.length) { const w = toks(badId).filter((x) => x.length > 2 && !/^\d+$/.test(x)); for (const x of w) { r = search(index, { query: x.slice(0, Math.max(3, x.length - 1)), kind, limit: n }); if (r.length) break; } }
  if (!r.length) { const pre = String(badId).toLowerCase().slice(0, 4); r = index.docs.filter((d) => d.kind === kind && (d.idl.startsWith(pre) || d.idl.includes(pre))).slice(0, n).map(shape); }
  return r.map((x) => x.id);
}

// every asset a script uses and whether it exists
export function scriptAssets(index, script) {
  const scenes = script && Array.isArray(script.scenes) ? script.scenes : script ? [script] : [];
  const sets = { people: new Map(), props: new Map(), sounds: new Map(), clips: new Map() };
  const note = (m, id) => id && m.set(id, (m.get(id) || 0) + 1);
  for (const s of scenes) {
    for (const c of s.cast || []) note(sets.people, c.avatar);
    for (const p of s.props || []) note(sets.props, p.glb);
    for (const a of s.audio || []) note(sets.sounds, a.id);
    for (const t of s.timeline || []) if (t.clip && (t.do === 'play' || t.do === 'walk' || t.do === 'run' || t.do === 'sneak')) note(sets.clips, t.clip);
  }
  const has = (id, kinds) => { const d = index.byId.get(String(id).toLowerCase()); return !!d && kinds.includes(d.kind); };
  const isKit = (id) => /^proc-/.test(id);
  const rows = (m, kinds, kind) => [...m].map(([id, uses]) => ({ id, uses, exists: kind === 'prop' && isKit(id) ? true : has(id, kinds) }));
  const r = { scenes: scenes.length, people: rows(sets.people, ['person'], 'person'), props: rows(sets.props, ['prop'], 'prop'), sounds: rows(sets.sounds, ['sound', 'music'], 'sound'), clips: rows(sets.clips, ['clip'], 'clip') };
  r.missing = [...r.people.map((x) => ({ ...x, kind: 'person' })), ...r.props.map((x) => ({ ...x, kind: 'prop' })), ...r.sounds.map((x) => ({ ...x, kind: 'sound' })), ...r.clips.map((x) => ({ ...x, kind: 'clip' }))].filter((x) => !x.exists).map((x) => ({ kind: x.kind, id: x.id, didYouMean: suggest(index, x.kind === 'sound' ? 'sound' : x.kind, x.id) }));
  return r;
}

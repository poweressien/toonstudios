import { SPECIES } from './rigs.js';
import { SETS } from './sets.js';
import { PROP_TYPES } from './props.js';
import { PRESETS } from './templates.js';
import { setKey, removeKeyAt, evalKeys, getKeys, CAM_CH, EASE } from './anim.js';

let counter = 0;
export function uid(prefix) {
  counter++;
  return `${prefix}${Date.now().toString(36).slice(-4)}${counter}`;
}

export function newProject(set = 'kitchen') {
  const p = {
    v: 1, name: 'Untitled cartoon', fps: 24, duration: 8, width: 1280, height: 720,
    set, twos: false, objects: [], tracks: {},
  };
  resetCamera(p);
  return p;
}

export function resetCamera(p) {
  const cam = (SETS[p.set] || SETS.kitchen).cam;
  delete p.tracks.camera;
  for (const d of CAM_CH) setKey(p, 'camera', d.id, 0, cam[d.id] ?? d.def, 'ease');
}

export function addObject(p, spec) {
  const kind = spec.kind || (spec.design?.prop ? 'prop' : spec.glb ? 'prop' : spec.avatar || spec.species || spec.design || spec.preset || spec.template ? 'critter' : 'prop');
  const at = spec.at || [0, 0];
  if (kind === 'critter' && spec.avatar) {
    const id = spec.id || uid('c');
    const o = { id, kind: 'critter', species: 'person3d', name: spec.name || spec.avatar.replace(/_/g, ' '), avatar: spec.avatar, body: '#8890a8', belly: '#8890a8', accent: '#8890a8' };
    for (const k of ['skin', 'hair', 'outfit', 'lower']) if (spec[k]) o[k] = spec[k];
    if (spec.elder) o.elder = true;
    if (spec.muscle) o.muscle = +spec.muscle;
    if (spec.mannequin) o.mannequin = spec.mannequin;
    if (spec.legs != null) o.legs = +spec.legs;      // 0..1 how much the legs are straightened/planted (default 0.9)
    if (spec.phantom) o.phantom = true;
    if (spec.acc) o.acc = Array.isArray(spec.acc) ? spec.acc.slice() : [spec.acc];
    p.objects.push(o);
    setKey(p, id, 'px', 0, at[0]); setKey(p, id, 'pz', 0, at[1]);
    setKey(p, id, 'ry', 0, spec.face ?? 0);
    setKey(p, id, 'scale', 0, spec.scale ?? 1);
    return o;
  }
  if (kind === 'critter') {
    let design = spec.design ? JSON.parse(JSON.stringify(spec.design)) : null;
    if (!design && spec.preset && PRESETS[spec.preset]) {
      design = JSON.parse(JSON.stringify(PRESETS[spec.preset].design));
      if (spec.params) design.params = { ...(design.params || {}), ...spec.params };
    }
    if (!design && spec.template) design = { template: spec.template, params: spec.params || {}, name: spec.name };
    if (design) {
      const id = spec.id || uid('c');
      const o = { id, kind: 'critter', species: 'custom', name: spec.name || design.name || 'Character', design };
      p.objects.push(o);
      setKey(p, id, 'px', 0, at[0]); setKey(p, id, 'pz', 0, at[1]);
      setKey(p, id, 'ry', 0, spec.face ?? 0);
      setKey(p, id, 'scale', 0, spec.scale ?? design.scale ?? 1);
      return o;
    }
    const S = SPECIES[spec.species] || SPECIES.cat;
    const id = spec.id || uid('c');
    const o = {
      id, kind, species: spec.species || 'cat', name: spec.name || S.label,
      body: spec.body || S.body, belly: spec.belly || S.belly, accent: spec.accent || S.accent,
    };
    p.objects.push(o);
    setKey(p, id, 'px', 0, at[0]); setKey(p, id, 'pz', 0, at[1]);
    setKey(p, id, 'ry', 0, spec.face ?? 0);
    setKey(p, id, 'scale', 0, spec.scale ?? S.scale);
    return o;
  }
  const T = PROP_TYPES[spec.type] || PROP_TYPES.crate;
  const id = spec.id || uid('p');
  const o = { id, kind: 'prop', type: spec.glb ? 'glb' : spec.design ? 'custom' : spec.type || 'crate', name: spec.name || spec.design?.name || (spec.glb ? spec.glb.replace(/-/g, ' ') : T.label) };
  if (spec.glb) { o.glb = spec.glb; if (spec.gscale) o.gscale = spec.gscale; if (spec.anim) o.anim = spec.anim; if (spec.animSpeed) o.animSpeed = spec.animSpeed; if (spec.animOffset) o.animOffset = spec.animOffset; if (spec.parts) o.parts = spec.parts; if (spec.tint) o.tint = spec.tint; if (spec.stretch) o.stretch = spec.stretch; if (spec.preset) o.preset = spec.preset; if (spec.compose) o.compose = spec.compose; if (spec.size) o.size = spec.size; if (spec.roof) o.roof = spec.roof; if (spec.radius) o.radius = spec.radius; }
  if (spec.breakable) { o.breakable = spec.breakable; if (spec.pieces != null) o.pieces = spec.pieces; }                                                              // breaks by itself when an explosion reaches it (destroy.js)
  if (spec.glb && /^proc-/.test(spec.glb)) for (const k of ['length', 'width', 'height', 'towerHeight', 'towers', 'seed', 'lights', 'lightColor', 'wave', 'speed', 'size']) if (spec[k] != null) o[k] = spec[k];   // parameters of procedural kits (proc-tunnel, proc-bridge, proc-water)
  if (spec.design) o.design = JSON.parse(JSON.stringify(spec.design));
  if (spec.type === 'text') o.text = spec.text || 'BONK!';
  if (spec.color) o.color = spec.color;
  if (spec.body) o.body = spec.body;
  if (spec.clip === false) o.clip = false;   // part of the building it sits in: not a collision
  if (spec.partOf) o.partOf = spec.partOf;   // a lid on its car, a door on its frame: they touch by design
  if (spec.solid != null) o.solid = !!spec.solid; if (spec.r != null) o.r = +spec.r;   // solid:true = people walk AROUND it (r = radius in metres, default 0.6)
  if (spec.phys) o.phys = typeof spec.phys === 'object' ? JSON.parse(JSON.stringify(spec.phys)) : { mode: 'dynamic' };
  p.objects.push(o);
  setKey(p, id, 'px', 0, at[0]); setKey(p, id, 'pz', 0, at[1]);
  setKey(p, id, 'py', 0, spec.y ?? (spec.type === 'text' || spec.type === 'burst' ? 3 : 0));
  if (spec.face != null) setKey(p, id, 'ry', 0, spec.face);
  if (spec.s != null) setKey(p, id, 's', 0, spec.s);
  return o;
}

export function removeObject(p, id) {
  p.objects = p.objects.filter((o) => o.id !== id);
  delete p.tracks[id];
}

export function findObject(p, id) {
  return p.objects.find((o) => o.id === id);
}

export function kindOf(p, id) {
  if (id === 'camera') return 'camera';
  const o = findObject(p, id);
  return o ? o.kind : null;
}

export function cameraCut(p, t, vals) {
  for (const ch of Object.keys(vals)) {
    const ks = getKeys(p, 'camera', ch, true);
    let prev = null;
    for (const k of ks) if (k.t < t - 0.0006) prev = k;
    if (prev) prev.e = 'hold';
    setKey(p, 'camera', ch, t, vals[ch], 'ease');
  }
}

export function cameraMove(p, t, dur, vals, ease = 'ease') {
  for (const ch of Object.keys(vals)) {
    const ks = getKeys(p, 'camera', ch, true);
    const cur = ks.length ? evalKeys(ks, t) : vals[ch];
    setKey(p, 'camera', ch, t, cur, ease);
    setKey(p, 'camera', ch, t + dur, vals[ch], 'ease');
  }
}

export const EASES = Object.keys(EASE);

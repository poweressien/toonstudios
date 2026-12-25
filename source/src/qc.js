import { actionTime } from './timewarp.js';
// QC: automated production validation. Inspects the REAL built scene (models, geometry at sampled times, camera, audio) and returns
// actionable issues: { severity: 'error'|'warning'|'info', code, scene, t, object, message, fix }.
// Used by the live command "validate" (MCP tool toonstudio_validate) and by tests. Read-only: it never changes the film.
import * as THREE from 'three';
import { buildIndex, suggest } from './discover.js';
const IDX = new WeakMap();                                                              // catalog -> search index (built once)
const didYouMean = (catalog, kind, id) => { try { if (!catalog || !catalog.props) return ''; let ix = IDX.get(catalog); if (!ix) { ix = buildIndex(catalog); IDX.set(catalog, ix); } const s = suggest(ix, kind, id); return s.length ? ' Did you mean: ' + s.join(', ') + '?' : ''; } catch (e) { return ''; } };

const U = 1.75;                                            // engine units per metre (people are ~3.0 units tall, a Ferrari ~2.2 units high)
const BOUND = 800;                                         // world units: anything farther than this from the origin is almost certainly a typo
const GROUND_EPS = { float: 0.3 * U, sink: 0.25 * U };    // units an actor may be above/below y=0 before it is reported
const MIN_APART = 0.35 * U;                                // two standing people closer than this (xz) are intersecting
const FAR_PROP = /road|floor|ground|tile|terrain|water|grass|sidewalk|pavement/i;

export function validateScene(api, opts = {}) {
  const { S, stage, kit } = api;
  const p = S.project, issues = [];
  const sceneName = p.name || 'scene';
  const add = (severity, code, message, extra = {}) => issues.push({ severity, code, scene: sceneName, message, ...extra });
  const catalog = kit.catalog || { avatars: [], props: [], audio: [] };
  const hasAvatar = (id) => catalog.avatars.some((a) => a.id === id), hasProp = (id) => catalog.props.some((a) => a.id === id) || /^proc-/.test(id), hasAudio = (id) => catalog.audio.some((a) => a.id === id);

  // ---- scene settings
  if (!(p.duration > 0)) add('error', 'SCENE_DURATION', `Scene "${sceneName}" has no duration.`, { fix: 'Set a positive duration.' });
  if (p.duration > 120) add('warning', 'SCENE_LONG', `Scene is ${p.duration}s; long scenes are slow to export.`, { fix: 'Split it into several shorter scenes.' });
  if (![12, 24, 25, 30, 48, 50, 60].includes(p.fps)) add('info', 'FPS_UNUSUAL', `Frame rate ${p.fps} is unusual.`);

  // ---- objects: models, rigs, placement
  const actors = [], solids = [], vehicles = [];
  for (const o of p.objects) {
    const rig = stage.rigs.get(o.id);
    if (o.avatar && !hasAvatar(o.avatar)) add('error', 'MISSING_AVATAR', `Character "${o.id}" uses avatar "${o.avatar}" which is not in the asset catalog.`, { object: o.id, fix: 'Use toonstudio_find to find a valid avatar id.' + didYouMean(catalog, 'person', o.avatar) });
    if (o.glb && !hasProp(o.glb)) add('error', 'MISSING_PROP', `Prop "${o.id}" uses model "${o.glb}" which is not in the asset catalog.`, { object: o.id, fix: 'Use toonstudio_find to find a valid prop id.' + didYouMean(catalog, 'prop', o.glb) });
    if (!rig) { add('error', 'NO_RIG', `"${o.id}" has no built model (it failed to load or build).`, { object: o.id, fix: 'Check the build warnings; replace the model id or re-run set_scene.' }); continue; }
    if (o.avatar) actors.push({ o, rig }); else if (o.glb && !FAR_PROP.test(o.glb)) { solids.push({ o, rig }); if (/car|ferrari|truck|bus|vehicle|van/i.test(o.glb)) vehicles.push({ o, rig }); }
  }
  if (!p.objects.length) add('warning', 'EMPTY_SCENE', 'The scene has no characters or props.');

  // ---- actor scale (at t = 0)
  api.seek(0, true);
  for (const { o, rig } of actors) {
    const b = new THREE.Box3().setFromObject(rig.root), h = b.max.y - b.min.y;
    if (!(h > 1.7 * U && h < 2.6 * U)) add('warning', 'ACTOR_SCALE', `"${o.id}" is ${h.toFixed(2)} units tall (people are normally ${(1.7 * U).toFixed(1)} to ${(2.6 * U).toFixed(1)}).`, { object: o.id, fix: 'Reset its scale or choose another avatar.' });
  }

  // ---- sampled checks over time
  const step = opts.step || 0.5, times = []; for (let t = 0; t < p.duration; t += step) times.push(+t.toFixed(3)); times.push(+p.duration.toFixed(3));
  const seen = new Set(), once = (key) => (seen.has(key) ? false : (seen.add(key), true));
  const vcol = vehicles.map((v) => v.o.id);
  for (const t of times) {
    api.seek(t, true);
    stage.camera.updateMatrixWorld(true);
    const boxes = new Map();
    for (const o of p.objects) { const rg = stage.rigs.get(o.id); if (!rg) continue; const q = rg.root.position; if (![q.x, q.y, q.z].every(Number.isFinite)) { if (once('nanp:' + o.id)) add('error', 'BAD_TRANSFORM', `"${o.id}" has an invalid (NaN) position at ${t}s.`, { t, object: o.id, fix: 'Check its movement commands for impossible values.' }); } else if (Math.max(Math.abs(q.x), Math.abs(q.z)) > BOUND && once('oob:' + o.id)) add('warning', 'OUT_OF_BOUNDS', `"${o.id}" is ${Math.round(Math.max(Math.abs(q.x), Math.abs(q.z)))} units from the origin at ${t}s.`, { t, object: o.id, fix: 'Check the coordinates; the film area is a few hundred units across.' }); }
    for (const { o, rig } of actors) { const b = new THREE.Box3().setFromObject(rig.root); boxes.set(o.id, b); if (![b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(Number.isFinite)) { if (once('nan:' + o.id)) add('error', 'BAD_TRANSFORM', `"${o.id}" has an invalid (NaN) transform at ${t}s.`, { t, object: o.id, fix: 'Check its animation commands for impossible values.' }); } }
    const inVehicle = (b) => vehicles.some((v) => { const vb = new THREE.Box3().setFromObject(v.rig.root); return b.min.x >= vb.min.x - 0.2 && b.max.x <= vb.max.x + 0.2 && b.min.z >= vb.min.z - 0.2 && b.max.z <= vb.max.z + 0.2; });
    // floating / sinking
    for (const { o } of actors) { const b = boxes.get(o.id); if (!b || !Number.isFinite(b.min.y) || inVehicle(b)) continue;
      if (b.min.y > GROUND_EPS.float && once('float:' + o.id)) add('warning', 'FLOATING', `"${o.id}" is ${b.min.y.toFixed(2)} m above the ground at ${t}s.`, { t, object: o.id, fix: 'Check its pose/clip, or place it on the prop it stands on.' });
      if (b.min.y < -GROUND_EPS.sink && once('sink:' + o.id)) add('warning', 'SINKING', `"${o.id}" is ${(-b.min.y).toFixed(2)} m below the ground at ${t}s.`, { t, object: o.id, fix: 'Check its pose/clip; feet should touch y = 0.' }); }
    // people overlapping each other
    for (let i = 0; i < actors.length; i++) for (let j = i + 1; j < actors.length; j++) {
      const a = boxes.get(actors[i].o.id), b = boxes.get(actors[j].o.id); if (!a || !b || inVehicle(a) || inVehicle(b)) continue;
      const ca = a.getCenter(new THREE.Vector3()), cb = b.getCenter(new THREE.Vector3()), d = Math.hypot(ca.x - cb.x, ca.z - cb.z);
      if (d < MIN_APART && once(`hit:${actors[i].o.id}:${actors[j].o.id}`)) add('warning', 'ACTORS_INTERSECT', `"${actors[i].o.id}" and "${actors[j].o.id}" overlap (${d.toFixed(2)} m apart) at ${t}s.`, { t, object: actors[i].o.id, fix: 'Move one of them, or add distance between their paths.' }); }
    // camera: subject in frame, camera not inside solids
    const cam = stage.camera, subjects = [...actors.map((a) => a.rig.root), ...vehicles.map((v) => v.rig.root)];
    if (subjects.length) { let seeing = 0; const v3 = new THREE.Vector3();
      for (const s of subjects) { new THREE.Box3().setFromObject(s).getCenter(v3); v3.project(cam); if (v3.z > -1 && v3.z < 1 && Math.abs(v3.x) < 1.02 && Math.abs(v3.y) < 1.02) seeing++; }
      if (!seeing && once('nosubject:' + Math.floor(t))) add('warning', 'CAMERA_NO_SUBJECT', `No character or vehicle is in frame at ${t}s.`, { t, fix: 'Aim the camera at an actor (follow/cut look) or change the shot timing.' }); }
    for (const { o, rig } of solids) { const sb = new THREE.Box3().setFromObject(rig.root); if (sb.max.y - sb.min.y > 1.5 && !/^proc-(bridge|tunnel)/.test(o.glb || '') && sb.containsPoint(cam.position) && once('camin:' + o.id)) add('warning', 'CAMERA_INSIDE_OBJECT', `The camera is inside "${o.id}" at ${t}s.`, { t, object: o.id, fix: 'Move the camera outside it or change the follow offset.' }); }
  }

  // ---- destruction and knock-down commands
  for (const c of p.breaks || []) {
    if (c.t >= actionTime(p, p.duration)) add('warning', 'BREAK_AFTER_END', `"${c.who}" is set to break at ${c.t}s, after the scene ends (${p.duration}s).`, { t: c.t, object: c.who, fix: 'Move the break earlier or lengthen the scene.' });
    else if (!(stage.breakT && stage.breakT.has(c.who))) add('warning', 'BREAK_NOT_BUILT', `"${c.who}" did not produce any fragments (its model may still be loading or has no size).`, { t: c.t, object: c.who, fix: 'Check the build warnings and that the prop exists.' });
  }
  for (const o of p.objects) if (o.breakable && !(stage.breakT && stage.breakT.has(o.id))) add('info', 'BREAKABLE_UNTOUCHED', `"${o.id}" is breakable but no explosion reaches it, so it never breaks.`, { object: o.id, fix: 'Add an explosion fx within its radius, or a "break" command.' });
  for (const c of p.ragdolls || []) if (c.t >= actionTime(p, p.duration)) add('warning', 'RAGDOLL_AFTER_END', `"${c.who}" is set to be knocked down at ${c.t}s, after the scene ends.`, { t: c.t, object: c.who, fix: 'Move it earlier or lengthen the scene.' });

  // ---- audio
  const auds = p.audio || [];
  for (const a of auds) {
    if (!a.id && !a.path) { add('error', 'AUDIO_NO_SOURCE', `An audio cue at ${a.t}s has neither id nor file.`, { t: a.t }); continue; }
    if (a.id && !a.path && !hasAudio(a.id)) add('error', 'AUDIO_MISSING', `Audio "${a.id}" is not in the asset catalog.`, { t: a.t, fix: 'Use toonstudio_find kind=sound to find a valid id.' + didYouMean(catalog, 'sound', a.id) });
    if (a.t > actionTime(p, p.duration)) add('warning', 'AUDIO_AFTER_END', `Audio "${a.id || a.path}" starts at ${a.t}s, after the scene ends (${p.duration}s).`, { t: a.t });
    if (a.t < 0) add('error', 'AUDIO_NEGATIVE', `Audio "${a.id || a.path}" has a negative start time.`, { t: a.t });
    if ((a.vol ?? 1) > 1.5) add('warning', 'AUDIO_LOUD', `Audio "${a.id || a.path}" has volume ${a.vol}; loud sounds can clip.`, { t: a.t, fix: 'Keep volumes at or below 1.' });
  }
  if (p.duck) {                                              // ducking only does something if there is dialogue (or explicit windows) AND a sound to dip
    const dk = typeof p.duck === 'object' ? p.duck : {}, hasSpeech = Object.values(p.speech || {}).some((l) => l.length), hasWin = Array.isArray(dk.windows) && dk.windows.length;
    if (!hasSpeech && !hasWin) add('info', 'DUCK_NO_TRIGGER', 'Ducking is on but the scene has no dialogue and no "windows", so nothing is ever lowered.', { fix: 'Add a "say" line, or give duck.windows like [[3,5]].' });
    else if (!auds.length) add('info', 'DUCK_NO_AUDIO', 'Ducking is on but the scene has no music or sound effects to lower.', { fix: 'Add a music track or sounds, or remove "duck".' });
  }
  const loops = auds.filter((a) => a.loop && !a.dur).length;
  if (loops > 6) add('warning', 'AUDIO_CROWDED', `${loops} looping sounds play at once; the mix may be muddy or clip.`, { fix: 'Remove or lower some loops.' });
  const total = auds.reduce((s, a) => s + (a.loop ? 0.4 : 0.15) * Math.min(1.5, a.vol ?? 1), 0);
  if (total > 4) add('info', 'AUDIO_DENSE', 'A lot of simultaneous sound sources; check the balance by listening.');

  // ---- build warnings and memory
  for (const w of stage.warnings || []) add('warning', 'STAGE_WARNING', String(w));
  try { const m = stage.renderer.info.memory; if (m.textures > 400 || m.geometries > 3000) add('warning', 'MEMORY_HIGH', `${m.textures} textures and ${m.geometries} geometries are loaded.`, { fix: 'Remove unused props or split the film into scenes.' }); } catch (e) { /* renderer info unavailable */ }
  api.seek(Math.min(S.t, p.duration), true);
  return issues;
}

// world-space size of a built object, in engine units: { size:[x,y,z], min:[..], max:[..] }  (used by tests and tools)
export function boundsOf(rig) {
  const b = new THREE.Box3().setFromObject(rig.root), s = b.getSize(new THREE.Vector3());
  return { size: [s.x, s.y, s.z], min: b.min.toArray(), max: b.max.toArray() };
}

export function summarize(issues) {
  const n = (s) => issues.filter((i) => i.severity === s).length;
  return { ok: n('error') === 0, errors: n('error'), warnings: n('warning'), info: n('info'), issues };
}

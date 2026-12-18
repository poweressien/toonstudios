// Scene Script: a JSON recipe that builds a whole cartoon with the motion library.
// This is the bridge for having Claude write scenes: Claude outputs this JSON, you paste it in.
import { newProject, addObject, findObject, cameraCut, cameraMove, resetCamera } from './model.js';
import { applyMotion, MOTIONS, PROP_MOTIONS } from './motions.js';
import { setKey, evalPose, defsFor, getKeys } from './anim.js';
import { SETS } from './sets.js';
import { PREFABS, expandPrefab } from './prefabs.js';
import { ACTOR_MOTIONS } from './amotions.js';
import { videos } from './video.js';

function camVals(c) {
  const v = {};
  if (c.pos) { v.cx = c.pos[0]; v.cy = c.pos[1]; v.cz = c.pos[2]; }
  if (c.look) { v.tx = c.look[0]; v.ty = c.look[1]; v.tz = c.look[2]; }
  if (c.fov != null) v.fov = c.fov;
  return v;
}

export function runScript(script) {
  if (typeof script === 'string') script = JSON.parse(script);
  const set = SETS[script.set] ? script.set : 'kitchen';
  const p = newProject(set);
  if (script.name) p.name = script.name;
  if (script.fps) p.fps = script.fps;
  if (script.duration) p.duration = script.duration;
  if (script.width) p.width = script.width;
  if (script.height) p.height = script.height;
  if (script.footsteps) p.footsteps = ['concrete', 'gravel', 'wood'].includes(script.footsteps) ? script.footsteps : 'concrete';   // automatic footsteps on walk/run: true | "wood" | "gravel" | "concrete"
  if (script.twos != null) p.twos = !!script.twos;
  if (Array.isArray(script.fade)) p.fade = [+script.fade[0] || 0, +script.fade[1] || 0];     // [fade in s, fade out s] (to black, in exports)
  if (script.look && typeof script.look === 'object') p.look = { sky: script.look.sky || null, grade: script.look.grade || null, vignette: +script.look.vignette || 0, bars: +script.look.bars || 0 };
  if (Array.isArray(script.captions)) p.captions = script.captions.filter((c) => c && c.text).map((c) => ({ t: +c.t || 0, dur: +c.dur || 2, text: String(c.text), pos: c.pos === 'top' ? 'top' : 'bottom' }));

  // IMPORTED VIDEO. "backdrop": a video behind the 3D people: {"video":"street.mp4","at":0,"off":0,"dur":8,"vol":1,"audio":true}
  // "clip": a scene that is only a piece of an imported video (a cut-in): {"video":"news.mp4","from":3,"to":9,"vol":1}
  const videoWarn = [];
  if (script.clip && script.clip.video) {
    const c = script.clip, from = +c.from || 0, to = +c.to || 0;
    p.backdrop = { video: String(c.video), at: 0, off: from, dur: to > from ? to - from : null, vol: c.vol ?? 1, audio: c.audio !== false, full: true };
    if (to > from) p.duration = to - from;
    p.set = 'stage';
  } else if (script.backdrop && script.backdrop.video) {
    const b = script.backdrop;
    p.backdrop = { video: String(b.video), at: +b.at || 0, off: +b.off || 0, dur: b.dur ? +b.dur : null, vol: b.vol ?? 1, audio: b.audio !== false, full: false, keepSet: !!b.keepSet };
  }
  if (p.backdrop) videoWarn.push({ video: p.backdrop.video });
  for (const c of script.cast || []) addObject(p, { ...c, kind: 'critter' });
  for (const o of script.props || []) addObject(p, { ...o, kind: 'prop' });
  const prefabWarn = [];
  for (const f of script.prefabs || []) {      // ready-made set layouts, see prefabs.js
    const items = expandPrefab(f);
    if (!items) { prefabWarn.push(`unknown prefab "${f.id || f.prefab}" (known: ${Object.keys(PREFABS).join(', ')})`); continue; }
    for (const o of items) addObject(p, { ...o, kind: 'prop' });
  }
  // sound: [{ "t":0, "id":"daybreak", "vol":0.4, "loop":true }]  (id from the asset kit catalog, or "file":"music/x.ogg")
  p.audio = (script.audio || []).map((a) => ({ t: a.t || 0, id: a.id || a.sfx || a.music, path: a.file || a.path, vol: a.vol ?? a.volume, loop: !!a.loop, dur: a.dur || undefined }));

  const warnings = [...prefabWarn];
  for (const w of videoWarn) if (!videos.has(w.video)) warnings.push(`video "${w.video}" is not imported in ToonStudio yet: the user must press "Import video…" (left panel, Sound) and pick that file. Imported: ${[...videos.keys()].join(', ') || 'none'}.`);
  // Commands run in listed order. Start time: explicit "t", or "after":"<id>" (+ optional "gap"),
  // or by default right after that same object's previous motion ends.
  const cursor = {};
  const tl = script.timeline || [];
  p.cursors = cursor;
  for (const cmd of tl) {
    let t = cmd.t;
    if (t == null) t = (cursor[cmd.after || cmd.who] || 0) + (cmd.gap || 0);
    else if (cmd.gap) t += cmd.gap;
    t = Math.max(0, t);
    try {
      if (cmd.who === 'camera') {
        const v = camVals(cmd);
        if (cmd.do === 'shake') {
          const d = cmd.dur || 0.6;
          setKey(p, 'camera', 'shake', t, cmd.amount ?? 1, 'out');
          setKey(p, 'camera', 'shake', t + d, 0, 'ease');
        } else if (cmd.do === 'cut') cameraCut(p, t, v);
        else cameraMove(p, t, cmd.dur ?? 1, v, cmd.ease || 'ease');
        continue;
      }
      if (cmd.do === 'fx') {
        (p.fx = p.fx || []).push({ type: cmd.type || 'explosion', t, at: cmd.at, on: cmd.on || cmd.who, y: cmd.y, radius: cmd.radius, strength: cmd.strength });
        if (cmd.type === 'explosion' && cmd.shake !== false) { /* camera shake comes from the explosion itself */ }
        continue;
      }
      if (cmd.do === 'sound' || cmd.do === 'sfx') {
        p.audio.push({ t, id: cmd.id || cmd.sfx, path: cmd.file, vol: cmd.vol, loop: !!cmd.loop });
        continue;
      }
      const o = findObject(p, cmd.who);
      if (!o) { warnings.push(`t=${t}: unknown object "${cmd.who}"`); continue; }
      const reg = o.avatar ? ACTOR_MOTIONS : o.kind === 'critter' ? MOTIONS : PROP_MOTIONS;
      if (cmd.do === 'set' || cmd.do === 'key') {
        const defs = defsFor(o.kind);
        const pose = evalPose(p, o.id, o.kind, t);
        const d = cmd.dur || 0;
        for (const ch of Object.keys(cmd.ch || {})) {
          if (!defs.find((x) => x.id === ch)) { warnings.push(`unknown channel "${ch}"`); continue; }
          if (d > 0) setKey(p, o.id, ch, t, pose[ch], cmd.ease || 'ease');
          setKey(p, o.id, ch, t + d, cmd.ch[ch], cmd.ease || 'ease');
        }
        cursor[o.id] = t + d;
        continue;
      }
      if (cmd.do === 'anim' && o.glb) {          // switch an animated prop's clip: {"who":"horse","do":"anim","clip":"Gallop"}
        (o.animTrack = o.animTrack || []).push({ t, clip: cmd.clip }); o.animTrack.sort((a, b) => a.t - b.t);
        continue;
      }
      if (cmd.do === 'travel' && o.glb) {        // animated prop walks to a point, facing it: {"who":"horse","do":"travel","to":[x,z],"speed":2,"clip":"Walk","end":"Idle"}
        const pose = evalPose(p, o.id, o.kind, t), to = cmd.to || [pose.px, pose.pz];
        const dx = to[0] - pose.px, dz = to[1] - pose.pz, dist = Math.hypot(dx, dz), sp = cmd.speed || 2.5;
        const d = dist > 0.01 ? dist / sp : 0;
        if (d > 0) {
          setKey(p, o.id, 'ry', t, Math.atan2(dx, dz) * 180 / Math.PI, 'linear');
          setKey(p, o.id, 'px', t, pose.px, 'linear'); setKey(p, o.id, 'pz', t, pose.pz, 'linear');
          setKey(p, o.id, 'px', t + d, to[0], 'linear'); setKey(p, o.id, 'pz', t + d, to[1], 'linear');
          (o.animTrack = o.animTrack || []).push({ t, clip: cmd.clip || 'Walk' }, { t: t + d, clip: cmd.end || 'Idle' }); o.animTrack.sort((a, b) => a.t - b.t);
        }
        cursor[o.id] = t + d;
        continue;
      }
      if (cmd.do === 'look') {                 // head turns to a person/prop id or a point [x,y,z]; target:null ends it
        (p.looks = p.looks || []).push({ who: o.id, t, dur: cmd.dur ?? 0.4, target: cmd.target ?? cmd.at ?? null, w: cmd.weight ?? 0.85 });
        continue;
      }
      if (cmd.do === 'reach' || cmd.do === 'point') {   // arm reaches a person/prop id or a point; target:null lowers it
        (p.iks = p.iks || []).push({ who: o.id, t, dur: cmd.dur ?? 0.5, hand: cmd.hand === 'l' || cmd.hand === 'left' ? 'l' : 'r', target: cmd.target ?? cmd.at ?? null, hold: cmd.hold ?? null, w: cmd.weight ?? 1 });
        continue;
      }
      let name = cmd.do;
      if (!reg[name]) { warnings.push(`t=${t}: "${o.id}" has no motion "${name}"`); continue; }
      cursor[o.id] = applyMotion(p, o.id, o.kind, name, t, cmd);
    } catch (e) {
      warnings.push(`t=${t} ${cmd.who} ${cmd.do}: ${e.message}`);
    }
  }

  for (const c of script.camera || []) {
    const v = camVals(c);
    if (c.cut || c.do === 'cut') cameraCut(p, c.t || 0, v);
    else if ((c.t || 0) === 0 && !c.dur) { for (const k of Object.keys(v)) setKey(p, 'camera', k, 0, v[k]); }
    else cameraMove(p, c.t || 0, c.dur ?? 1, v, c.ease || 'ease');
    if (c.shake) { setKey(p, 'camera', 'shake', c.t || 0, c.shake, 'out'); setKey(p, 'camera', 'shake', (c.t || 0) + (c.shakeDur || 0.6), 0, 'ease'); }
  }
  for (const f of script.fx || []) (p.fx = p.fx || []).push({ type: f.type || 'explosion', t: +f.t || 0, at: f.at, on: f.on, y: f.y, radius: f.radius, strength: f.strength });
  if (p.fx) {   // resolve positions: "at":[x,z] or [x,y,z], or "on":"<id>" (where that object is at time t)
    const pos = (id, t) => { const o = findObject(p, id); if (!o) return null; const q = evalPose(p, id, o.kind, t); return [q.px, q.py, q.pz]; };
    p.fx = p.fx.map((f) => {
      let position = Array.isArray(f.at) ? (f.at.length === 2 ? [f.at[0], f.y ?? 0.4, f.at[1]] : f.at.slice()) : null;
      if (!position && f.on) { const q = pos(f.on, f.t); if (q) position = [q[0], q[1] + (f.y ?? (f.type === 'muzzle' ? 1.3 : 0.4)), q[2]]; else warnings.push(`fx: unknown object "${f.on}"`); }
      if (!position) { warnings.push('fx needs "at" or "on"'); return null; }
      return { type: f.type, t: f.t, position, radius: f.radius, strength: f.strength };
    }).filter(Boolean);
  }
  const endAll = Math.max(0, ...Object.values(cursor));
  if (!script.duration && endAll + 0.5 > p.duration) p.duration = Math.ceil((endAll + 0.5) * 2) / 2;
  delete p.cursors;
  p.warnings = warnings;
  return { project: p, warnings, cursors: cursor };
}

export const SCRIPT_HELP = `{
  "name": "My scene", "set": "kitchen", "fps": 24, "duration": 8,
  "cast":  [ { "id": "cat", "species": "cat", "name": "Cat", "at": [-8, 0], "face": 90 } ],
  "props": [ { "id": "peel", "type": "peel", "at": [2.5, 0.4] } ],
  "timeline": [
    { "t": 0.4, "who": "cat", "do": "take" },
    { "who": "cat", "do": "run", "to": [6, 0] },
    { "who": "mouse", "do": "laugh", "after": "cat", "gap": -0.5 }
  ],
  "camera": [ { "t": 0, "pos": [0, 5, 17], "look": [0, 2, 0], "fov": 40 } ]
}`;

// A film: {"scenes":[ {scene}, {scene}, ... ], "fps":24, "width":1280, "height":720}. Top-level fps/width/height/twos are defaults for every scene.
export function runAny(script) {
  if (typeof script === 'string') script = JSON.parse(script);
  if (!Array.isArray(script.scenes)) { const r = runScript(script); return { projects: [r.project], warnings: r.warnings }; }
  const { scenes, ...base } = script, projects = [], warnings = [];
  scenes.forEach((sc, i) => {
    const r = runScript({ ...base, name: base.name ? base.name + ' ' + (i + 1) : 'Scene ' + (i + 1), ...sc });
    projects.push(r.project); warnings.push(...r.warnings.map((w) => `scene ${i + 1}: ${w}`));
  });
  if (!projects.length) throw new Error('"scenes" is empty');
  return { projects, warnings };
}

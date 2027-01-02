import { continueFrom, rolling, actDrivers } from './continuity.js';
import { motionCheck, repeatedScenes } from './motioncheck.js';
import { expandActions } from './actions.js';
// Scene Script: a JSON recipe that builds a whole cartoon with the motion library.
// This is the bridge for having Claude write scenes: Claude outputs this JSON, you paste it in.
import { newProject, addObject, findObject, cameraCut, cameraMove, resetCamera } from './model.js';
import { applyMotion, MOTIONS, PROP_MOTIONS } from './motions.js';
import { setKey, evalPose, defsFor, getKeys } from './anim.js';
import { SETS } from './sets.js';
import { PREFABS, expandPrefab } from './prefabs.js';
import { ACTOR_MOTIONS, addGetUps } from './amotions.js';
import { propUnits, vehicleOf } from './bodies.js';
import { rotY } from './bind.js';
import { CAR_SEATS, DOOR_OPEN_DEG } from './procprops.js';
import { seatWorld } from './bind.js';
import { buildWorld } from './shapes.js';
import { actionTime, screenTime } from './timewarp.js';
import { SHOTS } from './cine.js';

const RAD = Math.PI / 180;
import { videos } from './video.js';
import { EXTRA } from './vehicle.js';
import { addShot } from './shots.js';
import { fight } from './fight.js';
import { expandStreet } from './street.js';
import { kit } from './kit.js';
import { expandAssets } from './library.js';
import { addActing } from './acting.js';
import { addGlances } from './lively.js';
import { entryDur, estDur } from './speech.js';

function camVals(c) {
  const v = {};
  if (c.pos) { v.cx = c.pos[0]; v.cy = c.pos[1]; v.cz = c.pos[2]; }
  if (c.look) { v.tx = c.look[0]; v.ty = c.look[1]; v.tz = c.look[2]; }
  if (c.fov != null) v.fov = c.fov;
  return v;
}

// true when a new shot starts so close to the current view that cutting to it would look like a jump
function nearShot(p, t, v) {
  if (t <= 0.05 || v.cx == null || v.tx == null) return false;
  const c = evalPose(p, 'camera', 'camera', t - 0.02);
  const a = [c.tx - c.cx, c.ty - c.cy, c.tz - c.cz], b = [v.tx - v.cx, v.ty - v.cy, v.tz - v.cz];
  const la = Math.hypot(...a) || 1, lb = Math.hypot(...b) || 1;
  const ang = Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / la / lb))) * 180 / Math.PI;
  return ang < 30 && Math.hypot(v.cx - c.cx, v.cy - c.cy, v.cz - c.cz) < la * 0.35 && Math.abs((v.fov ?? c.fov) - c.fov) < 12;
}

export function runScript(script) {
  if (typeof script === 'string') script = JSON.parse(script);
  const assetWarn = [];
  script = expandAssets(script, assetWarn);      // saved custom assets ("asset":"name"), see library.js
  const inKit = (list, id) => !kit.catalog || kit.catalog[list].some((x) => x.id === id);
  script = expandStreet(script, { prop: (id) => inKit('props', id), avatar: (id) => inKit('avatars', id) }, assetWarn);      // "world":{"type":"avenue"}
  script = actDrivers(expandActions(script));
  const set = SETS[script.set] ? script.set : 'kitchen';
  const p = newProject(set);
  if (script.name) p.name = script.name;
  if (script.fps) p.fps = script.fps;
  if (script.duration) p.duration = script.duration;
  if (script.width) p.width = script.width;
  if (script.height) p.height = script.height;
  if (script.footsteps) p.footsteps = ['concrete', 'gravel', 'wood'].includes(script.footsteps) ? script.footsteps : 'concrete';   // automatic footsteps on walk/run: true | "wood" | "gravel" | "concrete"
  if (script.twos != null) p.twos = !!script.twos;
  if (script.lively != null) p.lively = !!script.lively;
  if (script.style) p.style = script.style;    // toon film style: "badguys" | "night" | "storybook" | {preset, outline, grade, widescreen...}  (film level or per scene). Separate from "look" (sky/fog).
  if (Array.isArray(script.fade)) p.fade = [+script.fade[0] || 0, +script.fade[1] || 0];     // [fade in s, fade out s] (to black, in exports)
  if (['draft', 'standard', 'cinema'].includes(script.quality)) p.quality = script.quality;      // render level
  if (script.motionBlur != null) p.motionBlur = Math.max(0, Math.min(1, +script.motionBlur));
  if (script.duck) p.duck = script.duck;                       // audio ducking, see duck.js
  if (script.look && typeof script.look === 'object') p.look = { sky: script.look.sky || null, grade: script.look.grade || null, vignette: +script.look.vignette || 0, bars: +script.look.bars || 0, fog: script.look.fog, faceFill: script.look.faceFill, grain: script.look.grain != null ? +script.look.grain : undefined, glow: script.look.glow != null ? +script.look.glow : undefined };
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
  for (const o of script.props || []) {          // "repeat":{"n":5,"step":[8,0],"turn":0,"colors":["#hex",...]} clones the prop n times as id_0..id_n-1 (each independently editable)
    if (!o.repeat) { addObject(p, { ...o, kind: 'prop' }); continue; }
    const R = o.repeat, n = R.n || 2, st = R.step || [5, 0], at0 = o.at || [0, 0];
    for (let i = 0; i < n; i++) { const { repeat, ...rest } = o; addObject(p, { ...rest, id: `${o.id}_${i}`, at: [at0[0] + st[0] * i, at0[1] + st[1] * i], face: (o.face || 0) + (R.turn || 0) * i, color: R.colors ? R.colors[i % R.colors.length] : o.color, kind: 'prop' }); }
  }
  for (const w of (script.world ? [].concat(script.world) : [])) for (const o of buildWorld(w, w.id || 'w')) addObject(p, o);   // world builder (shapes.js)
  const prefabWarn = [];
  for (const f of script.prefabs || []) {      // ready-made set layouts, see prefabs.js
    const items = expandPrefab(f);
    if (!items) { prefabWarn.push(`unknown prefab "${f.id || f.prefab}" (known: ${Object.keys(PREFABS).join(', ')})`); continue; }
    for (const o of items) addObject(p, { ...o, kind: 'prop' });
  }
  // sound: [{ "t":0, "id":"daybreak", "vol":0.4, "loop":true }]  (id from the asset kit catalog, or "file":"music/x.ogg")
  p.audio = (script.audio || []).map((a) => ({ t: a.t || 0, id: a.id || a.sfx || a.music, path: a.file || a.path, vol: a.vol ?? a.volume, loop: !!a.loop, dur: a.dur || undefined, offset: +a.offset || 0 }));

  const warnings = [...assetWarn, ...prefabWarn];
  const shots = [];
  for (const w of videoWarn) if (!videos.has(w.video)) warnings.push(`video "${w.video}" is not imported in ToonStudio yet: the user must press "Import video…" (left panel, Sound) and pick that file. Imported: ${[...videos.keys()].join(', ') || 'none'}.`);
  // Commands run in listed order. Start time: explicit "t", or "after":"<id>" (+ optional "gap"),
  // or by default right after that same object's previous motion ends.
  const cursor = {};
  const tl = (script.timeline || []).flatMap((c) => {
    if (c.do !== 'throw') return [c];
    const t = c.t || 0;
    return [{ who: c.who, do: 'reach', hand: 'r', target: c.target, t, dur: 0.3 },
      { who: c.target, do: 'ragdoll', t: t + 0.45, push: c.push || [1, 0], force: c.force ?? 11, lift: c.lift ?? 6, dur: c.dur ?? 3, recover: c.recover ?? true },
      { who: c.who, do: 'reach', target: null, t: t + 0.6 }];
  });
  const framingTimes = [];                    // when each new camera shot starts: a live shot (ots, frame, dollyzoom) ends there
  const liveNow = (t) => { const s = (p.shots || []).filter((x) => x.t <= t).pop(); return s && !framingTimes.some((x) => x > s.t && x <= t) ? s : null; };
  p.cursors = cursor;
  for (const cmd of tl) {
    let t = cmd.t;
    if (t == null) t = (cursor[cmd.after || cmd.who] || 0) + (cmd.gap || 0);
    else if (cmd.gap) t += cmd.gap;
    t = Math.max(0, t);
    try {
      if (cmd.who === 'camera') {
        const v = camVals(cmd);
        if (cmd.do === 'shot') { framingTimes.push(t); shots.push([cmd, t]); cursor.camera = t + (cmd.dur || 3); continue; }   // framed last, once everyone has moved
        if (cmd.do === 'slowmo' || cmd.do === 'speed') {
          // {"who":"camera","do":"slowmo","t":3,"dur":1,"rate":0.25,"ramp":0.25}  the action between t and t+dur plays at "rate" (2 = double speed), easing over "ramp"
          const d = cmd.dur || 1, rate = Math.max(0.05, Math.min(8, cmd.rate ?? 0.3));
          (p.warp = p.warp || []).push({ t, dur: d, rate, ramp: Math.max(0, Math.min(d / 2, cmd.ramp ?? 0.25)) });
          continue;
        }
        if (cmd.do === 'focus') {
          // {"who":"camera","do":"focus","target":"ade"|[x,y,z]|9,"t":0,"dur":0.8,"blur":0.5}  depth of field; a later focus racks across; "off":true ends it
          if (typeof cmd.target === 'string' && !findObject(p, cmd.target)) { warnings.push(`t=${t}: camera focus: unknown target "${cmd.target}"`); continue; }
          (p.focus = p.focus || []).push({ t, dur: cmd.dur || 0, target: cmd.target, off: !!cmd.off, blur: Math.max(0, Math.min(1, cmd.blur ?? 0.5)) });
          p.focus.sort((a, b) => a.t - b.t);
          continue;
        }
        if (cmd.do === 'ots' || cmd.do === 'frame' || cmd.do === 'dollyzoom' || cmd.do === 'selfie') {
          // {"who":"camera","do":"ots","from":"ade","to":"bola","side":"right"}   {"who":"camera","do":"frame","target":"ade"|["ade","bola"],"shot":"close","angle":20}
          // {"who":"camera","do":"dollyzoom","target":"ade","t":2,"dur":3,"from":50,"fov":18}
          const ids = cmd.do === 'ots' ? [cmd.from, cmd.to] : [].concat(cmd.target);
          const missing = ids.filter((id) => !findObject(p, id));
          if (missing.length) { warnings.push(`t=${t}: camera ${cmd.do}: unknown target "${missing.join('", "')}"`); continue; }
          if (cmd.shot && !SHOTS[cmd.shot]) warnings.push(`t=${t}: camera ${cmd.do}: unknown shot "${cmd.shot}" (known: ${Object.keys(SHOTS).join(', ')})`);
          const first = findObject(p, ids[0]);
          (p.shots = p.shots || []).push({ do: cmd.do, t, dur: cmd.dur || (cmd.do === 'dollyzoom' ? 3 : 0), end: cmd.do !== 'dollyzoom' && cmd.dur ? t + cmd.dur : null,
            from: cmd.from, to: cmd.to, target: cmd.target, side: cmd.side, dist: cmd.dist, offset: cmd.offset, shot: cmd.shot, angle: cmd.angle, fov: cmd.fov, avoid: cmd.avoid ?? (cmd.do === 'selfie' ? false : undefined), facing: evalPose(p, first.id, first.kind, t).ry || 0 });
          p.shots.sort((a, b) => a.t - b.t); framingTimes.push(t);
          continue;
        }
        if (cmd.do === 'crashzoom' && liveNow(t)) { const s = liveNow(t); (s.punch = s.punch || []).push({ t, dur: cmd.dur || 0.25, fov: cmd.fov ?? 14 }); }
        const afterLive = !!liveNow(t);
        if (!['shake', 'handheld', 'crashzoom'].includes(cmd.do)) framingTimes.push(t);
        if (cmd.do === 'shake') {
          const d = cmd.dur || 0.6;
          setKey(p, 'camera', 'shake', t, cmd.amount ?? 0.25, 'out');
          setKey(p, 'camera', 'shake', t + d, 0, 'ease');
        } else if (cmd.do === 'follow') {
          // chase camera: {"who":"camera","do":"follow","target":"car","t":0,"dur":6,"off":[0,3,-10],"lookoff":[0,1.2,2]}
          // offsets are in the target's own frame (z = the way it faces) unless "rel":false. Sampled from the target's keys, so list it AFTER the target's travel/walk.
          const tg = findObject(p, cmd.target);
          if (!tg) { warnings.push(`t=${t}: camera follow: unknown target "${cmd.target}"`); continue; }
          const dur = cmd.dur || 4, step = cmd.step || 0.2, off = cmd.off || [0, 3, -10], lo = cmd.lookoff || [0, 1.2, 0], rel = cmd.rel !== false;
          for (let tt = 0; tt <= dur + 1e-6; tt += step) {
            const T = t + tt, q = evalPose(p, tg.id, tg.kind, T), a = (q.ry || 0) * RAD;
            const [ox, oz] = rel ? rotY(off[0], off[2], a) : [off[0], off[2]], [lx, lz] = rel ? rotY(lo[0], lo[2], a) : [lo[0], lo[2]];
            const vals = { cx: q.px + ox, cy: (q.py || 0) + off[1], cz: q.pz + oz, tx: q.px + lx, ty: (q.py || 0) + lo[1], tz: q.pz + lz };
            if (cmd.fov != null) vals.fov = cmd.fov;
            if (tt === 0 && cmd.glide !== true) cameraCut(p, T, vals);        // hard-start the shot at t (without this the camera drifted in from the previous shot)
            else for (const k of Object.keys(vals)) setKey(p, 'camera', k, T, vals[k], 'linear');
          }
        } else if (cmd.do === 'orbit') {
          // {"who":"camera","do":"orbit","t":2,"dur":4,"center":[x,y,z],"radius":8,"h":3,"from":0,"to":120,"fov":38}  smooth circle around a point (degrees; 0 = +z side)
          const c = cmd.center || [0, 1.5, 0], r = cmd.radius ?? 8, h = cmd.h ?? 3, a0 = (cmd.from ?? 0) * RAD, a1 = (cmd.to ?? 90) * RAD, dur = cmd.dur || 4;
          for (let tt = 0; tt <= dur + 1e-6; tt += 0.1) {
            const u = Math.min(1, tt / dur), w = cmd.ease === 'linear' ? u : u * u * (3 - 2 * u), a = a0 + (a1 - a0) * w;
            const vals = { cx: c[0] + Math.sin(a) * r, cy: h, cz: c[2] + Math.cos(a) * r, tx: c[0], ty: c[1], tz: c[2] };
            if (cmd.fov != null) vals.fov = cmd.fov;
            if (tt === 0) cameraCut(p, t, vals); else for (const k of Object.keys(vals)) setKey(p, 'camera', k, t + tt, vals[k], 'linear');
          }
        } else if (cmd.do === 'sweep') {
          // {"who":"camera","do":"sweep","t":2,"dur":3,"from":{"pos":[..],"look":[..],"fov":40},"to":{"pos":[..],"look":[..],"fov":34}}  crane / dolly / push-in in one command
          if (cmd.cut === true || afterLive || !nearShot(p, t, camVals(cmd.from || {}))) cameraCut(p, t, camVals(cmd.from || {}));   // a tiny jump reads as a glitch: glide instead
          cameraMove(p, t, cmd.dur || 3, camVals(cmd.to || {}), cmd.ease || 'ease');
        } else if (cmd.do === 'whip') {
          // fast whip-pan to a new view with blur-like shake: {"who":"camera","do":"whip","t":4,"pos":[..],"look":[..],"dur":0.3}
          const d = cmd.dur || 0.3; cameraMove(p, t, d, v, 'in'); setKey(p, 'camera', 'shake', t, cmd.amount ?? 1.2, 'out'); setKey(p, 'camera', 'shake', t + d + 0.15, 0, 'ease');
        } else if (cmd.do === 'crashzoom') {
          // sudden punch-in on a reaction: {"who":"camera","do":"crashzoom","t":5,"fov":14,"dur":0.25}
          const d = cmd.dur || 0.25; cameraMove(p, t, d, { fov: cmd.fov ?? 14, ...(cmd.look ? { tx: cmd.look[0], ty: cmd.look[1], tz: cmd.look[2] } : {}) }, 'in'); setKey(p, 'camera', 'shake', t + d, cmd.amount ?? 0.8, 'out'); setKey(p, 'camera', 'shake', t + d + 0.4, 0, 'ease');
        } else if (cmd.do === 'handheld') {
          // steady handheld wobble for dur seconds: {"who":"camera","do":"handheld","t":0,"dur":6,"amount":0.35}
          setKey(p, 'camera', 'shake', t, cmd.amount ?? 0.3, 'hold'); setKey(p, 'camera', 'shake', t + (cmd.dur || 4), 0, 'ease');
        } else if (cmd.do === 'cut') cameraCut(p, t, v);
        else cameraMove(p, t, cmd.dur ?? 1, v, cmd.ease || 'ease');
        continue;
      }
      if (cmd.do === 'fly') {
        const o = findObject(p, cmd.who);
        if (!o || !Array.isArray(cmd.to) || cmd.to.length !== 3) { warnings.push('fly needs "who" and "to": [x,y,z]'); continue; }
        const a = evalPose(p, o.id, o.kind, t), d = cmd.dur ?? 1.5, N = 12;
        for (let i = 0; i <= N; i++) {
          const k = i / N, e = cmd.ease === 'linear' ? k : k * k * (3 - 2 * k), T = t + d * k;
          setKey(p, o.id, 'px', T, a.px + (cmd.to[0] - a.px) * e, 'linear');
          setKey(p, o.id, 'py', T, a.py + (cmd.to[1] - a.py) * e + Math.sin(Math.PI * k) * (cmd.arc || 0), 'linear');
          setKey(p, o.id, 'pz', T, a.pz + (cmd.to[2] - a.pz) * e, 'linear');
        }
        continue;
      }
      if (cmd.do === 'fx') {
        (p.fx = p.fx || []).push({ type: cmd.type || 'explosion', t, at: cmd.at, on: cmd.on || cmd.who, y: cmd.y, to: cmd.to, radius: cmd.radius, strength: cmd.strength, dur: cmd.dur, count: cmd.count, color: cmd.color });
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
      if (cmd.do === 'attach') {                // prop rides an actor's bone: {"who":"case","do":"attach","to":"chidi","bone":"rhand","off":[0,0,0.02],"anchor":"top"}
        const holder = findObject(p, cmd.to);
        if (!holder) { warnings.push(`t=${t}: attach: unknown "to" object "${cmd.to}"`); continue; }
        if (o.avatar) { warnings.push(`t=${t}: attach: "who" must be the PROP being carried, "to" the person`); continue; }
        const q = evalPose(p, o.id, o.kind, t);
        for (const ch of ['px', 'py', 'pz', 'ry']) setKey(p, o.id, ch, t, q[ch] ?? 0, 'hold');       // keep it where it lies until the hand takes it
        (p.attach = p.attach || []).push({ who: o.id, to: holder.id, bone: cmd.bone || 'rhand', off: cmd.off || [0, 0, 0], rot: cmd.rot ?? 0, mode: cmd.mode || 'upright', anchor: cmd.anchor || (holder.avatar ? 'top' : 'bottom'), carry: cmd.carry, blend: cmd.blend ?? 0.25, t });
        p.attach.sort((a, b) => a.t - b.t);
        continue;
      }
      if (cmd.do === 'detach' || cmd.do === 'drop') {   // let go: {"who":"case","do":"detach","at":[x,z]}  (default: on the floor in front of the holder)
        const prev = (p.attach || []).filter((e) => e.who === o.id && e.to && e.t <= t).pop();
        let at = cmd.at;
        if (!at && prev) { const hq = evalPose(p, prev.to, 'critter', t), a = (hq.ry || 0) * RAD; at = [hq.px + Math.sin(a) * 0.9, hq.pz + Math.cos(a) * 0.9]; }
        (p.attach = p.attach || []).push({ who: o.id, to: null, t });
        p.attach.sort((a, b) => a.t - b.t);
        if (at) { setKey(p, o.id, 'px', t, at[0], 'hold'); setKey(p, o.id, 'pz', t, at[1], 'hold'); setKey(p, o.id, 'py', t, cmd.y ?? 0, 'hold'); }
        continue;
      }
      if (cmd.do === 'destroy' && (o.glb === 'proc-shape' || o.parts || o.preset)) {               // {"who":"tower","do":"destroy","part":"*","t":3,"force":5,"fade":3}  parts blast apart + dust/sparks/shockwave; works on proc-shape props
        (p.destroys = p.destroys || []).push({ who: o.id, part: cmd.part || '*', t, force: cmd.force, lift: cmd.lift, center: cmd.center, fade: cmd.fade });
        if (cmd.fx !== false) for (const ty of ['shockwave', 'spark', 'dust']) (p.fx = p.fx || []).push({ type: ty, t, on: o.id, y: 1, dur: ty === 'dust' ? 3 : undefined, strength: 0.7 });
        continue;
      }
      if (cmd.do === 'fall') {                  // {"who":"ade","do":"fall","t":2,"dir":"back|forward|left|right","dist":1.5,"dur":0.7,"flail":1,"rise":5}  knocked down / stunt fall (rise = time he starts getting up)
        (p.falls = p.falls || []).push({ who: o.id, t, dir: cmd.dir, dist: cmd.dist, dur: cmd.dur, flail: cmd.flail, rise: cmd.rise, riseDur: cmd.riseDur });
        p.audio.push({ t: t + (cmd.dur ?? 0.7) * 0.95, id: cmd.sfx || 'body-fall', vol: 0.8 });
        (p.fx = p.fx || []).push({ type: 'dust', t: t + (cmd.dur ?? 0.7), on: o.id, y: 0.1 });
        continue;
      }
      if (cmd.do === 'shatter' && (o.glb === 'proc-shape' || o.parts || o.preset)) {               // {"who":"shop","do":"shatter","part":"window"|"*"|"@group","t":3,"force":3,"dir":1}  glass panes (parts with "glass") burst into shards, with sound
        (p.shatters = p.shatters || []).push({ who: o.id, part: cmd.part || '*', t, force: cmd.force, dir: cmd.dir, fade: cmd.fade });
        p.audio.push({ t, id: 'glass-break', vol: cmd.vol ?? 0.8 });
        (p.fx = p.fx || []).push({ type: 'spark', t, on: o.id, y: 1.2, strength: 0.5 });
        continue;
      }
      if (cmd.do === 'express') {               // {"who":"ade","do":"express","mood":"menace","dur":2,"w":1}  (happy sad angry surprised worried smug fear disgust determined menace tired shout laugh wink)
        (p.moods = p.moods || []).push({ who: o.id, mood: cmd.mood || 'neutral', t, dur: cmd.dur ?? 2, w: cmd.w ?? 1 });
        continue;
      }
      if (cmd.do === 'edit') {                  // {"who":"tower","do":"edit","part":"roof","color":"#c00","scale":1.5,"pos":[0,3,0],"rot":[0,45,0],"show":false,"dur":1}  (proc-shape props; part "*" = all)
        (p.edits = p.edits || []).push({ who: o.id, part: cmd.part || '*', t, dur: cmd.dur ?? 0, color: cmd.color, scale: cmd.scale, pos: cmd.pos, rot: cmd.rot, show: cmd.show });
        p.edits.sort((a, b) => a.t - b.t); cursor[o.id] = t + (cmd.dur ?? 0);
        continue;
      }
      if (cmd.do === 'ragdoll' || cmd.do === 'hit' || cmd.do === 'knockdown') {      // {"who":"tunde","do":"hit","t":2,"push":[1,0],"force":7}  (see ragdoll.js)
        const hit = cmd.do !== 'ragdoll';
        (p.ragdolls = p.ragdolls || []).push({ who: o.id, t, dur: cmd.dur ?? (hit ? 2.2 : undefined), push: cmd.push, part: cmd.part, force: cmd.force, lift: cmd.lift, recover: cmd.recover ?? hit, blend: cmd.blend, sound: cmd.sound, land: cmd.land });
        if (cmd.sound !== false) p.audio.push({ t: t + 0.02, id: cmd.hitSound || 'oc-punch-regular', vol: 0.8 });
        continue;
      }
      if (cmd.do === 'break' || cmd.do === 'smash' || cmd.do === 'destroy' || cmd.do === 'shatter') {      // (destroy/shatter on editable shapes are handled above)        // {"who":"table","do":"break","t":3,"type":"wood","from":[2,0],"force":6}  (see destroy.js)
        (p.breaks = p.breaks || []).push({ who: o.id, t, type: cmd.type || (cmd.do === 'shatter' ? 'glass' : 'wood'), from: cmd.on ? { on: cmd.on } : cmd.from, force: cmd.force, pieces: cmd.pieces, tint: cmd.tint, sound: cmd.sound });
        continue;
      }
      if (cmd.do === 'door') {                  // {"who":"car","do":"door","door":"driver","open":true,"dur":0.6}  (proc-car: driver | passenger | rear_left | rear_right)
        const to = cmd.open === false ? 0 : (cmd.angle ?? DOOR_OPEN_DEG);
        (p.doors = p.doors || []).push({ who: o.id, door: cmd.door || 'driver', t, dur: cmd.dur ?? 0.6, to });
        p.doors.sort((a, b) => a.t - b.t); cursor[o.id] = t + (cmd.dur ?? 0.6);
        continue;
      }
      if (cmd.do === 'seat') {                  // actor climbs into a vehicle: {"who":"chidi","do":"seat","car":"car","seat":"driver"}
        const car = findObject(p, cmd.car || cmd.in);
        if (!car || !o.avatar) { warnings.push(`t=${t}: seat needs a realistic actor in "who" and a vehicle prop in "car"`); continue; }
        const veh = vehicleOf(car), seatTable = (veh && veh.seats) || CAR_SEATS;
        {   // He must be AT the door and facing the car before he sits. Without this he slid in sideways from wherever he stood, which read as walking backwards.
          const s0 = cmd.off || seatTable[cmd.seat || 'driver'] || seatTable.driver;
          const door = seatWorld(p, car, [s0[0] + (s0[0] >= 0 ? 0.95 : -0.95), 0, s0[2]], t), q0 = evalPose(p, o.id, 'critter', t);
          if (cmd.walk !== false && !(cmd.door === false && t <= 0.05) && Math.hypot(q0.px - door.x, q0.pz - door.z) > 1.0) {      // door:false at t=0 means "already in the car"
            let te = ACTOR_MOTIONS.walk.fn(p, o.id, t, { to: [door.x, door.z], clip: cmd.walkClip });
            const sw = seatWorld(p, car, s0, t);
            te = ACTOR_MOTIONS.face.fn(p, o.id, te + 0.05, { to: [sw.x, sw.z] }) ?? te;
            t = Math.max(t, te) + 0.1;
          }
        }
        const pos = cmd.off || seatTable[cmd.seat || 'driver'] || seatTable.driver, enter = cmd.dur ?? 0.9;
        if (veh && veh.doors && !cmd.off && cmd.door !== false) {       // the door opens before he gets in and shuts behind him (with sounds)
          const dn = cmd.seat || 'driver', to0 = Math.max(0, t - 0.7);
          (p.doors = p.doors || []).push({ who: car.id, door: dn, t: to0, dur: 0.6, to: DOOR_OPEN_DEG }, { who: car.id, door: dn, t: t + enter + 0.15, dur: 0.5, to: 0 });
          p.doors.sort((a, b) => a.t - b.t);
          if (cmd.sound !== false) p.audio.push({ t: +(to0 + 0.05).toFixed(2), id: 'oc-car-door-open-1' }, { t: +(t + enter + 0.45).toFixed(2), id: 'oc-car-door-close-1' });
        }
        const q = evalPose(p, o.id, 'critter', t);
        for (const ch of ['px', 'pz', 'ry']) setKey(p, o.id, ch, t, q[ch], 'hold');
        (p.seats = p.seats || []).push({ who: o.id, car: car.id, seat: cmd.seat || 'driver', pos, yaw: cmd.yaw || 0, t, enter, lead: cmd.lead ?? enter * 0.35, t1: null, exit: 0.9, act: cmd.act, instant: cmd.door === false && t <= 0.05 });      // already in the car when the film starts
        { const lead = cmd.lead ?? enter * 0.35; cursor[o.id] = ACTOR_MOTIONS.play.fn(p, o.id, t + lead, { clip: cmd.clip || 'sit_chair_idle_neutral_01', dur: enter - lead, then: 'hold', loop: true, fade: cmd.door === false && t <= 0.05 ? 0 : 0.4 }); }
        continue;
      }
      if (cmd.do === 'unseat') {                // actor gets out: {"who":"chidi","do":"unseat","to":[x,z]}  (default: beside the door)
        const e = (p.seats || []).filter((x) => x.who === o.id && x.t1 == null).pop();
        if (!e) { warnings.push(`t=${t}: unseat: "${o.id}" is not seated`); continue; }
        const car = findObject(p, e.car), cq = evalPose(p, car.id, 'prop', t), u = propUnits(car, cq), side = Math.sign(e.pos[0] || 1);
        const veh2 = vehicleOf(car);
        if (veh2 && veh2.doors && e.seat && cmd.door !== false) {
          const to0 = Math.max(0, t - 0.6), exitT = cmd.dur ?? 0.9;
          p.doors = p.doors || []; p.doors.push({ who: car.id, door: e.seat, t: to0, dur: 0.5, to: DOOR_OPEN_DEG }, { who: car.id, door: e.seat, t: t + exitT + 0.3, dur: 0.5, to: 0 }); p.doors.sort((a, b) => a.t - b.t);
          if (cmd.sound !== false) p.audio.push({ t: +(to0 + 0.05).toFixed(2), id: 'oc-car-door-open-1' }, { t: +(t + exitT + 0.7).toFixed(2), id: 'oc-car-door-close-1' });
        }
        let to = cmd.to;
        if (!to) { const [dx, dz] = rotY((e.pos[0] + side * 1.4) * u, e.pos[2] * u, (cq.ry || 0) * RAD); to = [cq.px + dx, cq.pz + dz]; }
        const ry = (cq.ry || 0) + side * 90, exit = cmd.dur ?? 0.9;
        e.t1 = t; e.exit = exit;
        for (const [ch, v] of [['px', to[0]], ['pz', to[1]], ['ry', ry]]) { setKey(p, o.id, ch, t, v, 'hold'); setKey(p, o.id, ch, t + exit, v, 'ease'); }
        cursor[o.id] = ACTOR_MOTIONS.idle.fn(p, o.id, t, { dur: exit });
        continue;
      }
      if (cmd.do === 'groove') {                // dance to a beat: shoulders, spine, head and a free hand; works seated
        (p.grooves = p.grooves || []).push({ who: o.id, t, dur: cmd.dur || 4, bpm: cmd.bpm || 112, amount: cmd.amount ?? 1, hands: cmd.hands });
        continue;
      }
      if (cmd.do === 'climb') {                 // up stairs: "steps" = tread points [[x,y,z],…], the first is the floor at the bottom; "rate" = steps per second
        (p.climbs = p.climbs || []).push({ who: o.id, t, rate: cmd.rate || 2, pts: cmd.steps || [], end: cmd.dur ? t + cmd.dur : null });
        continue;
      }
      if (cmd.do === 'look') {                 // head turns to a person/prop id or a point [x,y,z]; target:null ends it
        const lt = cmd.target ?? cmd.at ?? null; if (lt && typeof lt === 'object' && !Array.isArray(lt) && !lt.id) lt.id = o.id;
        (p.looks = p.looks || []).push({ who: o.id, t, dur: cmd.dur ?? 0.4, target: lt, w: cmd.weight ?? 0.85 });
        continue;
      }
      if (cmd.do === 'reach' || cmd.do === 'point') {   // arm reaches a person/prop id or a point; target:null lowers it
        const rt = cmd.target ?? cmd.at ?? null; if (rt && typeof rt === 'object' && !Array.isArray(rt) && !rt.id) rt.id = o.id;
        (p.iks = p.iks || []).push({ who: o.id, t, dur: cmd.dur ?? 0.5, hand: cmd.hand === 'l' || cmd.hand === 'left' ? 'l' : 'r', target: cmd.target ?? cmd.at ?? null, hold: cmd.hold ?? null, w: cmd.weight ?? 1 });
        continue;
      }
      if ((cmd.do === 'punch' || cmd.do === 'tackle') && o.avatar && cmd.target) { cursor[o.id] = fight(p, o, cmd, t, warnings); continue; }
      const ex = EXTRA[cmd.do] || (cmd.do === 'drop' && o.avatar ? EXTRA.put_down : null);
      if (ex && !(cmd.do === 'drop' && !o.avatar)) { cursor[o.id] = ex(p, o, cmd, t, warnings); continue; }
      let name = cmd.do;
      if (!reg[name]) { warnings.push(`t=${t}: "${o.id}" has no motion "${name}"`); continue; }
      cursor[o.id] = applyMotion(p, o.id, o.kind, name, t, cmd);
    } catch (e) {
      warnings.push(`t=${t} ${cmd.who} ${cmd.do}: ${e.message}`);
    }
  }
  for (const [c, t] of shots.sort((a, b) => a[1] - b[1])) addShot(p, c, t, warnings);

  for (const c of script.camera || []) {
    const v = camVals(c);
    framingTimes.push(c.t || 0);
    if (c.cut || c.do === 'cut') cameraCut(p, c.t || 0, v);
    else if ((c.t || 0) === 0 && !c.dur) { for (const k of Object.keys(v)) setKey(p, 'camera', k, 0, v[k]); }
    else cameraMove(p, c.t || 0, c.dur ?? 1, v, c.ease || 'ease');
    if (c.shake) { setKey(p, 'camera', 'shake', c.t || 0, c.shake, 'out'); setKey(p, 'camera', 'shake', (c.t || 0) + (c.shakeDur || 0.6), 0, 'ease'); }
  }
  for (const s of p.shots || []) { const next = framingTimes.filter((x) => x > s.t + 1e-6).sort((a, b) => a - b)[0]; if (next != null) s.end = s.end == null ? next : Math.min(s.end, next); }
  for (const f of script.fx || []) (p.fx = p.fx || []).push({ type: f.type || 'explosion', t: +f.t || 0, at: f.at, on: f.on, y: f.y, to: f.to, radius: f.radius, strength: f.strength, dur: f.dur, count: f.count, color: f.color });
  if (p.fx) {   // resolve positions: "at":[x,z] or [x,y,z], or "on":"<id>" (where that object is at time t)
    const pos = (id, t) => { const o = findObject(p, id); if (!o) return null; const q = evalPose(p, id, o.kind, t); return [q.px, q.py, q.pz]; };
    p.fx = p.fx.map((f) => {
      let position = Array.isArray(f.at) ? (f.at.length === 2 ? [f.at[0], f.y ?? 0.4, f.at[1]] : f.at.slice()) : null;
      if (!position && f.on && !['speedlines', 'flash', 'impactframe', 'vignettepulse', 'rain', 'snow', 'fog', 'motes', 'lightning', 'embers'].includes(f.type)) { const q = pos(f.on, f.t); if (q) position = [q[0], q[1] + (f.y ?? (f.type === 'muzzle' ? 1.3 : 0.4)), q[2]]; else warnings.push(`fx: unknown object "${f.on}"`); }
      const SCREEN = ['speedlines', 'flash', 'impactframe', 'vignettepulse', 'rain', 'snow', 'fog', 'motes', 'lightning', 'embers'];
      if (!position && !SCREEN.includes(f.type)) { warnings.push('fx needs "at" or "on"'); return null; }
      let to = Array.isArray(f.to) ? f.to.slice() : null;
      if (typeof f.to === 'string') { const q = pos(f.to, f.t); if (q) to = [q[0], q[1] + 1.2, q[2]]; else warnings.push(`fx: unknown target "${f.to}"`); }
      if (f.type === 'beam' && !to) { warnings.push('beam needs "to": [x,y,z] or an id'); return null; }
      return { type: f.type, t: f.t, position, to, follow: f.type === 'aura' && typeof f.on === 'string' ? f.on : undefined, radius: f.radius, strength: f.strength, dur: f.dur, count: f.count, color: f.color };
    }).filter(Boolean);
  }
  const endAll = Math.max(0, ...Object.values(cursor));
  p.guns = script.guns; p.mocaps = script.rolls; p.covers = script.covers; p.reacts = script.reacts;
  p.lamps = script.lamps;
  if (!script.duration) {             // "duration" is screen time: slow motion makes an automatic duration longer
    const action = Math.max(p.duration, endAll + 0.5 > p.duration ? endAll + 0.5 : 0);
    p.duration = Math.ceil(screenTime(p, action) * 2 - 1e-6) / 2;
  }
  delete p.cursors;
  if (script.acting !== false) addActing(p, script.cast || [], p.duration, (e) => entryDur(e) || estDur(e.text));
  if (script.acting !== false) addGlances(p, script.cast || [], p.duration);
  addGetUps(p);
  try { warnings.push(...motionCheck(p)); } catch (e) { warnings.push('motion check failed: ' + e.message); }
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
  warnings.push(...repeatedScenes(scenes));
  let prevScript = null, prev = null;
  scenes.forEach((raw, i) => {
    let sc = scenes[i + 1] && scenes[i + 1].continue ? rolling(raw) : raw;
    if (raw.continue && prev) sc = continueFrom(prevScript, prev, rolling(sc));
    const full = { ...base, name: base.name ? base.name + ' ' + (i + 1) : 'Scene ' + (i + 1), ...sc };
    const r = runScript(full);
    prevScript = full; prev = r.project;
    if (raw.transition === 'crossfade') r.project.transition = Math.max(0.1, +raw.transitionDur || 0.5);
    projects.push(r.project); warnings.push(...r.warnings.map((w) => `scene ${i + 1}: ${w}`));
  });
  if (!projects.length) throw new Error('"scenes" is empty');
  return { projects, warnings };
}

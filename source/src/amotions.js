// Motions for realistic (GLB) actors. They write px/pz/ry keys (so the normal timeline still works)
// plus clip entries into project.clips[id] and speech entries into project.speech[id].
import { setKey, evalPose, getKeys, removeKeysInRange } from './anim.js';
import { kit } from './kit.js';
import { ACTOR_SCALE, DEFAULT_IDLE } from './actor.js';
import { entryDur, estDur, cache, skey } from './speech.js';

const D = Math.PI / 180;

// Natural ground speed (metres/second) of the walk/run clips, used to keep feet from sliding.
const NAT = {
  walk_neutral_01: 1.3, walk_neutral_02: 1.3, walk_fast_01: 1.8, walk_slow_01: 0.9, walk_cool_01: 1.2, walk_drunk: 0.9,
  walk_injured: 0.8, walk_funny_01: 1.2, walk_stroll_01: 1.0, run_neutral_01: 3.2, run_fast_01: 4.2, run_slow_01: 2.6,
  run_funny_02: 3.0, run_injured: 2.2,
};

// Friendly names -> [clip, default seconds, mood]
export const ALIAS = {
  wave: ['wave_01', 3], laugh: ['gestic_laugh_loud', 3, 'happy'], bigLaugh: ['gestic_laugh_extreme', 4, 'happy'], cheer: ['cheer_01', 3, 'happy'],
  clap: ['claphands_01', 3, 'happy'], shrug: ['gestic_shrug_01', 1.8], think: ['gestic_thoughtful_01', 4], nod: ['gestic_listen_accept_01', 2],
  shakeHead: ['gestic_listen_deny_01', 3], lookAround: ['idle_look_around_01', 4.5], yawn: ['idle_yawn_01', 6], cough: ['idle_cough_01', 3.5],
  scratchHead: ['idle_scratch_head_01', 4], stretch: ['idle_stretch_arms_01', 7], dance: ['dancing_neutral', 8, 'happy'], danceCool: ['dancing_cool', 8],
  danceSilly: ['dancing_silly', 8, 'happy'], textPhone: ['cell_phone_textmessage', 6], drink: ['drink_drinking', 6], knock: ['knock_door', 3],
  photo: ['take_picture', 6], present: ['gestic_presentation_left_01', 6], invite: ['invite_sit', 4], angry: ['idle_angry_01', 4, 'angry'],
  nervous: ['idle_nervous_01', 5, 'worried'], wait: ['idle_waiting_01', 6], sitIdle: ['sit_chair_idle_neutral_01', 6], crouch: ['crouch_idle', 5],
};
const TALK_FOR_MOOD = { happy: 'gestic_talk_relaxed_01', sad: 'gestic_talk_sad_01', worried: 'gestic_talk_nervous_01', surprised: 'gestic_talk_excited_01', angry: 'idle_angry_01', smug: 'gestic_talk_cool' };

const objOf = (p, id) => p.objects.find((o) => o.id === id);
export const clipInfo = (name, set = 'm') => {
  const a = kit.catalog && kit.catalog.animations[set];
  return a ? a.clips.find((c) => c.name === name) : null;
};
const setOf = (p, id) => { const o = objOf(p, id), i = o && kit.avatarInfo(o.avatar); return i ? i.anims : 'm'; };

function putClip(p, id, e) {
  const list = (p.clips || (p.clips = {}))[id] || (p.clips[id] = []);
  p.clips[id] = list.filter((x) => Math.abs(x.t - e.t) > 1e-4);
  p.clips[id].push(e);
  p.clips[id].sort((a, b) => a.t - b.t);
}
function dropClipsBetween(p, id, a, b) { if (p.clips && p.clips[id]) p.clips[id] = p.clips[id].filter((x) => x.t <= a + 1e-4 || x.t >= b - 1e-4); }
function backToIdle(p, id, t, fade = 0.3) {
  const list = (p.clips && p.clips[id]) || [];
  if (!list.some((x) => Math.abs(x.t - t) < 1e-3)) putClip(p, id, { t, clip: DEFAULT_IDLE, loop: true, fade });
}

function turnKeys(p, id, t, dur, dx, dz) {
  const pose = evalPose(p, id, 'critter', t);
  const tgt = Math.atan2(dx, dz) / D;
  const d = ((((tgt - pose.ry) % 360) + 540) % 360) - 180;
  if (dur == null) dur = Math.min(0.5, 0.12 + Math.abs(d) / 600);
  removeKeysInRange(getKeys(p, id, 'ry', true), t, t + dur);
  setKey(p, id, 'ry', t, pose.ry, 'ease');
  setKey(p, id, 'ry', t + dur, pose.ry + d, 'ease');
  return dur;
}

function locomotion(p, id, t0, o, def) {
  const pose = evalPose(p, id, 'critter', t0);
  const [tx, tz] = o.to || [pose.px, pose.pz];
  const dx = tx - pose.px, dz = tz - pose.pz, dist = Math.hypot(dx, dz);
  if (dist < 0.05) return t0 + 0.1;
  const clip = o.clip || def.clip;
  const ci = clipInfo(clip, setOf(p, id));
  const nat = ((ci && ci.speed_mps) || NAT[clip] || 1.3) * ACTOR_SCALE;   // measured from the clip's foot travel (catalog), else table
  const speed = o.speed || nat;
  const turn = turnKeys(p, id, t0, null, dx, dz);
  const ts = t0 + turn, te = ts + dist / speed;   // start moving only after the body has turned to face the way it walks (no sideways sliding)
  removeKeysInRange(getKeys(p, id, 'px', true), ts, te); removeKeysInRange(getKeys(p, id, 'pz', true), ts, te);
  setKey(p, id, 'px', ts, pose.px, 'linear'); setKey(p, id, 'pz', ts, pose.pz, 'linear');
  setKey(p, id, 'px', te, tx, 'linear'); setKey(p, id, 'pz', te, tz, 'linear');
  dropClipsBetween(p, id, t0, te);
  putClip(p, id, { t: ts, clip, loop: true, speed: Math.max(0.4, Math.min(2, speed / nat)), fade: 0.2 });
  backToIdle(p, id, te, 0.3);
  if (p.footsteps) {   // automatic footsteps: surface sound under the whole walk (trimmed to the walk length)
    const run = /^run/.test(clip), sid = run ? 'footsteps-run' : 'footsteps-' + p.footsteps, seg = run ? 2.5 : 3.3, vol = Math.min(1, (o.stepVol ?? 0.55) * (run ? 1.1 : 1));
    for (let t = ts; t < te - 0.05; t += seg) (p.audio = p.audio || []).push({ t: +t.toFixed(3), id: sid, vol, dur: +Math.min(seg, te - t).toFixed(3) });
  }
  return te + 0.1;
}

function playClip(p, id, t0, o) {
  let clip = o.clip, dur = o.dur, mood = null;
  const al = ALIAS[o.do || ''];
  if (!clip && al) { clip = al[0]; dur = dur || al[1]; mood = al[2] || null; }
  if (!clip) throw new Error('play needs "clip" (see the clip list in the Asset Kit catalog)');
  const info = clipInfo(clip, setOf(p, id));
  if (!dur) dur = info ? Math.min(info.dur, 6) : 3;
  dropClipsBetween(p, id, t0, t0 + dur);
  putClip(p, id, { t: t0, clip, loop: o.loop !== false, speed: o.speed || 1, fade: o.fade ?? 0.25 });
  if (o.mood || mood) addSpeechLess(p, id, t0, dur, o.mood || mood);
  if (o.then !== 'hold') backToIdle(p, id, t0 + dur);
  return t0 + dur;
}

// a face-only mood (no words)
function addSpeechLess(p, id, t, dur, mood) {
  const l = (p.speech || (p.speech = {}))[id] || (p.speech[id] = []);
  l.push({ t, text: '', dur, mood }); l.sort((a, b) => a.t - b.t);
}

function say(p, id, t0, o) {
  if (!o.text && !o.file) throw new Error('say needs "text" (or "file")');
  const e = { t: t0, text: o.text || '', voice: o.file ? 'file' : o.voice || 'browser', voiceName: o.voiceName || o.voice_name || '', speed: o.speed, mood: o.mood || null, volume: o.volume };
  if (o.file) e.file = o.file;
  if (o.dur) e.dur = o.dur;
  for (const k of Object.keys(e)) if (e[k] === undefined || e[k] === null || e[k] === '') delete e[k];
  if (e.text === undefined) e.text = '';
  const dur = entryDur(e) || estDur(e.text);
  const l = (p.speech || (p.speech = {}))[id] || (p.speech[id] = []);
  l.push(e); l.sort((a, b) => a.t - b.t);
  if (o.gesture !== 'none' && o.gesture !== false) {
    const clip = (o.gesture && o.gesture !== true && o.gesture !== 'talk') ? o.gesture : (TALK_FOR_MOOD[o.mood] || 'gestic_talk_neutral_0' + (1 + Math.floor((t0 * 7 + id.length) % 3)));
    dropClipsBetween(p, id, t0, t0 + dur);
    putClip(p, id, { t: t0, clip, loop: true, speed: 1, fade: 0.3 });
    backToIdle(p, id, t0 + dur + 0.1, 0.4);
  }
  return t0 + dur + 0.15;
}

function face(p, id, t0, o) {
  const pose = evalPose(p, id, 'critter', t0);
  const [tx, tz] = o.to || [pose.px, pose.pz + 1];
  turnKeys(p, id, t0, o.dur || 0.5, tx - pose.px, tz - pose.pz);
  return t0 + (o.dur || 0.5);
}

export const ACTOR_MOTIONS = {
  idle: { label: 'Idle (breathe)', fn: (p, id, t, o) => playClip(p, id, t, { clip: o.clip || DEFAULT_IDLE, dur: o.dur || 2, then: 'hold' }) },
  walk: { label: 'Walk to…', target: true, fn: (p, id, t, o) => locomotion(p, id, t, o, { clip: 'walk_neutral_01' }) },
  sneak: { label: 'Sneak to…', target: true, fn: (p, id, t, o) => locomotion(p, id, t, o, { clip: 'walk_slow_01' }) },
  run: { label: 'Run to…', target: true, fn: (p, id, t, o) => locomotion(p, id, t, o, { clip: 'run_neutral_01' }) },
  face: { label: 'Turn to face…', target: true, fn: face },
  play: { label: 'Play clip…', fn: playClip },
  say: { label: 'Say…', fn: say },
};
for (const k of Object.keys(ALIAS)) ACTOR_MOTIONS[k] = { label: k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()), fn: (p, id, t, o) => playClip(p, id, t, { ...o, do: k }) };

export const applyActorMotion = (p, id, name, t0, o = {}) => {
  const m = ACTOR_MOTIONS[name];
  if (!m) throw new Error(`Realistic actors have no motion "${name}". Use: ${Object.keys(ACTOR_MOTIONS).join(', ')}`);
  return m.fn(p, id, t0, o);
};
export const isActor = (p, id) => { const o = objOf(p, id); return !!(o && o.avatar); };
export { cache, skey };

import { applyClimb } from './climb.js';
import { addMuscle } from './muscle.js';
import { travelled } from './attach.js';
import { gaitTable, gaitTime, isGait } from './gait.js';
import { needsCycle, cycleClip } from './cycle.js';
// Realistic actor: a GLB avatar driven by mocap clips (project.clips[id]) + lip-sync/face (project.speech[id]).
// The object keeps using ToonStudio's normal px/pz/ry/scale channels, so dragging, keys and camera all still work.
import * as THREE from 'three';
const SEAT_CLIP = 'sit_chair_idle_neutral_01';
import { kit } from './kit.js';
import { rotateWorld } from './ik.js';
import { keepHandsIn } from './guard.js';
import { applyGun } from './gun.js';
import { applyImpact, coverAmount } from './combat.js';
import { captureRest, applyMocap } from './mocap.js';
import { speechState } from './speech.js';
import { getTune } from './tune.js';
import { shapeBody, isChild } from './shape.js';
import { applyLively, lifeAt, isLively } from './lively.js';
import { repaintActor, addAccessories } from './wardrobe.js';
import { applyGroove } from './groove.js';
import { applyLook, applyReach, applyCarry, applySeatLegs, twoBone, bonesOf, facing } from './ik.js';
const _pq = new THREE.Quaternion();
import { applyBody, poseState } from './rigfx.js';
import { bodies } from './bodies.js';
import { rampProfile } from './ramp.js';
import { applyRagdoll, ragdollOffset } from './ragdoll.js';

export const ACTOR_SCALE = 1.75;           // real metres -> ToonStudio units (a person ends up ~3 units tall)
const D = Math.PI / 180;
export const DEFAULT_IDLE = 'idle_breathe_01';

const SMILE_GAIN = { mouthsmileleft: 1.5, mouthsmileright: 1.5, cheeksquintleft: 1.3, cheeksquintright: 1.3 };
const MOODS = {
  smile: { MouthSmileLeft: 0.85, MouthSmileRight: 0.85, CheekSquintLeft: 0.6, CheekSquintRight: 0.6, EyeSquintLeft: 0.3, EyeSquintRight: 0.3 },
  happy: { MouthSmileLeft: 1, MouthSmileRight: 1, MouthUpperUpLeft: 0.35, MouthUpperUpRight: 0.35, MouthLowerDownLeft: 0.15, MouthLowerDownRight: 0.18, JawOpen: 0.08, CheekSquintLeft: 0.85, CheekSquintRight: 0.85, EyeSquintLeft: 0.4, EyeSquintRight: 0.4 },
  grin: { MouthSmileLeft: 1, MouthSmileRight: 1, MouthUpperUpLeft: 0.4, MouthUpperUpRight: 0.48, MouthLowerDownLeft: 0.25, MouthLowerDownRight: 0.3, JawOpen: 0.18, CheekSquintLeft: 1, CheekSquintRight: 1, EyeSquintLeft: 0.5, EyeSquintRight: 0.5 },
  sad: { BrowInnerUp: 0.8, MouthFrownLeft: 0.6, MouthFrownRight: 0.6, EyeSquintLeft: 0.2, EyeSquintRight: 0.2 },
  angry: { BrowDownLeft: 0.9, BrowDownRight: 0.9, NoseSneerLeft: 0.4, NoseSneerRight: 0.4, MouthPressLeft: 0.3, MouthPressRight: 0.3 },
  surprised: { BrowInnerUp: 0.8, BrowOuterUpLeft: 0.7, BrowOuterUpRight: 0.7, EyeWideLeft: 0.8, EyeWideRight: 0.8, JawOpen: 0.25 },
  worried: { BrowInnerUp: 0.7, BrowDownLeft: 0.2, BrowDownRight: 0.2, MouthFrownLeft: 0.3, MouthFrownRight: 0.3 },
  fear: { BrowInnerUp: 0.9, EyeWideLeft: 0.9, EyeWideRight: 0.9, MouthStretchLeft: 0.5, MouthStretchRight: 0.5, JawOpen: 0.2 },
  disgust: { NoseSneerLeft: 0.8, NoseSneerRight: 0.8, MouthUpperUpLeft: 0.5, MouthUpperUpRight: 0.5, BrowDownLeft: 0.4, BrowDownRight: 0.4, EyeSquintLeft: 0.4, EyeSquintRight: 0.4 },
  determined: { BrowDownLeft: 0.6, BrowDownRight: 0.6, MouthPressLeft: 0.5, MouthPressRight: 0.5, EyeSquintLeft: 0.25, EyeSquintRight: 0.25 },
  menace: { BrowDownLeft: 0.7, BrowDownRight: 0.7, MouthSmileLeft: 0.35, MouthSmileRight: 0.35, EyeSquintLeft: 0.45, EyeSquintRight: 0.45 },
  tired: { EyeBlinkLeft: 0.55, EyeBlinkRight: 0.55, BrowInnerUp: 0.3, MouthFrownLeft: 0.2, MouthFrownRight: 0.2 },
  shout: { JawOpen: 0.7, BrowDownLeft: 0.8, BrowDownRight: 0.8, MouthStretchLeft: 0.4, MouthStretchRight: 0.4 },
  laugh: { MouthSmileLeft: 1, MouthSmileRight: 1, MouthUpperUpLeft: 0.6, MouthUpperUpRight: 0.6, MouthLowerDownLeft: 0.22, MouthLowerDownRight: 0.26, JawOpen: 0.5, CheekSquintLeft: 0.7, CheekSquintRight: 0.7, EyeSquintLeft: 0.5, EyeSquintRight: 0.5 },
  wink: { EyeBlinkLeft: 1, MouthSmileLeft: 0.5, MouthSmileRight: 0.3, CheekSquintLeft: 0.5 },
  neutral: {},
  smug: { MouthSmileLeft: 0.5, MouthSmileRight: 0.15, BrowOuterUpLeft: 0.5, EyeSquintLeft: 0.3, EyeSquintRight: 0.3 },
};
// "fall" command: knock-down / stunt fall with slide, bounce, limb flail and optional get-up. {who,t,dir:back|forward|left|right,dist,dur,flail,rise}
function fallState(project, id, time) {
  let res = null;
  for (const e of project.falls || []) {
    if (e.who !== id || time < e.t) continue;
    const dur = e.dur ?? 0.7, u = time - e.t, k = Math.min(1, u / dur);
    let ang = k < 1 ? k * k : 1 - 0.06 * Math.exp(-(u - dur) * 7) * Math.abs(Math.cos((u - dur) * 14));
    if (e.rise != null && time >= e.rise) { const v = Math.min(1, (time - e.rise) / (e.riseDur ?? 1.2)); ang *= 1 - v * v * (3 - 2 * v); }
    res = { ang, e, u, dur, slide: Math.min(1, u / (dur * 1.5)) };
  }
  return res;
}
export const MOOD_NAMES = Object.keys(MOODS);

// Walk/run clips must stay in place (the engine does the travelling). Any net drift left in a position track
// moves the body twice and snaps back on every loop, so take that straight-line drift out.
// low crouch used while getting up (project.crouches, see amotions.js): hips drop, chest leans, feet stay planted
function applyCrouch(model, root, project, id, time, cover = 0) {
  const c = project.crouches && project.crouches.find((e) => e.who === id && time >= e.t && time < e.hold + e.up); if (!c && !cover) return;
  const u = c ? Math.max(0, (time - c.hold) / c.up) : 1, k = Math.max(cover, 1 - Math.min(1, u * u * (3 - 2 * u))); if (k < 0.002) return;
  const b = bonesOf(model); if (!b.pelvis || !b.legL.t || !b.legR.t) return;
  root.updateMatrixWorld(true);
  const feet = [b.legL, b.legR].map((l) => ({ l, p: l.f.getWorldPosition(new THREE.Vector3()), q: l.f.getWorldQuaternion(new THREE.Quaternion()) }));
  const fw = facing(b, root), right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), fw).normalize();
  const hip = b.pelvis.getWorldPosition(new THREE.Vector3()), drop = (hip.y - (feet[0].p.y + feet[1].p.y) / 2) * 0.48 * k;
  hip.y -= drop; hip.addScaledVector(fw, -drop * 0.35); b.pelvis.parent.worldToLocal(hip); b.pelvis.position.copy(hip); b.pelvis.updateMatrixWorld(true);
  for (const n of [b.sp1, b.sp2]) if (n) rotateWorld(n, new THREE.Quaternion().setFromAxisAngle(right, 0.34 * k));
  if (b.head) rotateWorld(b.head, new THREE.Quaternion().setFromAxisAngle(right, -0.35 * k));
  for (const { l, p, q } of feet) {
    twoBone(l.t, l.c, l.f, p, fw, 0.995, 0.02);
    l.f.parent.getWorldQuaternion(_pq); l.f.quaternion.copy(_pq.invert().multiply(q)); l.f.updateWorldMatrix(false, true);
  }
}
// hit but still standing: head snaps back, chest follows, then he recovers (fight.js)
function applyFlinch(model, root, project, id, time) {
  const f = project.flinches && project.flinches.find((e) => e.who === id && time >= e.t && time < e.t + 0.9); if (!f) return;
  const u = time - f.t, k = u < 0.09 ? u / 0.09 : Math.max(0, 1 - (u - 0.09) / 0.81) ** 2;
  const right = new THREE.Vector3(Math.cos(root.rotation.y), 0, -Math.sin(root.rotation.y));
  model.traverse((n) => {
    if (!n.isBone) return;
    const amt = /head$/i.test(n.name) ? 0.55 : /spine1$|spine2$/i.test(n.name) ? 0.18 : 0; if (!amt) return;
    rotateWorld(n, new THREE.Quaternion().setFromAxisAngle(right, -amt * k));
  });
}
// clench the hands while fighting (the capture skeleton curls a finger around its local z axis)
function applyFists(model, project, id, time) {
  if (!project.fists) return;
  for (const f of project.fists) {
    if (f.who !== id || time < f.t || time > f.end + 0.2) continue;
    const w = Math.min(1, (time - f.t) / 0.15, (f.end + 0.2 - time) / 0.2), side = new RegExp('_?' + f.hand + '_?finger(\\d+)$', 'i');
    model.traverse((n) => { const m = n.isBone && side.exec((n.name || '').replace(/\s+/g, '_')); if (!m) return; const thumb = m[1][0] === '0'; n.rotateZ((thumb ? 0.35 : 1.25) * w); });
  }
}
const inPlaceCache = new WeakMap();
// Prop animations loop, except those named *_once (a door opening, a bridge breaking): they play once and hold.
function playProp(mixer, clip) {
  const a = mixer.clipAction(clip); a.reset();
  if (/_once$/i.test(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
  a.play(); return a;
}
// The captures were made on adults and carry adult bone positions, which stretched a child's limbs and left the
// feet hanging above the floor. A smaller body keeps its own bone lengths: only rotations are taken from the clip,
// and the hips travel in proportion to how high this person's hips really are.
const ADULT_HIP = 0.92;                              // metres, hip height in the captures when standing
function fitToBody(clips, model) {
  let hips = null; model.traverse((n) => { if (!hips && /(^|_| )bip01$/i.test(n.name)) hips = n; });
  const k = hips ? hips.position.y / ADULT_HIP : 1;
  if (!(k > 0.3 && k < 0.9)) return clips;           // adults (and unfamiliar rigs) play the capture untouched
  model.userData.hipRatio = k;
  const made = {};
  return new Proxy(clips, { get(all, name) {
    const c = all[name]; if (!c || made[name]) return made[name] || c;
    const out = c.clone();
    out.tracks = out.tracks.filter((t) => !t.name.endsWith('.position') || t.name === hips.name + '.position');
    for (const t of out.tracks) if (t.name.endsWith('.position')) for (let i = 0; i < t.values.length; i++) t.values[i] *= k;
    return (made[name] = out);
  } });
}
const usable = (c) => (needsCycle(c.name) ? cycleClip(c) : c);          // real runs are looped first (cycle.js)
function inPlace(clip) {
  let c = inPlaceCache.get(clip); if (c) return c;
  c = clip.clone();
  for (const tr of c.tracks) {
    if (!tr.name.endsWith('.position')) continue;
    const v = tr.values, n = tr.times.length, t0 = tr.times[0], span = tr.times[n - 1] - t0;
    if (n < 2 || span <= 0) continue;
    const d = [0, 1, 2].map((k) => v[(n - 1) * 3 + k] - v[k]);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) v[i * 3 + k] -= d[k] * (tr.times[i] - t0) / span;
  }
  inPlaceCache.set(clip, c); return c;
}

// Some walk captures lean back a few degrees. Tip the spine so hips-to-neck leans slightly INTO the walk instead.
function straighten(model, root, want, weight) {
  let pel = null, neck = null, spine = null;
  model.traverse((n) => { if (!n.isBone) return; const k = n.name || ''; if (/pelvis$/i.test(k)) pel = pel || n; else if (/neck$/i.test(k)) neck = neck || n; else if (/spine$/i.test(k)) spine = spine || n; });
  if (!pel || !neck || !spine || !spine.parent) return;
  const d = neck.getWorldPosition(new THREE.Vector3()).sub(pel.getWorldPosition(new THREE.Vector3()));
  const h = root.rotation.y, lean = Math.atan2(d.x * Math.sin(h) + d.z * Math.cos(h), d.y);
  if (lean >= want) return;
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(h), 0, -Math.sin(h)), (want - lean) * weight);
  const parent = spine.parent.getWorldQuaternion(new THREE.Quaternion());
  spine.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
  spine.updateWorldMatrix(false, true);
}

const clean = (n) => n.replace(/^(AK|AA_VI)_\d+_/, '').toLowerCase();

function placeholder() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.2, 4, 12), new THREE.MeshStandardMaterial({ color: 0x8890a8, transparent: true, opacity: 0.55 }));
  m.position.y = 0.85; g.add(m);
  return g;
}

export function buildActor(o) {
  const info = kit.avatarInfo(o.avatar);
  const scene = info ? kit.avatarSync(o.avatar) : null;
  let clips = info ? kit.clipsSync(info.anims) : null;
  const root = new THREE.Group();
  const model = scene || placeholder();
  root.add(model);
  const warnings = [];
  bodies.set(o.id, { model, root });          // so attach / seat / bone targets can find this skeleton
  if (!kit.ready()) warnings.push('Asset kit not loaded - press "Load asset kit…" (showing a placeholder)');
  else if (!info) warnings.push(`unknown avatar "${o.avatar}"`);

  // morph meshes
  const morphMeshes = [];
  model.traverse((n) => {
    if (n.isMesh) {
      n.frustumCulled = false;
      if (n.material) { n.material.side = n.material.alphaTest ? THREE.DoubleSide : n.material.side; if (n.material.map) n.material.map.anisotropy = 4; }
      if (n.morphTargetDictionary) {
        const by = {};
        for (const [k, i] of Object.entries(n.morphTargetDictionary)) by[clean(k)] = i;
        morphMeshes.push({ mesh: n, by });
      }
    }
  });
  const setMorph = (name, v) => {
    const key = name.toLowerCase(), gv = v * (SMILE_GAIN[key] || 1);      // these capture-head shapes are shallow: push them past 1
    for (const m of morphMeshes) { const i = m.by[key]; if (i !== undefined) m.mesh.morphTargetInfluences[i] = Math.max(m.mesh.morphTargetInfluences[i], gv); }
  };

  if (scene && o.body) { try { shapeBody(model, o); } catch (e) { warnings.push('body shape: ' + e.message); } }
  if (scene && o.mannequin) {     // neutral clay mannequin (blocking / previs / stunt dummy): no textures, no hair, no wardrobe
    const col = new THREE.Color(typeof o.mannequin === 'string' ? o.mannequin : '#c9ccd2');
    const clay = new THREE.MeshStandardMaterial({ color: col, roughness: 0.62, metalness: 0.04 });
    model.traverse((n) => { if (!n.isMesh) return; const ms = Array.isArray(n.material) ? n.material : [n.material]; if (ms.some((m) => /opacity|hair|lash|brow|beard/i.test(m && m.name || ''))) { n.visible = false; return; } n.material = clay; n.castShadow = true; });
  } else if (scene && info) { try { repaintActor(model, o, info); addAccessories(model, o, info); } catch (e) { warnings.push('wardrobe: ' + e.message); console.warn(e); } }
  if (scene && o.muscle) addMuscle(model, o.muscle);
  if (scene) captureRest(model);
  // Face bones keep THIS person's own positions. Clips carry adult face positions, which tore the brows of smaller (child) heads.
  const faceRest = [];
  model.traverse((n) => { if (!n.isBone || !/[_ ]Head$|^Head$|mixamorigHead$/i.test(n.name)) return; n.traverse((c) => { if (c !== n && c.isBone) faceRest.push([c, c.position.clone()]); }); });
  if (scene && clips) clips = fitToBody(clips, model);
  const mixer = scene ? new THREE.AnimationMixer(model) : null;
  const actions = new Map(); let snap = null, lower = null;
  const act = (name) => {
    if (!clips || !clips[name]) return null;
    let a = actions.get(name);
    if (!a) { a = mixer.clipAction(/walk|run|sneak/.test(name) ? inPlace(usable(clips[name])) : clips[name]); a.play(); a.enabled = false; actions.set(name, a); }
    return a;
  };

  const rig = {
    model, root, height: 3, radius: 0.45, shadowR: 1.25, warnings, actor: true, avatar: o.avatar,
    apply(pose, time, project) {
      root.position.set(pose.px, pose.py, pose.pz);
      const rgo = ragdollOffset(project, o.id, time); if (rgo) { root.position.x = rgo.x; root.position.z = rgo.z; }       // after a knock-down he stands up where he fell
      root.rotation.order = 'YXZ'; root.rotation.y = pose.ry * D;
      const ps = poseState(project, o.id, time);
      root.rotation.x = ps && ps.spec.lie ? -Math.PI / 2 * ps.w : 0;
      root.scale.setScalar(ACTOR_SCALE * pose.scale);
      if (ps && ps.spec.lie) root.position.y += 0.3 * ps.w * pose.scale;
      const fl = fallState(project, o.id, time);
      if (fl) {
        const dir = fl.e.dir || 'back', a = fl.ang * Math.PI / 2, hd = pose.ry * D, sl = fl.slide * (2 - fl.slide) * (fl.e.dist ?? 1.5) * ACTOR_SCALE * (1 - 0.0);
        const fx = Math.sin(hd), fz = Math.cos(hd), lx = Math.cos(hd), lz = -Math.sin(hd);
        if (dir === 'back') { root.rotation.x = -a; root.position.x -= fx * sl; root.position.z -= fz * sl; }
        else if (dir === 'forward') { root.rotation.x = a; root.position.x += fx * sl; root.position.z += fz * sl; }
        else if (dir === 'left') { root.rotation.z = -a; root.position.x += lx * sl; root.position.z += lz * sl; }
        else { root.rotation.z = a; root.position.x -= lx * sl; root.position.z -= lz * sl; }
        root.position.y += 0.3 * fl.ang * pose.scale * ACTOR_SCALE / 1.75;
      }
      if (!mixer) return;
      // ---- which clip(s) are playing
      const list = (project.clips && project.clips[o.id]) || [];
      let idx = -1;
      for (let i = 0; i < list.length; i++) if (list[i].t <= time + 1e-6) idx = i; else break;
      const local = (e, t) => {
        if (!clips[e.clip]) return null;
        const c = usable(clips[e.clip]);
        if (isGait(e.clip) && e.loop !== false && !(pose.seated > 0.01)) {       // feet follow the ground covered (gait.js)
          const gt = gaitTime(gaitTable(o.avatar, model, root, inPlace(c)), project, o.id, e, t, ACTOR_SCALE * pose.scale * (o.body ? o.body.height ?? 1 : 1));
          if (gt !== null) return Math.min(gt, c.duration - 1e-4);
        }
        // walk cycle advances with distance covered, so feet slow down with the body
        const el = e.ramp ? rampProfile(e.ramp.v * (e.ramp.T - e.ramp.R), e.ramp.v, e.ramp.R).dist(t - e.t) / e.ramp.v : t - e.t;
        let lt = el * (e.speed || 1) + (e.off || 0);
        if (e.loop === false) lt = Math.min(lt, c.duration - 1e-3); else lt = ((lt % c.duration) + c.duration) % c.duration;
        return Math.max(0, lt);
      };
      const cur = idx >= 0 ? list[idx] : { t: 0, clip: DEFAULT_IDLE, loop: true };
      const prev = idx > 0 ? list[idx - 1] : idx === 0 ? { t: 0, clip: DEFAULT_IDLE, loop: true } : null;
      const fade = cur.fade ?? 0.35;
      const u = fade > 0 && prev ? Math.max(0, Math.min(1, (time - cur.t) / fade)) : 1, w = u * u * (3 - 2 * u);   // eased, not linear
      for (const a of actions.values()) a.enabled = false;
      const setA = (e, wt, t) => {
        let a = act(e.clip), lt = a && local(e, t);
        if (!a || lt === null) { e = { clip: DEFAULT_IDLE, t: e.t, loop: true }; a = act(DEFAULT_IDLE); lt = a && local(e, t); }
        if (!a || lt === null) return;
        a.enabled = true; a.setEffectiveWeight(wt); a.time = lt; a.setEffectiveTimeScale(0);
      };
      const blendClips = () => { if (w < 1 && prev) { setA(prev, 1 - w, time); setA(cur, w, time); } else setA(cur, 1, time); };
      blendClips();
      // three.js skips writing a bone whose clip value did not change since the last frame, which would leave last frame's IK on it:
      // put every bone back to the clean clip pose first.
      if (snap) for (const b of snap) { b.n.position.copy(b.p); b.n.quaternion.copy(b.q); }
      mixer.update(0);
      // SEATED: legs and hips always come from the sitting clip, whatever the upper body plays (dance, cheer, wave...)
      const sit = Math.min(1, pose.seated || 0);
      if (sit > 0.01 && clips[SEAT_CLIP]) {
        if (!lower) { lower = []; const bn = bonesOf(model), chest = bn.sp1, legs = [bn.legL.t, bn.legR.t];      // biped rigs hang the thighs off the first spine bone, so test for legs first
          if (chest) model.traverse((n) => { if (!n.isBone) return; for (let a = n; a; a = a.parent) { if (legs.includes(a)) break; if (a === chest) return; } lower.push(n); });
          for (let a = bn.pelvis && bn.pelvis.parent; a && a !== model; a = a.parent) if (!lower.includes(a)) lower.push(a);      // the node above the hips carries their height
          }
        if (lower.length) {
          const top = lower.map((n) => ({ p: n.position.clone(), q: n.quaternion.clone() }));
          for (const b of snap || []) { b.n.position.copy(b.p); b.n.quaternion.copy(b.q); }
          for (const a of actions.values()) a.enabled = false;
          setA({ clip: SEAT_CLIP, t: 0, loop: true }, 1, time);
          mixer.update(0);
          const low = lower.map((n) => ({ p: n.position.clone(), q: n.quaternion.clone() }));
          for (const a of actions.values()) a.enabled = false;
          blendClips(); mixer.update(0);
          lower.forEach((n, i) => { n.position.copy(top[i].p).lerp(low[i].p, sit); n.quaternion.copy(top[i].q).slerp(low[i].q, sit); });
        }
      }
      if (!snap) { snap = []; model.traverse((n) => { if (n.isBone) snap.push({ n, p: new THREE.Vector3(), q: new THREE.Quaternion() }); }); }
      for (const b of snap) { b.p.copy(b.n.position); b.q.copy(b.n.quaternion); }
      for (const [n, p] of faceRest) n.position.copy(p);
      try { root.updateMatrixWorld(true); const gait = (e) => (e && /^(walk|run)_(neutral|cool|fast|slow|stroll)/.test(e.clip) ? (/^run/.test(e.clip) ? 9 : 4) * D : 0);
        const gc = gait(cur), gp = w < 1 ? gait(prev) : 0;          // faded with the clips, so starting and stopping never pops
        if (gc || gp) straighten(model, root, gc || gp, (gc ? w : 0) + (gp ? 1 - w : 0)); applyBody(model, root, project, o.id, time, { legs: o.legs }); applyCarry(model, root, project, o.id, time, 1 - Math.min(1, pose.seated || 0)); if (pose.seated > 0.01) applySeatLegs(model, root, project, o, time); applyCrouch(model, root, project, o.id, time, coverAmount(project, o.id, time)); applyClimb(model, root, project, o.id, time); applyImpact(model, root, project, o.id, time); applyReach(model, root, project, o.id, time); applyFlinch(model, root, project, o.id, time); applyFists(model, project, o.id, time); applyLook(model, root, project, o.id, time); applyGroove(model, root, project, o.id, time, pose.seated || 0); keepHandsIn(model, root, project, o.id, time, pose.seated || 0); applyMocap(model, project, o.id, time); applyGun(model, root, project, o.id, time); applyRagdoll(model, root, project, o.id, time); } catch (e) { if (rig._ikErr !== e.message) { rig._ikErr = e.message; console.warn('IK error (' + o.id + '): ' + e.message); } }

      try { applyLively(model, root, project, o, pose, time, isChild(o.avatar)); } catch (e) { if (rig._liveErr !== e.message) { rig._liveErr = e.message; console.warn('lively (' + o.id + '): ' + e.message); } }
      if (fl) {                                                          // limbs flop and settle
        const amp = (fl.e.flail ?? 1) * Math.exp(-fl.u * 1.3) * (fl.ang > 0.02 ? 1 : 0);
        model.traverse((n) => { if (!n.isBone || !/(upperarm|forearm|thigh|calf|spine|neck|head)$/i.test(n.name || '')) return;
          let h = 7; for (const ch of n.name) h = (h * 31 + ch.charCodeAt(0)) % 1000; const ph = h / 160;
          n.rotateX(Math.sin(fl.u * 11 + ph) * 0.7 * amp); n.rotateZ(Math.sin(fl.u * 9 + ph * 1.7) * 0.5 * amp); });
      }
      // ---- face: blinks, speech, mood
      for (const m of morphMeshes) m.mesh.morphTargetInfluences.fill(0);
      const seed = [...o.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) / 997;   // each person blinks on their own clock
      const ph = (time * (0.3 + seed * 0.14) + seed) % 1;     // deterministic blink every 2-3s
      const bl = ph > 0.94 ? Math.sin(((ph - 0.94) / 0.06) * Math.PI) : 0;
      setMorph('EyeBlinkLeft', bl); setMorph('EyeBlinkRight', bl);
      const gaze = Math.floor(time / 1.3 + seed * 9), gk = ((gaze * 7919 + Math.floor(seed * 997)) % 5) - 2;   // small eye movements: no frozen stare
      if (gk) { const v = Math.abs(gk) * 0.09; setMorph(gk > 0 ? 'EyeLookOutLeft' : 'EyeLookInLeft', v); setMorph(gk > 0 ? 'EyeLookInRight' : 'EyeLookOutRight', v); }
      const sp = speechState(project, o.id, time);
      if (sp) {
        if (sp.v !== 'sil') setMorph(sp.v, sp.w);
        if (sp.jaw) setMorph('JawOpen', sp.jaw);
        if (sp.mood && MOODS[sp.mood]) for (const [k, v] of Object.entries(MOODS[sp.mood])) setMorph(k, v * (sp.moodW ?? 1));
      }
      for (const e of (project.moods || [])) {                 // "express" command: held facial expression with 0.25 s fade in / out
        if (e.who !== o.id || !MOODS[e.mood] || time < e.t || time > e.t + e.dur + 0.5) continue;
        const w = Math.min(1, (time - e.t) / 0.25, Math.max(0, (e.t + e.dur + 0.25 - time) / 0.25)) * (e.w ?? 1);
        if (w > 0) for (const [k, v] of Object.entries(MOODS[e.mood])) setMorph(k, v * w);
      }
      if (isLively(project) && !sp) {                          // a face that is never blank
        const L = lifeAt(o.id, time);
        for (const [n, v] of [['MouthSmileLeft', L.smile], ['MouthSmileRight', L.smile], ['BrowOuterUpLeft', L.brow * 0.5], ['BrowOuterUpRight', L.brow * 0.5], ['BrowInnerUp', L.brow * 0.35]]) for (const m of morphMeshes) { const i = m.by[n.toLowerCase()]; if (i !== undefined) m.mesh.morphTargetInfluences[i] = Math.min(1, m.mesh.morphTargetInfluences[i] + v); }
      }
      const F = getTune(project, 'face', o.id) || getTune(project, 'face', o.avatar);   // saved in Face Lab
      if (F) {
        const add = (n, v) => { const k = n.toLowerCase(); for (const m of morphMeshes) { const i = m.by[k]; if (i !== undefined && v > 0) m.mesh.morphTargetInfluences[i] = Math.min(1, m.mesh.morphTargetInfluences[i] + v); } };
        const l = F.lift || 0, s = F.tilt || 0;
        for (const e of ['Left', 'Right']) { add('BrowOuterUp' + e, l); add('BrowDown' + e, Math.max(0, -l) + Math.max(0, -s)); add('EyeBlink' + e, F.blink || 0); }
        add('BrowInnerUp', Math.max(0, l) + Math.max(0, s));
      }
      if (o.body) {                                            // body proportions: {"height":1.1,"width":1.3,"head":1.2,"arms":1.1,"legs":1.1}
        const B = o.body, sc = ACTOR_SCALE * pose.scale;
        root.scale.set(sc * (B.width ?? 1), sc * (B.height ?? 1), sc * (B.width ?? 1));
        model.traverse((n) => { if (!n.isBone) return; const nm = n.name || '';
          if (/head$/i.test(nm) && B.head) n.scale.setScalar(B.head);
          else if (/(upperarm|forearm|clavicle)$/i.test(nm) && B.arms) n.scale.setScalar(B.arms);
          else if (/(thigh|calf)$/i.test(nm) && B.legs) n.scale.setScalar(B.legs); });
      }
    },
  };
  return rig;
}

// A prop made from a GLB in the asset kit (buildings, roads, vehicles...). o.glb = prop id, o.gscale = size multiplier.
export function buildGlbProp(o) {
  const root = new THREE.Group();
  const scene = kit.propSync(o.glb);
  let dims = null; const warnings = []; let mixer = null, action = null, pickClip = null, curClip = null, restClip = null, t0 = 0;
  const pinfo = kit.catalog && kit.catalog.props.find((p) => p.id === o.glb);
  const veh = pinfo && pinfo.vehicle, wheels = []; let wheelR = (veh && veh.wheelRadius) || 0.35;       // real cars: catalog.json "vehicle" block (yaw, wheels, glass, paint, seats)
  const gs = (o.gscale || 1) * (pinfo && pinfo.scale ? pinfo.scale : (o.gscale ? 1 : 2));
  if (scene) {
    const box = new THREE.Box3().setFromObject(scene), c = box.getCenter(new THREE.Vector3());
    scene.position.set(-c.x, -box.min.y, -c.z);
    const inner = new THREE.Group(); inner.add(scene); inner.scale.setScalar(gs); root.add(inner);
    if (Array.isArray(o.stretch)) inner.scale.set(gs * (+o.stretch[0] || 1), gs * (+o.stretch[1] || 1), gs * (+o.stretch[2] || 1));   // reshape: [width, height, depth]
    if (o.color && !veh) scene.traverse((n) => { if (n.isMesh && n.material && n.material.name === 'paintable') { n.material = n.material.clone(); n.material.color.set(o.color); } });
    if (o.tint) scene.traverse((n) => { if (!n.isMesh) return; const tinted = (m) => { const c = m.clone(); if (c.color && !/glass|window|windscreen/i.test(c.name || '')) c.color.multiply(new THREE.Color(o.tint)); return c; }; n.material = Array.isArray(n.material) ? n.material.map(tinted) : tinted(n.material); });
    if (veh) {
      if (veh.yaw) inner.rotation.y = veh.yaw * D;
      const glassRe = veh.glass ? new RegExp(veh.glass, 'i') : null;
      scene.traverse((n) => {
        if (veh.wheels && veh.wheels.includes(n.name)) wheels.push({ n, base: n.quaternion.clone() });
        if (!n.isMesh) return;
        // clone materials per instance: SkeletonUtils.clone shares them, so repainting one car repainted every car of that model
        n.material = Array.isArray(n.material) ? n.material.map((m) => m.clone()) : n.material.clone();
        for (const m of [].concat(n.material)) {
          if (glassRe && glassRe.test(m.name)) { m.transparent = true; m.opacity = veh.glassOpacity ?? 0.1; m.envMapIntensity = 0.3; m.depthWrite = false; m.side = THREE.DoubleSide; }
          if (veh.paint && o.color && m.name === veh.paint) m.color.set(o.color);
        }
      });
      if (veh.autoRadius && wheels.length) { root.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(wheels[0].n); wheelR = Math.max(0.01, (bx.max.y - bx.min.y) / 2 / gs); }   // tyre radius measured from the model
    }
    if (!veh) scene.traverse((n) => { if (n.isMesh) { const ms = Array.isArray(n.material) ? n.material : [n.material]; for (const m of ms) if (m && /glass|window|windscreen/i.test(m.name || '')) { m.transparent = true; m.opacity = Math.min(m.opacity ?? 1, 0.32); m.depthWrite = false; } } });   // see people through car windows
    root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root);
    dims = { minx: bb.min.x, maxx: bb.max.x, minz: bb.min.z, maxz: bb.max.z, h: bb.max.y - bb.min.y };
    const clips = kit.propClips(o.glb);
    if (clips.length) {
      mixer = new THREE.AnimationMixer(scene);
      const find = (name) => { const w = String(name || 'idle').toLowerCase(); return clips.find((c) => c.name.toLowerCase() === w) || clips.find((c) => c.name.toLowerCase().split('|').pop() === w) || clips.find((c) => c.name.toLowerCase().includes(w)) || null; };
      pickClip = find;
      // story props stand still until a script asks for motion (a door must not open by itself)
      const first = find(o.anim) || (o.anim || /^lq-/.test(o.glb) ? null : clips[0]);
      restClip = first;
      if (first) { action = playProp(mixer, first); curClip = first; } else if (o.anim) warnings.push(`prop "${o.glb}" has no animation "${o.anim}" (have: ${clips.map((c) => c.name.split('|').pop()).join(', ')})`);
    }
  } else {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8890a8, transparent: true, opacity: 0.5 }));
    m.position.y = 0.5; root.add(m);
    // A known prop whose file is still downloading is NOT an error (it appears as soon as it loads); only a truly unknown id is.
    if (!kit.ready()) warnings.push('Asset kit not loaded (placeholder box)');
    else if (!pinfo) {
      const w = String(o.glb || '').toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2);
      const near = kit.catalog.props.map((q) => q.id).filter((id) => w.some((x) => id.includes(x))).slice(0, 4);
      warnings.push(`unknown kit prop "${o.glb}"` + (near.length ? ` (did you mean: ${near.join(', ')}?)` : ' (search the catalog with kind=props)'));
    }
  }
  const _spin = new THREE.Quaternion(), _ax = new THREE.Vector3(1, 0, 0);
  return {
    root, radius: veh ? 3.2 : 1, height: 2, warnings, dims, useEnv: !!veh, envIntensity: 0.4,
    apply(pose, time, project) {
      root.position.set(pose.px, pose.py, pose.pz);
      root.rotation.set(0, pose.ry * D, (pose.rz || 0) * D);
      root.scale.set(pose.s, pose.s * (pose.sy ?? 1), pose.s);
      if (wheels.length) {                      // wheels roll with the distance driven along the car's own forward axis
        const dist = travelled(project, o.id, time) / (gs * pose.s);
        _spin.setFromAxisAngle(_ax, (veh.spin ?? -1) * dist / wheelR);
        for (const w of wheels) w.n.quaternion.copy(w.base).multiply(_spin);
      }
      if (mixer && time != null) {
        if (o.animTrack && o.animTrack.length) {
          let cur = null; for (const e of o.animTrack) { if (e.t <= time + 1e-6) cur = e; else break; }
          // "idle" on a prop with no idle clip means: stand still. Before the first command, the rest clip plays again.
          const c = cur ? pickClip(cur.clip) || (cur.clip === 'idle' ? null : curClip) : restClip;
          if (c !== curClip) { mixer.stopAllAction(); action = c ? playProp(mixer, c) : null; curClip = c; }
          t0 = cur ? cur.t : 0;
        }
        if (action && action.loop === THREE.LoopOnce) { action.paused = false; action.enabled = true; }   // scrubbing back re-arms a one-shot
        mixer.setTime(((time - t0) + (o.animOffset || 0)) * (o.animSpeed || 1));
      }
    },
  };
}

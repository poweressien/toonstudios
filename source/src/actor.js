// Realistic actor: a GLB avatar driven by mocap clips (project.clips[id]) + lip-sync/face (project.speech[id]).
// The object keeps using ToonStudio's normal px/pz/ry/scale channels, so dragging, keys and camera all still work.
import * as THREE from 'three';
import { kit } from './kit.js';
import { speechState } from './speech.js';
import { repaintActor, addAccessories } from './wardrobe.js';
import { applyLook, applyReach } from './ik.js';

export const ACTOR_SCALE = 1.75;           // real metres -> ToonStudio units (a person ends up ~3 units tall)
const D = Math.PI / 180;
export const DEFAULT_IDLE = 'idle_breathe_01';

const MOODS = {
  happy: { MouthSmileLeft: 0.75, MouthSmileRight: 0.75, CheekSquintLeft: 0.4, CheekSquintRight: 0.4 },
  sad: { BrowInnerUp: 0.8, MouthFrownLeft: 0.6, MouthFrownRight: 0.6, EyeSquintLeft: 0.2, EyeSquintRight: 0.2 },
  angry: { BrowDownLeft: 0.9, BrowDownRight: 0.9, NoseSneerLeft: 0.4, NoseSneerRight: 0.4, MouthPressLeft: 0.3, MouthPressRight: 0.3 },
  surprised: { BrowInnerUp: 0.8, BrowOuterUpLeft: 0.7, BrowOuterUpRight: 0.7, EyeWideLeft: 0.8, EyeWideRight: 0.8, JawOpen: 0.25 },
  worried: { BrowInnerUp: 0.7, BrowDownLeft: 0.2, BrowDownRight: 0.2, MouthFrownLeft: 0.3, MouthFrownRight: 0.3 },
  smug: { MouthSmileLeft: 0.5, MouthSmileRight: 0.15, BrowOuterUpLeft: 0.5, EyeSquintLeft: 0.3, EyeSquintRight: 0.3 },
};
export const MOOD_NAMES = Object.keys(MOODS);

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
  const clips = info ? kit.clipsSync(info.anims) : null;
  const root = new THREE.Group();
  const model = scene || placeholder();
  root.add(model);
  const warnings = [];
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
    const key = name.toLowerCase();
    for (const m of morphMeshes) { const i = m.by[key]; if (i !== undefined) m.mesh.morphTargetInfluences[i] = Math.max(m.mesh.morphTargetInfluences[i], v); }
  };

  if (scene && info) { try { repaintActor(model, o, info); addAccessories(model, o, info); } catch (e) { warnings.push('wardrobe: ' + e.message); console.warn(e); } }
  const mixer = scene ? new THREE.AnimationMixer(model) : null;
  const actions = new Map();
  const act = (name) => {
    if (!clips || !clips[name]) return null;
    let a = actions.get(name);
    if (!a) { a = mixer.clipAction(clips[name]); a.play(); a.enabled = false; actions.set(name, a); }
    return a;
  };

  const rig = {
    root, height: 3, radius: 0.45, shadowR: 1.25, warnings, actor: true, avatar: o.avatar,
    apply(pose, time, project) {
      root.position.set(pose.px, pose.py, pose.pz);
      root.rotation.y = pose.ry * D;
      root.scale.setScalar(ACTOR_SCALE * pose.scale);
      if (!mixer) return;
      // ---- which clip(s) are playing
      const list = (project.clips && project.clips[o.id]) || [];
      let idx = -1;
      for (let i = 0; i < list.length; i++) if (list[i].t <= time + 1e-6) idx = i; else break;
      const local = (e, t) => {
        const c = clips[e.clip]; if (!c) return null;
        let lt = (t - e.t) * (e.speed || 1) + (e.off || 0);
        if (e.loop === false) lt = Math.min(lt, c.duration - 1e-3); else lt = ((lt % c.duration) + c.duration) % c.duration;
        return Math.max(0, lt);
      };
      const cur = idx >= 0 ? list[idx] : { t: 0, clip: DEFAULT_IDLE, loop: true };
      const prev = idx > 0 ? list[idx - 1] : idx === 0 ? { t: 0, clip: DEFAULT_IDLE, loop: true } : null;
      const fade = cur.fade ?? 0.25;
      const w = fade > 0 && prev ? Math.min(1, (time - cur.t) / fade) : 1;
      for (const a of actions.values()) a.enabled = false;
      const setA = (e, wt, t) => {
        let a = act(e.clip), lt = a && local(e, t);
        if (!a || lt === null) { e = { clip: DEFAULT_IDLE, t: e.t, loop: true }; a = act(DEFAULT_IDLE); lt = a && local(e, t); }
        if (!a || lt === null) return;
        a.enabled = true; a.setEffectiveWeight(wt); a.time = lt; a.setEffectiveTimeScale(0);
      };
      if (w < 1 && prev) { setA(prev, 1 - w, time); setA(cur, w, time); } else setA(cur, 1, time);
      mixer.update(0);
      try { root.updateMatrixWorld(true); applyReach(model, root, project, o.id, time); applyLook(model, root, project, o.id, time); } catch (e) { /* IK is optional */ }

      // ---- face: blinks, speech, mood
      for (const m of morphMeshes) m.mesh.morphTargetInfluences.fill(0);
      const ph = (time * 0.37 + o.id.length * 0.31) % 1;       // deterministic blink every ~2.7s
      const bl = ph > 0.94 ? Math.sin(((ph - 0.94) / 0.06) * Math.PI) : 0;
      setMorph('EyeBlinkLeft', bl); setMorph('EyeBlinkRight', bl);
      const sp = speechState(project, o.id, time);
      if (sp) {
        if (sp.v !== 'sil') setMorph(sp.v, sp.w);
        if (sp.jaw) setMorph('JawOpen', sp.jaw);
        if (sp.mood && MOODS[sp.mood]) for (const [k, v] of Object.entries(MOODS[sp.mood])) setMorph(k, v * (sp.moodW ?? 1));
      }
    },
  };
  return rig;
}

// A prop made from a GLB in the asset kit (buildings, roads, vehicles...). o.glb = prop id, o.gscale = size multiplier.
export function buildGlbProp(o) {
  const root = new THREE.Group();
  const scene = kit.propSync(o.glb);
  const warnings = []; let mixer = null, action = null, pickClip = null, curClip = null, t0 = 0;
  const pinfo = kit.catalog && kit.catalog.props.find((p) => p.id === o.glb);
  const gs = (o.gscale || 1) * (pinfo && pinfo.scale ? pinfo.scale : (o.gscale ? 1 : 2));
  if (scene) {
    const box = new THREE.Box3().setFromObject(scene), c = box.getCenter(new THREE.Vector3());
    scene.position.set(-c.x, -box.min.y, -c.z);
    const inner = new THREE.Group(); inner.add(scene); inner.scale.setScalar(gs); root.add(inner);
    const clips = kit.propClips(o.glb);
    if (clips.length) {
      mixer = new THREE.AnimationMixer(scene);
      const find = (name) => { const w = String(name || 'idle').toLowerCase(); return clips.find((c) => c.name.toLowerCase() === w) || clips.find((c) => c.name.toLowerCase().split('|').pop() === w) || clips.find((c) => c.name.toLowerCase().includes(w)) || null; };
      pickClip = find;
      const first = find(o.anim) || (o.anim ? null : clips[0]);
      if (first) { action = mixer.clipAction(first); action.play(); curClip = first; } else warnings.push(`prop "${o.glb}" has no animation "${o.anim}" (have: ${clips.map((c) => c.name.split('|').pop()).join(', ')})`);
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
  return {
    root, radius: 1, height: 2, warnings,
    apply(pose, time) {
      root.position.set(pose.px, pose.py, pose.pz);
      root.rotation.set(0, pose.ry * D, (pose.rz || 0) * D);
      root.scale.set(pose.s, pose.s * (pose.sy ?? 1), pose.s);
      if (mixer && time != null) {
        if (o.animTrack && o.animTrack.length) {
          let cur = null; for (const e of o.animTrack) { if (e.t <= time + 1e-6) cur = e; else break; }
          if (cur) { const c = pickClip(cur.clip); if (c && c !== curClip) { mixer.stopAllAction(); action = mixer.clipAction(c); action.play(); curClip = c; } t0 = cur.t; }
          else t0 = 0;
        }
        mixer.setTime(((time - t0) + (o.animOffset || 0)) * (o.animSpeed || 1));
      }
    },
  };
}

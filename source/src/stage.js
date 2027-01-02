import * as THREE from 'three';
import { applyPerformance } from './perform.js';
import { buildCritter } from './rigs.js';
import { buildProp } from './props.js';
import { buildCharacter, buildCustomProp } from './character.js';
import { buildSet } from './sets.js';
import { buildActor, buildGlbProp } from './actor.js';
import { buildProcProp } from './procprops.js';
import { isProc } from './bodies.js';
import { seatPose, applyAttachments } from './bind.js';
import { Look, resolveLook } from './look.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { evalPose, CAM_CH } from './anim.js';
import { disposeTree } from './toon.js';
import { createFx } from './fx.js';
import { activeBackdrop, fitTexture } from './video.js';
import { actionTime } from './timewarp.js';
import { liveShot, focusAt } from './cine.js';
import { Dof } from './dof.js';
import { styleOf, isLively } from './lively.js';
import { separate } from './collide.js';
import { applySeats, applyCarries, carriedAt, applyVehicle } from './attach.js';
import { physicsReady, collectBodies, simulate, applySim } from './physics.js';
import { bakeRagdolls, hasRagdolls } from './ragdoll.js';
import { planBreaks, applyFrags, clearFrags, collectBreaks, breakSound } from './destroy.js';

const LOOKS = {
  day: { hs: 0xffffff, hg: 0xb8a58c, hi: 1.55, sc: 0xffffff, si: 1.9, sp: [6, 12, 9] },
  golden: { hs: 0xffe3b8, hg: 0x8a6a4a, hi: 1.25, sc: 0xffbf73, si: 2.3, sp: [-8, 5, 10], bg: 0xf2b57e, fog: [28, 95] },
  dusk: { hs: 0xc9bff0, hg: 0x8a7a90, hi: 1.95, sc: 0xffa070, si: 2.1, sp: [-9, 3.5, 8], bg: 0x6f5b8f, fog: [22, 80] },
  night: { hs: 0x5a6ca8, hg: 0x1c2036, hi: 1.15, sc: 0x9db4ff, si: 1.1, sp: [-6, 10, 7], bg: 0x0a1030, fog: [18, 60] },
  overcast: { hs: 0xd5dde6, hg: 0x8b8f94, hi: 1.6, sc: 0xdfe6ee, si: 0.9, sp: [2, 14, 6], bg: 0xaab4bf, fog: [30, 95] },
};
export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 300);
    this.rigs = new Map();
    this.setName = null;
    this.setGroup = null;
    this.selected = null;
    this.aspect = 16 / 9;

    const hemi = new THREE.HemisphereLight(0xffffff, 0xb8a58c, 1.55);
    const sun = new THREE.DirectionalLight(0xffffff, 1.9);
    sun.position.set(6, 12, 9);
    this.scene.add(hemi, sun, sun.target);
    this.hemi = hemi; this.sun = sun;
    this.faceFill = new THREE.DirectionalLight(0xfff1e2, 0); this.scene.add(this.faceFill, this.faceFill.target);   // soft key from the lens, close-ups only
    this.toon = new Look(this);                 // optional cinematic toon style (project.style)

    // soft blob shadow texture
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(20,10,30,0.55)');
    gr.addColorStop(0.6, 'rgba(20,10,30,0.28)');
    gr.addColorStop(1, 'rgba(20,10,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    this.shadowTex = new THREE.CanvasTexture(c);

    this.selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.0, 40),
      new THREE.MeshBasicMaterial({ color: 0x35e0a1, transparent: true, opacity: 0.95, depthTest: false }),
    );
    this.selRing.rotation.x = -Math.PI / 2;
    this.selRing.renderOrder = 60;
    this.selRing.visible = false;
    this.scene.add(this.selRing);
    this.showGizmos = true;
    this.fx = createFx(this.scene);
    this.sim = null; this.simKey = ''; this._simBusy = false; this.onPhysics = null;
  }

  physKey(project) {
    const bodies = project.objects.filter((o) => o.phys && o.kind === 'prop');
    const rag = (project.ragdolls || []).filter((c) => project.objects.some((o) => o.id === c.who));
    const brk = (project.breaks || []).concat(project.objects.filter((o) => o.breakable).map((o) => [o.id, o.breakable, o.pieces]));
    if (!bodies.length && !rag.length && !brk.length) return '';
    return JSON.stringify([brk, rag, project.duration, project.warp, project.fps, (project.fx || []).filter((f) => f.type === 'explosion'), bodies.map((o) => { const p = evalPose(project, o.id, 'prop', 0); return [o.id, o.phys, p.px, p.py, p.pz, p.ry, p.s]; })]);
  }

  // compute (or reuse) the physics result for this project; resolves when pose overrides are ready
  async ensurePhysics(project) {
    const key = this.physKey(project);
    if (!key) { this.sim = null; this.simKey = ''; return null; }
    if (key === this.simKey && this.sim) return this.sim;
    await physicsReady();
    const bodies = collectBodies(this, project);
    const plan = planBreaks(this, project); bodies.push(...plan.bodies);                           // broken props: fragments are ordinary bodies, released at the break time
    this.sim = simulate({ bodies, explosions: (project.fx || []).filter((f) => f.type === 'explosion').map((f) => ({ t: f.t, position: f.position, radius: f.radius, strength: f.strength })), duration: actionTime(project, project.duration), fps: project.fps });
    this.simKey = key;
    // contact effects: every hard impact gets a sound and a dust puff (exported with the film)
    const propHits = (this.sim.hits || []).filter((h) => !String(h.id).startsWith('frag:'));
    project.autoAudio = propHits.slice(0, 40).map((h) => ({ t: h.t, id: 'thud', vol: Math.min(0.8, 0.15 + h.strength * 0.05), auto: true }));
    project.autoFx = propHits.filter((h) => h.strength > 4).slice(0, 40).map((h) => ({ type: 'dust', t: h.t, position: h.position, auto: true }));
    if (this.breakInfo && this.breakInfo.size) {                                                    // the break itself: sound + dust; a few fragment impacts with the material's sound
      for (const [id, b] of this.breakInfo) {
        if (b.sound) project.autoAudio.push({ t: b.t, id: breakSound(b.type), vol: 0.9, auto: true });
        if (b.dust) project.autoFx.push({ type: 'dust', t: b.t, position: b.centre, auto: true });
        let last = -9, n = 0;
        for (const h of (this.sim.hits || []).filter((x) => String(x.id).startsWith(`frag:${id}:`)).sort((p, q) => p.t - q.t)) { if (h.t - last < 0.12 || n >= 10) continue; last = h.t; n++; project.autoAudio.push({ t: h.t, id: breakSound(b.type), vol: Math.min(0.5, 0.15 + h.strength * 0.03), auto: true }); }
      }
    }
    if (hasRagdolls(project)) {                                                                   // knocked-down actors: bake, then add their body-hit sounds
      const rg = await bakeRagdolls(this, project);
      project.autoAudio = (project.autoAudio || []).concat(rg.hits.map((h) => ({ ...h, auto: true })));
      if (rg.pending || plan.pending) { this.simKey = ''; this._ragRetryAt = performance.now() + 500; }          // an actor model was still loading: bake again shortly
    }
    return this.sim;
  }


  // sky: deeper overhead, the plain (fog) colour from mid-frame down so the horizon still blends
  skyTexture(color) {
    const key = color.getHex(); this._skies = this._skies || new Map();
    let tex = this._skies.get(key);
    if (!tex) {
      const c = document.createElement('canvas'); c.width = 4; c.height = 256;
      const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256), top = color.clone().multiplyScalar(0.62);
      gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(0.55, '#' + color.getHexString()); gr.addColorStop(1, '#' + color.getHexString());
      g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
      tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; this._skies.set(key, tex);
    }
    return tex;
  }

  // render level: draft = flat; standard = real sun shadows; cinema = shadows + filmic tone mapping (+ supersampling, motion blur, grain, glow at export)
  applyQuality(project, styled) {
    const q = ['draft', 'standard', 'cinema'].includes(project.quality) ? project.quality : 'standard', r = this.renderer;
    const key = q + ':' + this.rigs.size + ':' + (this.setGroup ? this.setGroup.uuid : '') + (styled ? ':toon' : '');
    if (styled) { this.realShadows = false; if (key === this._qKey) return; this._qKey = key; r.toneMapping = THREE.NoToneMapping; return; }   // the toon style sets its own shadows/lights/tone
    if (key === this._qKey) return; this._qKey = key;
    const on = q !== 'draft'; this.realShadows = on;
    r.shadowMap.enabled = on; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = q === 'cinema' ? (THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping) : THREE.NoToneMapping; r.toneMappingExposure = 1.0;
    const s = this.sun; s.castShadow = on;
    if (on) {
      const m = q === 'cinema' ? 4096 : 2048; if (s.shadow.mapSize.x !== m) { s.shadow.mapSize.set(m, m); if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } }
      const c = s.shadow.camera; c.left = -30; c.right = 30; c.top = 30; c.bottom = -30; c.near = 1; c.far = 80; c.updateProjectionMatrix();
      s.shadow.bias = -0.0006; s.shadow.normalBias = 0.05;
    }
    this.scene.traverse((n) => { if (!n.isMesh) return; const blob = n === this.selRing || (n.material && n.material.userData && n.material.userData.blob); n.castShadow = on && !blob && !n.userData.noShadow && !(n.material && n.material.transparent); n.receiveShadow = on; const ms = Array.isArray(n.material) ? n.material : [n.material]; ms.forEach((m) => { if (m) m.needsUpdate = true; }); });
  }

  setSize(w, h) {
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  rebuild(project) {
    this.builds = (this.builds || 0) + 1;
    for (const r of this.rigs.values()) {
      this.scene.remove(r.root);
      if (r.shadow) { this.scene.remove(r.shadow); r.shadow.geometry.dispose(); r.shadow.material.dispose(); }
      disposeTree(r.root);
    }
    this.rigs.clear(); this.sim = null; this.simKey = ''; clearFrags(this);
    this._qKey = '';                     // fresh meshes must be told to cast and receive shadows again
    if (this.setName !== project.set) {
      if (this.setGroup) this.scene.remove(this.setGroup);
      const s = buildSet(project.set);
      this.setGroup = s.group;
      this.scene.add(s.group);
      this.scene.background = this.bgColor = new THREE.Color(s.bg);
      this.setName = project.set;
    }
    this.warnings = [];
    for (const o of project.objects) {
      let rig;
      try {
        rig = o.avatar ? buildActor(o) : isProc(o.glb) ? buildProcProp(o) : o.glb ? buildGlbProp(o) : o.kind === 'critter' ? (o.design ? buildCharacter(o.design) : buildCritter(o)) : (o.design ? buildCustomProp(o.design) : buildProp(o));
        for (const w of rig.warnings || []) this.warnings.push(`${o.name}: ${w}`);
      } catch (e) {
        this.warnings.push(`${o.name}: could not build (${e.message})`);
        rig = o.kind === 'critter' ? buildCritter({ species: 'cat' }) : buildProp({ type: 'crate' });
      }
      rig.id = o.id;
      rig.kind = o.kind;
      if (rig.useEnv) {            // cars get studio reflections so paint, glass and chrome look real (other props are untouched)
        try {
          if (!this._env) { const pm = new THREE.PMREMGenerator(this.renderer); this._env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
          rig.root.traverse((n) => { if (n.isMesh) for (const m of [].concat(n.material)) if (m && m.isMeshStandardMaterial) { m.envMap = this._env; m.envMapIntensity = rig.envIntensity || 0.9; m.needsUpdate = true; } });
        } catch (e) { this.warnings.push(`${o.name}: reflections unavailable (${e.message})`); }
      }
      if (!rig.sprite) {
        const sh = new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, userData: { blob: true } }),
        );
        sh.rotation.x = -Math.PI / 2;
        sh.position.y = 0.025;
        sh.renderOrder = 1;
        rig.shadow = sh;
        this.scene.add(sh);
      }
      this.scene.add(rig.root);
      this.rigs.set(o.id, rig);
    }
  }

  dispose() { this.renderer.dispose(); }

  // ceiling lamps: {"lamps":[{"at":[x,y,z],"to":[x,z],"color":"#ffd9a0","power":120}]}
  setLamps(lamps) {
    const key = JSON.stringify(lamps || []); if (key === this._lampKey) return; this._lampKey = key;
    for (const l of this._lamps || []) { this.scene.remove(l, l.target); l.dispose(); }
    this._lamps = (lamps || []).map((d, i) => {
      const l = new THREE.SpotLight(d.color || '#ffd9a0', d.power ?? 120, 30, d.angle ?? 0.75, 0.6, 1.3);
      l.position.set(...d.at); l.target.position.set(d.to ? d.to[0] : d.at[0], 0, d.to ? d.to[1] : d.at[2]);
      l.castShadow = i < 2; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0008;
      this.scene.add(l, l.target); l.target.updateMatrixWorld(); return l;
    });
  }

  render(project, t, opts = {}) {
    const time = actionTime(project, t);       // slow motion: everything on screen is evaluated in action time
    if (!this._simBusy) {
      const key = this.physKey(project);
      if (key && key !== this.simKey && performance.now() >= (this._ragRetryAt || 0)) { this._simBusy = true; this.ensurePhysics(project).catch((e) => { this.warnings = [...(this.warnings || []), 'physics: ' + e.message]; this.simKey = key; }).finally(() => { this._simBusy = false; if (this.onPhysics) this.onPhysics(); }); }
      else if (!key) this.sim = null;
    }
    const poses = new Map();
    for (const o of project.objects) if (this.rigs.get(o.id)) poses.set(o.id, evalPose(project, o.id, o.kind, time));
    try { separate(project, poses, time); } catch (e) { /* collisions are a bonus: never break rendering */ }
    try { applySeats(this, project, poses, time); } catch (e) { /* attachments are a bonus */ }
    const finish = (o, rig, pose) => {
      if (rig.shadow) {
        const r = o.kind === 'critter' ? (rig.shadowR || 1.5) * pose.scale * (rig.species === 'mouse' ? 1.2 : 1) : 2.0 * pose.s * (rig.radius || 1);
        const h = Math.max(0, pose.py);
        const k = r * (1 / (1 + h * 0.25));
        rig.shadow.position.x = pose.px; rig.shadow.position.z = pose.pz;
        rig.shadow.scale.set(k, k, k);
        rig.shadow.visible = !this.realShadows && pose.py > -0.9 && (o.kind === 'critter' || pose.s > 0.02) && !((pose.seated || 0) > 0.5);
      }
    };
    const actors = project.objects.filter((o) => o.avatar), others = project.objects.filter((o) => !o.avatar);
    for (const o of actors) { const rig = this.rigs.get(o.id); if (!rig) continue; const pose = poses.get(o.id); pose.seated = Math.max(seatPose(project, o, pose, time) || 0, pose.seated || 0); rig.apply(pose, time, project); applyPerformance(rig, project, o, pose, time); finish(o, rig, pose); }
    try { applyCarries(this, project, poses, time); } catch (e) { /* attachments are a bonus */ }
    for (const o of others) {
      const rig = this.rigs.get(o.id);
      if (!rig) continue;
      const pose = poses.get(o.id);
      rig.apply(pose, time, project);
      if (rig.dims) { try { applyVehicle(rig, o, project, pose, time); } catch (e) { /* optional */ } }
      if (this.sim && o.phys && o.kind === 'prop' && !carriedAt(project, o.id, time) && applySim(this.sim, o.id, time, rig.root)) { pose.px = rig.root.position.x; pose.pz = rig.root.position.z; pose.py = Math.max(0, rig.root.position.y - 0.5); }
      finish(o, rig, pose);
    }
    if (this.breakT && this.breakT.size) for (const [id, bt] of this.breakT) { const rg = this.rigs.get(id); if (rg) { const vis = !(this.sim && time >= bt - 1e-6); rg.root.visible = vis; if (rg.shadow) rg.shadow.visible = vis; } }   // the intact prop is gone once it has broken
    applyFrags(this, this.sim, time);
    const styled = !!resolveLook(styleOf(project));        // toon style (look.js) owns shadows, lights and tone when it is on
    if (!styled && this.toon.cur) this.toon._disable();
    this.applyQuality(project, styled);
    for (const id of applyAttachments(project, this.rigs, time)) { const r = this.rigs.get(id); if (r && r.shadow) r.shadow.visible = false; }   // carried props: no ground shadow
    // sky / light mood of the scene
    this.setLamps(project.lamps);
    const L = LOOKS[(project.look && project.look.sky) || 'day'] || LOOKS.day;
    this.hemi.color.setHex(L.hs); this.hemi.groundColor.setHex(L.hg); this.hemi.intensity = L.hi * (this.realShadows ? 0.5 : 1); this.sun.color.setHex(L.sc); this.sun.intensity = L.si * (this.realShadows ? 1.45 : 1);
    if (project.set === 'avenue') this.hemi.intensity *= 1.7;      // open street: bright sky fill, so people in building shade stay readable   // real shadows need contrast between sun and sky
    if (L.fog) { this._lookBg = this._lookBg || new THREE.Color(); this._lookBg.setHex(L.bg); this.scene.fog = this.scene.fog || new THREE.Fog(L.bg, L.fog[0], L.fog[1]); this.scene.fog.color.setHex(L.bg); const want = project.look && project.look.fog, long = (project.objects || []).some((o) => /^proc-(bridge|tunnel)/.test(o.glb || ''));
      const range = Array.isArray(want) ? want : long ? [L.fog[0] * 2, L.fog[1] * 4] : L.fog;      // long roads need to see further
      this.scene.fog.near = range[0]; this.scene.fog.far = range[1]; if (want === false) this.scene.fog = null; } else this.scene.fog = null;
    // imported video behind (or instead of) the 3D set
    const bd = activeBackdrop(project, time);
    if (bd) { fitTexture(bd.v, this.aspect); this.scene.background = bd.v.tex; if (this.setGroup) this.setGroup.visible = !!project.backdrop.keepSet; }
    else { const base = L.fog ? this._lookBg : this.bgColor; if (base) this.scene.background = this.skyTexture(base); if (this.setGroup) this.setGroup.visible = true; }
    const cp = evalPose(project, 'camera', 'camera', time);
    const cam = this.camera;
    const live = liveShot(this, project, time, this.aspect);                 // ots / frame / dollyzoom override the keyed camera
    if (live) Object.assign(cp, { cx: live.pos.x, cy: live.pos.y, cz: live.pos.z, tx: live.look.x, ty: live.look.y, tz: live.look.z, fov: live.fov });
    this.lookAt = [cp.tx, cp.ty, cp.tz];
    cam.fov = cp.fov;
    cam.position.set(cp.cx, cp.cy, cp.cz);
    const shakeAmt = cp.shake + this.fx.shakeAt(project.fx, time);
    if (shakeAmt > 0.001) {
      const a = Math.min(shakeAmt, 0.6) * 0.16, f = time * 30;
      cam.position.x += Math.sin(f * 1.3) * a * 0.35 + Math.sin(f * 2.9) * a * 0.15;
      cam.position.y += Math.cos(f * 1.7) * a * 0.3 + Math.sin(f * 3.3) * a * 0.12;
    }
    cam.aspect = this.aspect;
    cam.lookAt(cp.tx, cp.ty, cp.tz);
    if (!styled) {                                      // sun comes from the mood's direction; its shadow area follows what the camera looks at
      this.sun.target.position.set(cp.tx, 0, cp.tz); this.sun.target.updateMatrixWorld();
      const [ox, oy, oz] = L.sp, k = 30 / Math.hypot(ox, oy, oz);
      this.sun.position.set(cp.tx + ox * k, oy * k, cp.tz + oz * k);
    }
    const near = Math.max(0, Math.min(1, (13 - Math.hypot(cp.cx - cp.tx, cp.cy - cp.ty, cp.cz - cp.tz)) / 6));
    const warm = /golden|sunset|dusk|night/.test(project.look?.sky || '') ? 1.5 : 1;
    this.faceFill.intensity = styled || project.look?.faceFill === false ? 0 : typeof project.look?.faceFill === 'number' ? project.look.faceFill : Math.max(0.9 * near * warm, project.set === 'avenue' ? 1.1 : 0);
    this.faceFill.position.set(cp.cx, cp.cy + 1.2, cp.cz); this.faceFill.target.position.set(cp.tx, cp.ty, cp.tz); this.faceFill.target.updateMatrixWorld();
    cam.aspect = this.aspect;
    cam.updateProjectionMatrix();

    // selection ring (only in editor view)
    const sel = opts.gizmos !== false && this.showGizmos && this.selected && this.selected !== 'camera' ? this.rigs.get(this.selected) : null;
    if (sel) {
      const p = sel.root.position;
      this.selRing.visible = true;
      this.selRing.position.set(p.x, 0.05, p.z);
      const s = Math.max(0.6, (sel.radius || 0.7) * (sel.kind === 'critter' ? sel.root.scale.x : 1));
      this.selRing.scale.set(s * 1.2, s * 1.2, 1);
    } else this.selRing.visible = false;

    this.fx.update([...(project.fx || []), ...(project.autoFx || [])].map((f) => {
      const o = f.follow && project.objects?.find((x) => x.id === f.follow);
      if (!o) return f;
      const q = evalPose(project, o.id, o.kind, time);
      return { ...f, position: [q.px, q.py, q.pz] };
    }), time);
    this.toon.render(project, time, cam);
    this.focus = project.focus ? focusAt(this, project, time, cam.position) : null;
    if (!project.focus && isLively(project) && !opts.sharp) {                  // lens: on close and medium shots the background softens
      const d = Math.hypot(cp.cx - cp.tx, cp.cy - cp.ty, cp.cz - cp.tz), blur = 0.18 * Math.max(0, Math.min(1, (20 - d) / 8));
      if (blur > 0.01) this.focus = { dist: d, blur };
    }
    if (this.focus) (this.dof || (this.dof = new Dof(this.renderer))).render(this.scene, cam, this.focus.dist, this.focus.blur, this.dofDebug);
  }

  pick(project, ndcX, ndcY) {
    // choose the object whose root is nearest the ray (by screen-space distance)
    let best = null, bd = 0.12;
    const v = new THREE.Vector3();
    for (const o of project.objects) {
      const rig = this.rigs.get(o.id);
      if (!rig) continue;
      v.copy(rig.root.position); v.y += (rig.height || 2) * 0.35 * (rig.root.scale.x || 1);
      v.project(this.camera);
      const d = Math.hypot((v.x - ndcX) * this.aspect * 0.7, v.y - ndcY);
      if (d < bd) { bd = d; best = o.id; }
    }
    return best;
  }

  groundPoint(ndcX, ndcY) {
    const rc = new THREE.Raycaster();
    rc.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
    const t = -rc.ray.origin.y / rc.ray.direction.y;
    if (!isFinite(t) || t < 0) return null;
    return [rc.ray.origin.x + rc.ray.direction.x * t, rc.ray.origin.z + rc.ray.direction.z * t];
  }
}

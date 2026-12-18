import * as THREE from 'three';
import { buildCritter } from './rigs.js';
import { buildProp } from './props.js';
import { buildCharacter, buildCustomProp } from './character.js';
import { buildSet } from './sets.js';
import { buildActor, buildGlbProp } from './actor.js';
import { evalPose, CAM_CH } from './anim.js';
import { disposeTree } from './toon.js';
import { createFx } from './fx.js';
import { activeBackdrop, fitTexture } from './video.js';
import { separate } from './collide.js';
import { physicsReady, collectBodies, simulate, applySim } from './physics.js';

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
    this.hemi = hemi; this.sun = sun; this.scene.add(hemi, sun);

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
    if (!bodies.length) return '';
    return JSON.stringify([project.duration, project.fps, (project.fx || []).filter((f) => f.type === 'explosion'), bodies.map((o) => { const p = evalPose(project, o.id, 'prop', 0); return [o.id, o.phys, p.px, p.py, p.pz, p.ry, p.s]; })]);
  }

  // compute (or reuse) the physics result for this project; resolves when pose overrides are ready
  async ensurePhysics(project) {
    const key = this.physKey(project);
    if (!key) { this.sim = null; this.simKey = ''; return null; }
    if (key === this.simKey && this.sim) return this.sim;
    await physicsReady();
    const bodies = collectBodies(this, project);
    this.sim = simulate({ bodies, explosions: (project.fx || []).filter((f) => f.type === 'explosion').map((f) => ({ t: f.t, position: f.position, radius: f.radius, strength: f.strength })), duration: project.duration, fps: project.fps });
    this.simKey = key; return this.sim;
  }


  setSize(w, h) {
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  rebuild(project) {
    for (const r of this.rigs.values()) {
      this.scene.remove(r.root);
      if (r.shadow) { this.scene.remove(r.shadow); r.shadow.geometry.dispose(); r.shadow.material.dispose(); }
      disposeTree(r.root);
    }
    this.rigs.clear(); this.sim = null; this.simKey = '';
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
        rig = o.avatar ? buildActor(o) : o.glb ? buildGlbProp(o) : o.kind === 'critter' ? (o.design ? buildCharacter(o.design) : buildCritter(o)) : (o.design ? buildCustomProp(o.design) : buildProp(o));
        for (const w of rig.warnings || []) this.warnings.push(`${o.name}: ${w}`);
      } catch (e) {
        this.warnings.push(`${o.name}: could not build (${e.message})`);
        rig = o.kind === 'critter' ? buildCritter({ species: 'cat' }) : buildProp({ type: 'crate' });
      }
      rig.id = o.id;
      rig.kind = o.kind;
      if (!rig.sprite) {
        const sh = new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false }),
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

  render(project, t, opts = {}) {
    const time = t;
    if (!this._simBusy) {
      const key = this.physKey(project);
      if (key && key !== this.simKey) { this._simBusy = true; this.ensurePhysics(project).catch((e) => { this.warnings = [...(this.warnings || []), 'physics: ' + e.message]; this.simKey = key; }).finally(() => { this._simBusy = false; if (this.onPhysics) this.onPhysics(); }); }
      else if (!key) this.sim = null;
    }
    const poses = new Map();
    for (const o of project.objects) if (this.rigs.get(o.id)) poses.set(o.id, evalPose(project, o.id, o.kind, time));
    try { separate(project, poses, time); } catch (e) { /* collisions are a bonus: never break rendering */ }
    for (const o of project.objects) {
      const rig = this.rigs.get(o.id);
      if (!rig) continue;
      const pose = poses.get(o.id);
      rig.apply(pose, time, project);
      if (this.sim && o.phys && o.kind === 'prop' && applySim(this.sim, o.id, time, rig.root)) { pose.px = rig.root.position.x; pose.pz = rig.root.position.z; pose.py = Math.max(0, rig.root.position.y - 0.5); }
      if (rig.shadow) {
        const r = o.kind === 'critter' ? (rig.shadowR || 1.5) * pose.scale * (rig.species === 'mouse' ? 1.2 : 1) : 2.0 * pose.s * (rig.radius || 1);
        const h = Math.max(0, pose.py);
        const k = r * (1 / (1 + h * 0.25));
        rig.shadow.position.x = pose.px; rig.shadow.position.z = pose.pz;
        rig.shadow.scale.set(k, k, k);
        rig.shadow.visible = pose.py > -0.9 && (o.kind === 'critter' || pose.s > 0.02);
      }
    }
    // sky / light mood of the scene
    const L = LOOKS[(project.look && project.look.sky) || 'day'] || LOOKS.day;
    this.hemi.color.setHex(L.hs); this.hemi.groundColor.setHex(L.hg); this.hemi.intensity = L.hi; this.sun.color.setHex(L.sc); this.sun.intensity = L.si; this.sun.position.set(...L.sp);
    if (L.fog) { this._lookBg = this._lookBg || new THREE.Color(); this._lookBg.setHex(L.bg); this.scene.fog = this.scene.fog || new THREE.Fog(L.bg, L.fog[0], L.fog[1]); this.scene.fog.color.setHex(L.bg); this.scene.fog.near = L.fog[0]; this.scene.fog.far = L.fog[1]; } else this.scene.fog = null;
    // imported video behind (or instead of) the 3D set
    const bd = activeBackdrop(project, time);
    if (bd) { fitTexture(bd.v, this.aspect); this.scene.background = bd.v.tex; if (this.setGroup) this.setGroup.visible = !!project.backdrop.keepSet; }
    else { if (L.fog) this.scene.background = this._lookBg; else if (this.bgColor) this.scene.background = this.bgColor; if (this.setGroup) this.setGroup.visible = true; }
    const cp = evalPose(project, 'camera', 'camera', time);
    const cam = this.camera;
    cam.fov = cp.fov;
    cam.position.set(cp.cx, cp.cy, cp.cz);
    const shakeAmt = cp.shake + this.fx.shakeAt(project.fx, time);
    if (shakeAmt > 0.001) {
      const a = shakeAmt * 0.5, f = time * 55;
      cam.position.x += Math.sin(f * 1.3) * a * 0.35 + Math.sin(f * 2.9) * a * 0.15;
      cam.position.y += Math.cos(f * 1.7) * a * 0.3 + Math.sin(f * 3.3) * a * 0.12;
    }
    cam.lookAt(cp.tx, cp.ty, cp.tz);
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

    this.fx.update(project.fx, time);
    this.renderer.render(this.scene, cam);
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

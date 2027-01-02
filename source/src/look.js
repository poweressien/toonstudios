// LOOK: the "animated feature film" render style ("The Bad Guys", "Spider-Verse"-ish): painted cel shading, ink outlines, cast shadows,
// warm key / cool rim lighting and a cinematic grade (tone curve, vignette, film grain, widescreen bars).
// Switch it on per scene or for the whole film:   "style": "badguys"   (or an object that overrides single values, see PRESETS)
// It is applied inside Stage.render, so the editor preview, screenshots and MP4 export all agree.
import { styleOf } from './lively.js';
import * as THREE from 'three';

export const PRESETS = {
  badguys: {                                   // punchy, saturated, strong ink lines, warm sun + cool rim
    steps: [0.42, 0.78, 1.0], softness: 0.0,   // cel ramp (3 tones)
    outline: { actors: 2.4, props: 1.6, color: '#150c20' },    // px on a 720p frame (scales with resolution)
    sun: { color: '#ffe7c4', intensity: 2.5, hemiSky: '#bcd6ff', hemiGround: '#6b5d56', hemi: 1.15 },
    rim: { color: '#7fd8ff', intensity: 0.9 },
    shadows: true,
    grade: { exposure: 1.06, saturation: 1.22, contrast: 1.1, shadowTint: [0.86, 0.92, 1.12], highlightTint: [1.1, 1.02, 0.9], vignette: 0.32, grain: 0.028, letterbox: 0 },
  },
  night: {                                      // neon night heist
    steps: [0.28, 0.62, 1.0], softness: 0.0,
    outline: { actors: 1.9, props: 1.3, color: '#07040f' },
    sun: { color: '#8aa8ff', intensity: 1.35, hemiSky: '#3b4aa8', hemiGround: '#1a1030', hemi: 0.9 },
    rim: { color: '#ff5fb8', intensity: 1.6 },
    shadows: true,
    grade: { exposure: 1.1, saturation: 1.3, contrast: 1.14, shadowTint: [0.8, 0.88, 1.25], highlightTint: [1.15, 0.95, 1.05], vignette: 0.4, grain: 0.032, letterbox: 0 },
  },
  realistic: {                                  // soft filmic shading, no ink lines, neutral-warm grade
    steps: [0.18, 0.32, 0.46, 0.6, 0.74, 0.87, 1.0], softness: 0.95,
    outline: { actors: 0, props: 0, color: '#000000' },
    sun: { color: '#fff0dc', intensity: 2.6, hemiSky: '#a9c4e8', hemiGround: '#5a5148', hemi: 1.0 },
    rim: { color: '#bcd4ff', intensity: 0.5 },
    shadows: true,
    grade: { exposure: 1.0, saturation: 0.95, contrast: 1.12, shadowTint: [0.92, 0.96, 1.06], highlightTint: [1.06, 1.02, 0.96], vignette: 0.28, grain: 0.03, letterbox: 0 },
  },
  anime: {                                      // hard 2-tone cel, thin dark lines, bright saturated colour
    steps: [0.62, 1.0], softness: 0.0,
    outline: { actors: 1.4, props: 1.0, color: '#1a1226' },
    sun: { color: '#fffaf0', intensity: 2.3, hemiSky: '#d6e8ff', hemiGround: '#8e8aa0', hemi: 1.3 },
    rim: { color: '#ffffff', intensity: 0.5 },
    shadows: true,
    grade: { exposure: 1.08, saturation: 1.35, contrast: 1.05, shadowTint: [0.95, 0.95, 1.1], highlightTint: [1.05, 1.03, 1.0], vignette: 0.1, grain: 0.0, letterbox: 0 },
  },
  lowpoly: {                                    // flat, bold, no lines
    steps: [0.5, 0.8, 1.0], softness: 0.0,
    outline: { actors: 0, props: 0, color: '#000000' },
    sun: { color: '#fff4e0', intensity: 2.2, hemiSky: '#cfe0ff', hemiGround: '#8a7f78', hemi: 1.3 },
    rim: { color: '#ffffff', intensity: 0.2 },
    shadows: true,
    grade: { exposure: 1.05, saturation: 1.15, contrast: 1.0, shadowTint: [1, 1, 1], highlightTint: [1, 1, 1], vignette: 0.0, grain: 0.0, letterbox: 0 },
  },
  noir: {                                       // black-and-white high contrast, hard light
    steps: [0.2, 0.55, 1.0], softness: 0.15,
    outline: { actors: 0, props: 0, color: '#000000' },
    sun: { color: '#ffffff', intensity: 3.0, hemiSky: '#666666', hemiGround: '#111111', hemi: 0.5 },
    rim: { color: '#ffffff', intensity: 1.0 },
    shadows: true,
    grade: { exposure: 1.05, saturation: 0.0, contrast: 1.3, shadowTint: [1, 1, 1], highlightTint: [1, 1, 1], vignette: 0.5, grain: 0.05, letterbox: 2.39 },
  },
  storybook: {                                  // soft painted, thin lines
    steps: [0.55, 0.85, 1.0], softness: 0.1,
    outline: { actors: 1.2, props: 0.8, color: '#3a2638' },
    sun: { color: '#fff1d6', intensity: 2.1, hemiSky: '#cfe3ff', hemiGround: '#9a8a7a', hemi: 1.4 },
    rim: { color: '#ffd9a8', intensity: 0.6 },
    shadows: true,
    grade: { exposure: 1.04, saturation: 1.12, contrast: 1.04, shadowTint: [0.95, 0.96, 1.05], highlightTint: [1.05, 1.02, 0.96], vignette: 0.18, grain: 0.015, letterbox: 0 },
  },
};

export function resolveLook(spec) {
  if (!spec) return null;
  const name = typeof spec === 'string' ? spec : (spec.preset || 'badguys');
  const base = PRESETS[name]; if (!base) return null;
  const o = typeof spec === 'object' ? spec : {};
  const deep = (a, b) => { const r = { ...a }; for (const k of Object.keys(b || {})) r[k] = a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) && b[k] && typeof b[k] === 'object' ? deep(a[k], b[k]) : b[k]; return r; };
  const L = deep(base, { ...o, preset: undefined });
  if (o.widescreen) L.grade.letterbox = o.widescreen === true ? 2.39 : +o.widescreen;
  return L;
}

const RAMP = new Map();
function ramp(steps, softness) {
  const key = steps.join(',') + softness;
  if (RAMP.has(key)) return RAMP.get(key);
  const n = 64, data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n; let v = steps[steps.length - 1];
    for (let k = 0; k < steps.length; k++) { const edge = (k + 1) / steps.length; if (x <= edge) { v = steps[k]; if (softness > 0 && k + 1 < steps.length) { const f = Math.min(1, Math.max(0, (x - (edge - softness / steps.length)) / (softness / steps.length))); v = steps[k] + (steps[k + 1] - steps[k]) * f; } break; } }
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.round(v * 255); data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  RAMP.set(key, tex); return tex;
}

const COPY = ['map', 'alphaMap', 'aoMap', 'emissiveMap', 'lightMap'];
function toToon(m, L) {
  if (!m || m.isMeshToonMaterial || m.isMeshBasicMaterial || m.isShaderMaterial || m.isSpriteMaterial) return m;
  const t = new THREE.MeshToonMaterial({ color: m.color ? m.color.clone() : 0xffffff, gradientMap: ramp(L.steps, L.softness) });
  for (const k of COPY) if (m[k]) t[k] = m[k];
  if (m.emissive) { t.emissive.copy(m.emissive); t.emissiveIntensity = m.emissiveIntensity; }
  t.transparent = m.transparent; t.opacity = m.opacity; t.side = m.side; t.alphaTest = m.alphaTest; t.depthWrite = m.depthWrite; t.vertexColors = m.vertexColors;
  t.name = m.name; t.userData.__orig = m;
  // rim light: a narrow bright edge on the shadow-side of every cel surface
  t.onBeforeCompile = (sh) => {
    sh.uniforms.rimColor = { value: new THREE.Color(L.rim.color) }; sh.uniforms.rimK = { value: L.rim.intensity };
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec3 rimColor; uniform float rimK;\nvoid main() {')
      .replace('#include <opaque_fragment>', 'float rimF = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 3.0);\n  outgoingLight += rimColor * rimF * rimK * 0.32;\n  #include <opaque_fragment>');
  };
  return t;
}

// screen-space ink line: push each back-face vertex outward along its (skinned) normal by a constant number of pixels
const OUTLINE_VERT_PATCH = (sh, u) => {
  sh.uniforms.uPx = u;
  sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform vec2 uPx;\nvoid main() {').replace('#include <project_vertex>',
    '#include <project_vertex>\n  { vec3 nrm = normalize(normalMatrix * objectNormal); vec2 d = (projectionMatrix * vec4(nrm, 0.0)).xy; float dl = length(d); if (dl > 1e-5) gl_Position.xy += (d / dl) * uPx * gl_Position.w; }');
};

export class Look {
  constructor(stage) {
    this.stage = stage; this.cur = null; this.key = '';
    this.rt = null; this.quad = null; this.rim = new THREE.DirectionalLight(0xffffff, 0); this.rim.visible = false; stage.scene.add(this.rim, this.rim.target);
    this.outlineMats = new Map();
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, aspect: { value: 16 / 9 }, time: { value: 0 }, res: { value: new THREE.Vector2(1280, 720) }, exposure: { value: 1 }, saturation: { value: 1 }, contrast: { value: 1 },
        shadowTint: { value: new THREE.Vector3(1, 1, 1) }, highlightTint: { value: new THREE.Vector3(1, 1, 1) }, vignette: { value: 0 }, grain: { value: 0 }, letterbox: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float aspect, time, exposure, saturation, contrast, vignette, grain, letterbox; uniform vec2 res; uniform vec3 shadowTint, highlightTint;
        vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
        void main(){
          vec3 c = texture2D(tDiffuse, vUv).rgb * exposure;
          c = mix(c, aces(c), 0.55);                                   // gentle filmic shoulder, keeps the cel colours punchy
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(c, c * shadowTint, smoothstep(0.55, 0.0, l)); c = mix(c, c * highlightTint, smoothstep(0.35, 1.0, l));
          c = mix(vec3(l), c, saturation);
          c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));                // linear -> sRGB
          c = (c - 0.5) * contrast + 0.5;
          float d = length((vUv - 0.5) * vec2(aspect, 1.0)) / length(vec2(aspect, 1.0) * 0.5);
          c *= 1.0 - vignette * smoothstep(0.42, 1.05, d);
          float g = fract(sin(dot(vUv * res + fract(time * 7.13) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);
          c += (g - 0.5) * grain;
          if (letterbox > 0.0 && aspect < letterbox) { float m = (1.0 - aspect / letterbox) * 0.5; if (vUv.y < m || vUv.y > 1.0 - m) c = vec3(0.0); }
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(geo, this.mat); this.quad.frustumCulled = false; this.postScene = new THREE.Scene(); this.postScene.add(this.quad);
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  // ---- switching the look on/off for the current rigs
  _rigMeshes(rig) { const out = []; rig.root.traverse((n) => { if ((n.isMesh || n.isSkinnedMesh) && !n.userData.__outline) out.push(n); }); return out; }

  _enable(L) {
    const st = this.stage, r = st.renderer;
    st.hemi.color.set(L.sun.hemiSky); st.hemi.groundColor.set(L.sun.hemiGround); st.hemi.intensity = L.sun.hemi;
    st.sun.color.set(L.sun.color); st.sun.intensity = L.sun.intensity;
    this.rim.color.set(L.rim.color); this.rim.intensity = L.rim.intensity; this.rim.visible = true;
    r.shadowMap.enabled = !!L.shadows; r.shadowMap.type = THREE.PCFSoftShadowMap;
    st.sun.castShadow = !!L.shadows; st.sun.shadow.mapSize.set(2048, 2048); st.sun.shadow.bias = -0.0004; st.sun.shadow.normalBias = 0.04;
    const c = st.sun.shadow.camera; c.left = c.bottom = -26; c.right = c.top = 26; c.near = 1; c.far = 90; c.updateProjectionMatrix();
    this.key = JSON.stringify(L);
  }
  _disable() {
    const st = this.stage, r = st.renderer;
    for (const rig of st.rigs.values()) this._restoreRig(rig);
    st.hemi.color.set(0xffffff); st.hemi.groundColor.set(0xb8a58c); st.hemi.intensity = 1.55; st.sun.color.set(0xffffff); st.sun.intensity = 1.9; st.sun.castShadow = false;
    r.shadowMap.enabled = false; this.rim.visible = false; this.key = ''; this.cur = null;
    if (st.setGroup) st.setGroup.traverse((n) => { if (n.isMesh) { n.receiveShadow = false; if (n.userData.__origMat) { n.material = n.userData.__origMat; delete n.userData.__origMat; } } });
    st.scene.traverse((n) => { if (n.isMesh && n.material) for (const m of [].concat(n.material)) m.needsUpdate = true; });
  }
  _restoreRig(rig) {
    const drop = [];
    rig.root.traverse((n) => {
      if (n.userData.__outline) { drop.push(n); return; }
      if (n.isMesh && n.userData.__origMat) { n.material = n.userData.__origMat; delete n.userData.__origMat; n.castShadow = n.receiveShadow = false; }
    });
    for (const n of drop) n.parent && n.parent.remove(n);
    rig.__looked = false;
  }

  _styleRig(rig, o, L, ou) {
    const px = o.avatar || o.kind === 'critter' ? L.outline.actors : L.outline.props;
    for (const mesh of this._rigMeshes(rig)) {
      if (!mesh.userData.__origMat) {                       // first time: swap to cel material
        mesh.userData.__origMat = mesh.material;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => toToon(m, L)) : toToon(mesh.material, L);
        mesh.castShadow = L.shadows; mesh.receiveShadow = L.shadows;
        const mats = [].concat(mesh.material), transparent = mats.some((m) => m && m.transparent && m.opacity < 0.9);
        const cut = [].concat(mesh.userData.__origMat).map((m) => !!(m && (m.alphaTest > 0 || m.transparent || m.alphaMap)));   // hair cards, lashes: a line round them paints the whole card
        if (px > 0 && !transparent && !cut.every(Boolean) && !mesh.userData.__noOutline) {
          const mat = new THREE.MeshLambertMaterial({ color: 0x000000, side: THREE.BackSide });
          mat.color.set(L.outline.color); mat.emissive = new THREE.Color(L.outline.color); mat.emissiveIntensity = 1;
          const u = { value: new THREE.Vector2() }; mat.userData.u = u; mat.onBeforeCompile = (sh) => OUTLINE_VERT_PATCH(sh, u);
          const skins = Array.isArray(mesh.material) && cut.some(Boolean) ? cut.map((c) => { if (!c) return mat; const none = mat.clone(); none.visible = false; none.userData.u = u; return none; }) : mat;
          const line = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, skins) : new THREE.Mesh(mesh.geometry, skins);
          if (mesh.isSkinnedMesh) { line.bind(mesh.skeleton, mesh.bindMatrix); }
          if (mesh.morphTargetInfluences) { line.morphTargetInfluences = mesh.morphTargetInfluences; line.morphTargetDictionary = mesh.morphTargetDictionary; }
          line.userData.__outline = true; line.userData.src = mesh; line.frustumCulled = false; line.renderOrder = mesh.renderOrder;
          mesh.add(line);                                    // child inherits the mesh's transform
        }
      }
      // keep textures that finish loading/repainting after the swap in sync
      const cm = [].concat(mesh.material), om = [].concat(mesh.userData.__origMat);
      for (let i = 0; i < cm.length; i++) { const a = cm[i], b = om[i]; if (a && b && a !== b) { if (a.map !== b.map) { a.map = b.map; a.needsUpdate = true; } if (b.color && !a.color.equals(b.color)) a.color.copy(b.color); } }
    }
    rig.__looked = true;
  }

  // per frame: update outline widths (constant on-screen thickness) and lights
  _frame(L, project, cam, size) {
    const st = this.stage;
    if (!(project.look && project.look.sky)) {          // no sky chosen: the style sets the lights; with a sky, the sky keeps its lights
      st.hemi.color.set(L.sun.hemiSky); st.hemi.groundColor.set(L.sun.hemiGround); st.hemi.intensity = L.sun.hemi;
      st.sun.color.set(L.sun.color); st.sun.intensity = L.sun.intensity;
    }
    for (const [id, rig] of st.rigs) {
      const o = project.objects.find((x) => x.id === id); if (!o) continue;
      if (!rig.__looked) this._styleRig(rig, o, L);
      const px = (o.avatar || o.kind === 'critter' ? L.outline.actors : L.outline.props) * (size.y / 720);
      rig.root.traverse((n) => {
        if (!n.userData.__outline) return;
        n.material.userData.u.value.set((2 * px) / size.x, (2 * px) / size.y);
        n.visible = n.userData.src.visible;
      });
      if (rig.shadow) rig.shadow.visible = false;                                 // real cast shadows replace the blob
    }
    if (st.setGroup && !st.setGroup.userData.__looked) { st.setGroup.traverse((n) => { if (n.isMesh) { n.receiveShadow = L.shadows; n.castShadow = false; } }); st.setGroup.userData.__looked = true; }
    // sun follows the camera target so the shadow map always covers what is on screen; rim light comes from behind the action
    const cp = this._target || new THREE.Vector3();
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    cp.copy(cam.position).addScaledVector(dir, 14); cp.y = Math.max(0, Math.min(cp.y, 3));
    st.sun.position.copy(cp).add(new THREE.Vector3(10, 22, 14)); st.sun.target.position.copy(cp); st.sun.target.updateMatrixWorld();
    this.rim.position.copy(cp).addScaledVector(dir, 16).add(new THREE.Vector3(0, 9, 0)); this.rim.target.position.copy(cp); this.rim.target.updateMatrixWorld();
    this._target = cp;
  }

  render(project, time, cam) {
    const st = this.stage, r = st.renderer, L = resolveLook(styleOf(project));
    if (!L) { if (this.cur) this._disable(); r.render(st.scene, cam); return; }
    const key = JSON.stringify(L);
    if (key !== this.key) { if (this.cur) { for (const rig of st.rigs.values()) this._restoreRig(rig); } this._enable(L); this.cur = L; st.scene.traverse((n) => { if (n.isMesh && n.material) for (const m of [].concat(n.material)) m.needsUpdate = true; }); if (st.setGroup) st.setGroup.userData.__looked = false; }
    const size = r.getSize(new THREE.Vector2());
    this._frame(L, project, cam, size);
    if (!this.rt || this.rt.width !== size.x || this.rt.height !== size.y) { if (this.rt) this.rt.dispose(); this.rt = new THREE.WebGLRenderTarget(size.x, size.y, { samples: 4, type: THREE.UnsignedByteType }); }
    const u = this.mat.uniforms, g = L.grade;
    u.tDiffuse.value = this.rt.texture; u.aspect.value = size.x / size.y; u.time.value = time; u.res.value.set(size.x, size.y);
    u.exposure.value = g.exposure; u.saturation.value = g.saturation; u.contrast.value = g.contrast; u.vignette.value = g.vignette; u.grain.value = g.grain; u.letterbox.value = g.letterbox || 0;
    u.shadowTint.value.set(...g.shadowTint); u.highlightTint.value.set(...g.highlightTint);
    r.setRenderTarget(this.rt); r.clear(); r.render(st.scene, cam);
    r.setRenderTarget(null); r.render(this.postScene, this.postCam);
  }
}

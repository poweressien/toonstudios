// DEPTH OF FIELD as a last pass over the finished picture (works with and without the toon style).
// 1) redraw the scene's depth only, 2) copy the canvas, 3) blur each pixel by how far it is from the focus distance.
import * as THREE from 'three';

const frag = `
uniform sampler2D tColor, tDepth, tCover, tCoverDepth; uniform vec2 px; uniform float near, far, focus, radius, debug;
varying vec2 vUv;
float linear(float raw) { float z = raw * 2.0 - 1.0; return (2.0 * near * far) / (far + near - z * (far - near)); }
float cocAt(float d) { return clamp(abs(1.0 - focus / d) * 2.4 - 0.08, 0.0, 1.0); }
// blur amount and distance of a pixel: the solid surface, pulled towards any glass or smoke in front of it.
// In-focus glass stays crisp even when faint; out-of-focus glass only softens what is behind it as far as you can see it.
vec2 lens(vec2 uv) {
  float d = linear(texture2D(tDepth, uv).x), c = cocAt(d), cover = texture2D(tCover, uv).a;
  if (cover > 0.02) {
    float dt = linear(texture2D(tCoverDepth, uv).x);
    if (dt < d) { float ct = cocAt(dt), k = ct < c ? clamp(cover * 2.5, 0.0, 1.0) : cover * cover; c = mix(c, ct, k); if (k > 0.5) d = dt; }
  }
  return vec2(c * radius, d);
}
void main() {
  vec2 me = lens(vUv);
  if (debug > 0.5) { gl_FragColor = vec4(vec3(me.x / max(radius, 1e-4)), 1.0); return; }
  vec3 sum = texture2D(tColor, vUv).rgb; float total = 1.0;
  float reach = max(me.x, radius * 0.6);
  for (int i = 1; i < 64; i++) {
    float r = sqrt(float(i) / 63.0) * reach, a = float(i) * 2.39996323;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * r * px;
    vec2 s = lens(uv); float c = s.x;
    if (s.y > me.y + 0.05) c = min(c, me.x);                 // what is behind never spills over a sharp subject
    float w = smoothstep(r - 1.0, r + 1.0, c);
    sum += texture2D(tColor, uv).rgb * w; total += w;
  }
  gl_FragColor = vec4(sum / total, 1.0);
}`;

export class Dof {
  constructor(renderer) {
    this.r = renderer;
    this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, tDepth: { value: null }, tCover: { value: null }, tCoverDepth: { value: null }, debug: { value: 0 }, px: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 300 }, focus: { value: 10 }, radius: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: frag, depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Scene(); this.quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.cam = new THREE.Camera();
    this.size = new THREE.Vector2();
  }

  _fit() {
    const s = this.r.getSize(new THREE.Vector2());
    if (s.equals(this.size)) return;
    this.size.copy(s);
    if (this.rt) { this.rt.dispose(); this.cover.dispose(); this.color.dispose(); }
    this.cover = new THREE.WebGLRenderTarget(s.x, s.y, { depthTexture: new THREE.DepthTexture(s.x, s.y) });
    this.rt = new THREE.WebGLRenderTarget(s.x, s.y, { depthTexture: new THREE.DepthTexture(s.x, s.y) });
    this.color = new THREE.FramebufferTexture(s.x, s.y);
    this.color.minFilter = this.color.magFilter = THREE.LinearFilter;
  }

  render(scene, camera, focus, blur, debug = false) {
    this._fit();
    const r = this.r, solid = new Set(), thin = new Set(), skip = new Set();
    r.copyFramebufferToTexture(this.color);                  // the finished frame
    scene.traverse((n) => {                                  // sort materials: solid surfaces, see-through (glass, smoke, sparks), neither (outline shells, lines)
      if (!(n.isMesh || n.isPoints || n.isSprite || n.isLine)) return;
      for (const m of [].concat(n.material)) {
        if (!m || !m.visible) continue;
        if (n.isLine || m.side === THREE.BackSide || (m.userData && m.userData.blob)) skip.add(m);
        else if (m.transparent || n.isPoints || n.isSprite) thin.add(m);
        else solid.add(m);
      }
    });
    const bg = scene.background, auto = r.shadowMap.autoUpdate, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    scene.background = null; r.shadowMap.autoUpdate = false;
    // 1) depth of solid surfaces
    for (const m of [...thin, ...skip]) m.visible = false;
    scene.overrideMaterial = this.depthMat;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
    scene.overrideMaterial = null;
    for (const m of thin) m.visible = true;
    // 2) how much the see-through things cover each pixel (alpha) and how far away the nearest one is
    for (const m of solid) m.visible = false;
    const wrote = [...thin].map((m) => [m, m.depthWrite]); for (const m of thin) m.depthWrite = true;
    r.setClearColor(0x000000, 0); r.setRenderTarget(this.cover); r.clear(); r.render(scene, camera);
    for (const [m, w] of wrote) m.depthWrite = w;
    for (const m of [...solid, ...skip]) m.visible = true;
    r.setRenderTarget(null); r.setClearColor(clear, alpha); scene.background = bg; r.shadowMap.autoUpdate = auto;
    const u = this.mat.uniforms;
    u.tColor.value = this.color; u.tDepth.value = this.rt.depthTexture; u.tCover.value = this.cover.texture; u.tCoverDepth.value = this.cover.depthTexture;
    u.px.value.set(1 / this.size.x, 1 / this.size.y); u.debug.value = debug ? 1 : 0;
    u.near.value = camera.near; u.far.value = camera.far; u.focus.value = focus; u.radius.value = blur * this.size.y * 0.022;
    r.render(this.quad, this.cam);
  }
}

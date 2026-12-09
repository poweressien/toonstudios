import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// 3-step toon ramp
const gradient = (() => {
  const d = new Uint8Array([105, 185, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const matCache = new Map();
export function toonMat(color, extra = {}) {
  const key = new THREE.Color(color).getHexString() + JSON.stringify(extra);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...extra });
    matCache.set(key, m);
  }
  return m;
}

export function outlineMat(uniform, color = 0x1b1320) {
  return new THREE.ShaderMaterial({
    uniforms: { w: uniform, c: { value: new THREE.Color(color) } },
    vertexShader: `uniform float w;
      void main(){ vec3 p = position + normalize(normal) * w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform vec3 c;
      void main(){
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
  });
}

const outCache = new WeakMap();
export function outlineGeo(geo) {
  let o = outCache.get(geo);
  if (o) return o;
  o = geo.clone();
  o.deleteAttribute('normal');
  o.deleteAttribute('uv');
  const m = mergeVertices(o, 1e-3);
  m.computeVertexNormals();
  outCache.set(geo, m);
  return m;
}

// toon-shaded mesh with inverted-hull outline. `ou` is a shared {value} uniform.
export function toonMesh(geo, color, ou, opts = {}) {
  const g = new THREE.Group();
  const fill = new THREE.Mesh(geo, opts.mat || toonMat(color, opts.matExtra || {}));
  g.add(fill);
  if (!opts.noOutline && ou) g.add(new THREE.Mesh(outlineGeo(geo), outlineMat(ou)));
  g.userData.fill = fill;
  return g;
}

export const ell = (rx, ry, rz, ws = 28, hs = 18) => new THREE.SphereGeometry(1, ws, hs).scale(rx, ry, rz);
export const cyl = (r1, r2, h, seg = 20) => new THREE.CylinderGeometry(r1, r2, h, seg);
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

export function disposeTree(o) {
  o.traverse((n) => {
    if (n.isMesh) {
      n.geometry && !n.geometry.userData.shared && n.geometry.dispose();
      if (n.material && n.material.isShaderMaterial) n.material.dispose();
    }
  });
}

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

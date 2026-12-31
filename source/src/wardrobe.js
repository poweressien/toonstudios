// Wardrobe: change skin tone, hair colour, clothing fabric and add accessories (gele, fila, agbada, cane, beads...)
// on the realistic people. Colours are re-painted from small masks shipped with the kit (wardrobe/<id>_*_mask.png).
import * as THREE from 'three';
import { kit } from './kit.js';

export const SKIN = {
  deep: [78, 50, 38], dark: [105, 68, 48], brown: [138, 92, 64], 'light-brown': [170, 120, 86], tan: [198, 150, 108], olive: [205, 165, 120], light: [232, 190, 160], pale: [240, 208, 186],
};
export const HAIR = {
  black: [24, 20, 20], 'dark-brown': [55, 36, 26], brown: [88, 58, 38], auburn: [110, 50, 30], blonde: [196, 158, 90], ginger: [170, 80, 40],
  grey: [140, 140, 142], silver: [185, 187, 190], white: [226, 226, 226],
};
// fabric presets: [pattern, [colours...]]
export const FABRIC = {
  'ankara-blue': ['ankara', ['#0b3d91', '#f5c518', '#ffffff', '#d7263d']], 'ankara-red': ['ankara', ['#b3122b', '#111111', '#f4a300', '#ffffff']],
  'ankara-green': ['ankara', ['#0a7a3d', '#f5d33f', '#ffffff', '#cc2f2f']], 'ankara-orange': ['ankara', ['#e8650a', '#2a1a6e', '#ffe08a', '#ffffff']],
  'ankara-purple': ['ankara', ['#5b1f8a', '#f1c40f', '#ff7aa8', '#ffffff']], 'ankara-teal': ['ankara', ['#087f8c', '#ffbf00', '#ffffff', '#c1272d']],
  'kente-gold': ['kente', ['#f2b705', '#0b7a3b', '#c1121f', '#111111']], 'kente-royal': ['kente', ['#1d3fa6', '#f2b705', '#c1121f', '#0b7a3b']],
  'adire-indigo': ['adire', ['#16306e', '#dfe9ff']], 'adire-green': ['adire', ['#145a32', '#e4f5e8']],
  'asooke-wine': ['asooke', ['#6d1030', '#e0b84c']], 'asooke-blue': ['asooke', ['#143a73', '#e8d28a']], 'asooke-gold': ['asooke', ['#b8892a', '#fff0b8']],
  'lace-white': ['solid', ['#f4f1ea']], 'white': ['solid', ['#f4f4f2']], 'black': ['solid', ['#1b1b1d']], 'cream': ['solid', ['#e7dcc2']],
  'navy': ['solid', ['#152847']], 'red': ['solid', ['#b01e2e']], 'green': ['solid', ['#1f6b3b']], 'yellow': ['solid', ['#e5b922']], 'brown': ['solid', ['#5b3b25']],
  'grey': ['solid', ['#7b7e84']], 'sky': ['solid', ['#7fb2e5']], 'pink': ['solid', ['#e58fb0']],
};
export const FABRIC_NAMES = Object.keys(FABRIC);
export const ACCESSORIES = ['gele', 'fila', 'agbada', 'sleeves-wide', 'cane', 'beads', 'glasses', 'bowtie', 'cap', 'turban', 'backpack'];
export const wardrobe = { onDone: null };

// ---------- procedural fabric patterns (canvas tiles)
const tiles = new Map();
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function fabricCanvas(name, size = 256) {
  const key = name + size; if (tiles.has(key)) return tiles.get(key);
  const [pat, cols] = FABRIC[name] || FABRIC['white'];
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  const r = rnd(name.length * 977 + 13);
  g.fillStyle = cols[0]; g.fillRect(0, 0, size, size);
  if (pat === 'ankara') {
    const n = 2, step = size / n;
    for (let j = 0; j < n * 2; j++) for (let i = 0; i < n; i++) {
      const cx = i * step + (j % 2 ? step / 2 : 0) + step / 2, cy = j * (step / 2) + step / 4, R = step * 0.42;
      for (let k = 0; k < 4; k++) { g.beginPath(); g.fillStyle = cols[(k % 3) + 1]; g.arc(cx, cy, R * (1 - k * 0.22), 0, 7); g.fill(); }
      g.fillStyle = cols[0];
      for (let a = 0; a < 12; a++) { const an = (a / 12) * 6.283; g.beginPath(); g.ellipse(cx + Math.cos(an) * R * 0.62, cy + Math.sin(an) * R * 0.62, R * 0.09, R * 0.17, an, 0, 7); g.fill(); }
      g.beginPath(); g.fillStyle = cols[1]; g.arc(cx, cy, R * 0.13, 0, 7); g.fill();
    }
    g.fillStyle = cols[3]; for (let k = 0; k < 40; k++) { g.beginPath(); g.arc(r() * size, r() * size, 2 + r() * 2, 0, 7); g.fill(); }
    g.strokeStyle = cols[2]; g.lineWidth = 2; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(0, k * size / 6 + 8); g.bezierCurveTo(size / 3, k * size / 6 - 8, size * 2 / 3, k * size / 6 + 22, size, k * size / 6 + 8); g.stroke(); }
  } else if (pat === 'kente') {
    const w = size / 16;
    for (let i = 0; i < 16; i++) { g.fillStyle = cols[i % 4]; g.fillRect(i * w, 0, w, size); }
    for (let j = 0; j < 16; j++) if (j % 3 === 0) { g.fillStyle = cols[(j / 3 + 1) % 4 | 0]; for (let i = 0; i < 16; i += 2) g.fillRect(i * w, j * w, w, w * 0.7); }
    g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < size; i += 4) g.fillRect(0, i, size, 1);
  } else if (pat === 'adire') {
    for (let k = 0; k < 26; k++) {
      const cx = r() * size, cy = r() * size, R = 14 + r() * 30;
      for (let q = 0; q < 4; q++) { g.strokeStyle = cols[1]; g.globalAlpha = 0.85 - q * 0.18; g.lineWidth = 2 + r() * 2; g.beginPath(); g.arc(cx, cy, R * (1 - q * 0.22) * (0.9 + r() * 0.2), 0, 7); g.stroke(); }
    }
    g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.12)'; for (let k = 0; k < 200; k++) g.fillRect(r() * size, r() * size, 2, 2);
  } else if (pat === 'asooke') {
    for (let i = 0; i < size; i += 24) { g.fillStyle = cols[1]; g.globalAlpha = 0.9; g.fillRect(0, i, size, 3); g.globalAlpha = 0.5; g.fillRect(0, i + 8, size, 1); }
    g.globalAlpha = 0.14; g.fillStyle = '#000'; for (let i = 0; i < size; i += 3) g.fillRect(i, 0, 1, size); g.globalAlpha = 1;
  }
  tiles.set(key, c); return c;
}
const fabricData = new Map();
function fabricPixels(name) { if (!fabricData.has(name)) { const c = fabricCanvas(name, 256); fabricData.set(name, c.getContext('2d').getImageData(0, 0, 256, 256).data); } return fabricData.get(name); }

// ---------- texture repainting
const S = 1024;
const maskCache = new Map(), outCache = new Map();
async function mask(id, kind) {
  const k = id + kind; if (maskCache.has(k)) return maskCache.get(k);
  const p = (async () => {
    const buf = await kit.bytes(`wardrobe/${id}_${kind}_mask.png`);
    const bmp = await createImageBitmap(new Blob([buf], { type: 'image/png' }));
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, S, S);
    return g.getImageData(0, 0, S, S).data;
  })();
  maskCache.set(k, p); p.catch(() => maskCache.delete(k)); return p;
}
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
function srcPixels(tex) {
  const img = tex.image; const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.drawImage(img, 0, 0, S, S);
  return { ctx: g, data: g.getImageData(0, 0, S, S), canvas: c };
}
function toTexture(canvas, from) {
  const t = new THREE.CanvasTexture(canvas); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = from.wrapS; t.wrapT = from.wrapT;
  // compressed GLBs carry a KHR_texture_transform (quantised UVs): keep it
  t.repeat.copy(from.repeat); t.offset.copy(from.offset); t.rotation = from.rotation; t.center.copy(from.center); t.channel = from.channel; t.matrixAutoUpdate = from.matrixAutoUpdate; if (!from.matrixAutoUpdate) t.matrix.copy(from.matrix); else t.updateMatrix();
  return t;
}

function repaintBody(src, m, o, skinRatio) {
  const d = src.data.data; const n = S * S;
  const fu = o.outfit && FABRIC[o.outfit] ? fabricPixels(o.outfit) : null, fl = o.lower && FABRIC[o.lower] ? fabricPixels(o.lower) : null;
  let su = 0, cu = 0, sl = 0, cl = 0;
  for (let i = 0; i < n; i++) { const L = lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); if (m[i * 4] > 128) { su += L; cu++; } if (m[i * 4 + 1] > 128) { sl += L; cl++; } }
  const mu = su / Math.max(1, cu) + 1, ml = sl / Math.max(1, cl) + 1;
  for (let i = 0; i < n; i++) {
    const x = i % S, y = (i / S) | 0, p = i * 4;
    const isU = m[p] > 128, isL = m[p + 1] > 128, isS = m[p + 2] > 128;
    if (isS && skinRatio) { d[p] = Math.min(255, d[p] * skinRatio[0]); d[p + 1] = Math.min(255, d[p + 1] * skinRatio[1]); d[p + 2] = Math.min(255, d[p + 2] * skinRatio[2]); continue; }
    const f = isU ? fu : isL ? fl : null; if (!f) continue;
    const L = lum(d[p], d[p + 1], d[p + 2]); const sh = Math.max(0.45, Math.min(1.5, Math.pow(L / (isU ? mu : ml), 0.8)));
    const q = (((y % 256) * 256) + (x % 256)) * 4;
    d[p] = Math.min(255, f[q] * sh); d[p + 1] = Math.min(255, f[q + 1] * sh); d[p + 2] = Math.min(255, f[q + 2] * sh);
  }
}
function repaintHead(src, m, o, skinRatio, hairRGB) {
  const d = src.data.data; const n = S * S;
  let sh = 0, ch = 0; for (let i = 0; i < n; i++) if (m[i * 4] > 128) { sh += lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); ch++; }
  const mh = sh / Math.max(1, ch) + 4;
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    if (m[p] > 128 && hairRGB) { const L = lum(d[p], d[p + 1], d[p + 2]); const k = Math.max(0.35, Math.min(2.4, Math.pow((L + 4) / mh, 0.75))); d[p] = Math.min(255, hairRGB[0] * k); d[p + 1] = Math.min(255, hairRGB[1] * k); d[p + 2] = Math.min(255, hairRGB[2] * k); }
    else if (m[p + 2] > 128 && hairRGB && o._beard !== false) { const a = 0.75; d[p] = d[p] * (1 - a) + hairRGB[0] * a; d[p + 1] = d[p + 1] * (1 - a) + hairRGB[1] * a; d[p + 2] = d[p + 2] * (1 - a) + hairRGB[2] * a; }
    else if (m[p + 1] > 128 && skinRatio) { d[p] = Math.min(255, d[p] * skinRatio[0]); d[p + 1] = Math.min(255, d[p + 1] * skinRatio[1]); d[p + 2] = Math.min(255, d[p + 2] * skinRatio[2]); }
  }
}
function repaintOpacity(src, hairRGB) {
  const d = src.data.data; const n = S * S; let s = 0; for (let i = 0; i < n; i++) s += lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); const mean = s / n + 4;
  for (let i = 0; i < n; i++) { const p = i * 4; const L = lum(d[p], d[p + 1], d[p + 2]); const k = Math.max(0.35, Math.min(2.4, Math.pow((L + 4) / mean, 0.75))); d[p] = Math.min(255, hairRGB[0] * k); d[p + 1] = Math.min(255, hairRGB[1] * k); d[p + 2] = Math.min(255, hairRGB[2] * k); }
}
const parseRGB = (v, table) => (Array.isArray(v) ? v : table[v] || (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) : null));
export const wardrobeKey = (o) => [o.avatar, o.skin, o.hair, o.outfit, o.lower, o.elder ? 'e' : ''].join('|');
export const hasRepaint = (o) => !!(o.skin || o.hair || o.outfit || o.lower || o.elder);

// original face colour of this avatar (for skin ratio) is the mean of masked head-skin pixels
async function repaint(o, info) {
  const key = wardrobeKey(o); if (outCache.has(key)) return outCache.get(key);
  const p = (async () => {
    const base = kit.loaded.get(info.file.replace(/\\/g, '/')); if (!base) return null;
    const res = {}; let skinRatio = null;
    const hairRGB = parseRGB(o.hair || (o.elder ? 'grey' : null), HAIR);
    let head = null, body = null, opa = null;
    base.scene.traverse((n) => { if (n.isMesh) { const mats = Array.isArray(n.material) ? n.material : [n.material]; for (const m of mats) { if (/_head$/.test(m.name)) head = m; else if (/_body$/.test(m.name)) body = m; else if (/opacity$/.test(m.name)) opa = m; } } });
    const [mb, mh] = await Promise.all([mask(info.id, 'body'), mask(info.id, 'head')]);
    if (head && head.map) {
      const sp = srcPixels(head.map); const d = sp.data.data;
      const sk = parseRGB(o.skin, SKIN);
      if (sk) { let r = 0, g = 0, b = 0, c = 0; for (let i = 0; i < S * S; i++) if (mh[i * 4 + 1] > 128) { r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; c++; } if (c) skinRatio = [sk[0] / (r / c), sk[1] / (g / c), sk[2] / (b / c)].map((v) => Math.max(0.2, Math.min(1.6, v))); }
      repaintHead(sp, mh, o, skinRatio, hairRGB); sp.ctx.putImageData(sp.data, 0, 0); res.head = toTexture(sp.canvas, head.map);
    }
    if (body && body.map) { const sp = srcPixels(body.map); repaintBody(sp, mb, o, skinRatio); sp.ctx.putImageData(sp.data, 0, 0); res.body = toTexture(sp.canvas, body.map); }
    if (opa && opa.map && hairRGB && info.hair_alpha) { const sp = srcPixels(opa.map); repaintOpacity(sp, hairRGB); sp.ctx.putImageData(sp.data, 0, 0); res.opa = toTexture(sp.canvas, opa.map); }
    return res;
  })();
  outCache.set(key, p); p.catch((e) => { outCache.delete(key); console.warn('wardrobe repaint failed', e); });
  return p;
}
function applyTextures(model, res) {
  model.traverse((n) => {
    if (!n.isMesh) return;
    const arr = Array.isArray(n.material) ? n.material : [n.material];
    const out = arr.map((m) => {
      const t = /_head$/.test(m.name) ? res.head : /_body$/.test(m.name) ? res.body : /opacity$/.test(m.name) ? res.opa : null;
      if (!t) return m; const c = m.clone(); c.map = t; c.needsUpdate = true; return c;
    });
    n.material = Array.isArray(n.material) ? out : out[0];
  });
}
export function repaintActor(model, o, info) {
  if (!hasRepaint(o) || !info || info.wardrobe === false) return;
  const key = wardrobeKey(o);
  repaint(o, info).then((res) => { if (res) { applyTextures(model, res); if (wardrobe.onDone) wardrobe.onDone(); } }).catch(() => {});
  void key;
}

// ---------- accessories (real geometry on the skeleton)
const findBone = (model, re) => { let f = null; model.traverse((n) => { if (!f && n.isBone && re.test(n.name.toLowerCase().replace(/[\s_.]/g, ''))) f = n; }); return f; };
const fabricTex = (name) => { const t = new THREE.CanvasTexture(fabricCanvas(name, 256)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; };
function mat(color, fabric, rep = 2, rough = 0.85) {
  if (fabric && FABRIC[fabric]) { const t = fabricTex(fabric); t.repeat.set(rep, rep); return new THREE.MeshStandardMaterial({ map: t, roughness: rough, side: THREE.DoubleSide }); }
  return new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide });
}
// attach a group (built in avatar space around the bone's rest position) to a bone, keeping it upright in rest pose
function attach(model, bone, group) {
  model.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(bone.matrixWorld).invert();
  const wrap = new THREE.Group(); wrap.matrixAutoUpdate = false;
  // group is expressed in model-local (avatar rest) coordinates
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  void toModel;
  wrap.matrix.copy(inv).multiply(model.matrixWorld);
  wrap.add(group); bone.add(wrap); wrap.matrixWorldNeedsUpdate = true;
}
function lathe(points, seg = 28, sz = 1) { const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.scale(1, 1, sz); return g; }
function cone(from, to, r0, r1, seg = 16) {
  const dir = new THREE.Vector3().subVectors(to, from), len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true); const m = new THREE.Mesh(g);
  m.position.copy(from).add(to).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); return m;
}
const wp = (b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);

export function addAccessories(model, o, info) {
  const list = (o.acc || []).map((s) => (typeof s === 'string' ? s : s.id)).filter(Boolean);
  if (!list.length) return;
  model.updateWorldMatrix(true, true);
  const head = findBone(model, /head$/), neck = findBone(model, /neck$/), spine = findBone(model, /spine1$/) || findBone(model, /spine$/), pelvis = findBone(model, /pelvis$/);
  const hp0 = head ? wp(head) : new THREE.Vector3(0, 1.58, 0);
  const H = hp0.y / 0.905, floor = 0, top = hp0.y + 0.068 * H, faceZ = hp0.z + 0.09 * (H / 1.75), eyeY = 0.935 * H;
  const side = (s) => ({ up: findBone(model, new RegExp(`${s}upperarm$`)), fore: findBone(model, new RegExp(`${s}forearm$`)), hand: findBone(model, new RegExp(`${s}hand$`)) });
  const L = side('l'), R = side('r');
  for (const item of o.acc) {
    const [id, fab] = (typeof item === 'string' ? item : item.id + ':' + (item.fabric || '')).split(':');
    const fabric = fab || (id === 'gele' ? 'ankara-red' : id === 'fila' ? 'asooke-wine' : id === 'agbada' || id === 'sleeves-wide' ? 'cream' : 'white');
    const g = new THREE.Group();
    if (id === 'gele' && head) {
      const m = mat(0xc03030, fabric, 1.5, 0.7);
      const hc = new THREE.Vector3(0, top - 0.065, -0.01); g.scale.setScalar(0.9); hc.multiplyScalar(1 / 0.9);
      const base = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.045, 12, 28), m); base.rotation.x = Math.PI / 2 - 0.15; base.position.copy(hc).add(new THREE.Vector3(0, 0.035, 0.0)); g.add(base);
      const fan = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), m); fan.scale.set(1.25, 0.8, 0.7); fan.position.copy(hc).add(new THREE.Vector3(0.075, 0.12, 0.03)); fan.rotation.z = -0.5; g.add(fan);
      const fan2 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 12), m); fan2.scale.set(1.2, 0.75, 0.7); fan2.position.copy(hc).add(new THREE.Vector3(-0.07, 0.16, 0.0)); fan2.rotation.z = 0.5; g.add(fan2);
      const fold = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10), m); fold.scale.set(1, 0.7, 1); fold.position.copy(hc).add(new THREE.Vector3(0, 0.1, 0.07)); g.add(fold);
      attach(model, head, g);
    } else if (id === 'fila' && head) {
      const m = mat(0x7a1c3a, fabric, 1, 0.8);
      const hc = new THREE.Vector3(0, top - 0.085, 0.0);
      const crown = new THREE.Mesh(lathe([[0.001, 0.11], [0.085, 0.105], [0.125, 0.07], [0.145, 0.0], [0.15, -0.02]], 28, 1.0), m); crown.position.copy(hc); crown.rotation.z = -0.08; g.add(crown);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.03, 28, 1, true), mat(0x111111, null)); band.position.copy(hc).add(new THREE.Vector3(0, -0.012, 0)); g.add(band);
      attach(model, head, g);
    } else if (id === 'cap' && head) {
      const m = mat(0x203a6b, fab && FABRIC[fab] ? fab : null, 1, 0.7);
      const hc = new THREE.Vector3(0, top - 0.09, 0);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.128, 24, 12, 0, 6.283, 0, 1.45), m); dome.position.copy(hc); g.add(dome);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.012, 20, 1, false, -1.2, 2.4), m); brim.position.copy(hc).add(new THREE.Vector3(0, 0.0, 0.14)); brim.scale.set(1.0, 1, 1.0); g.add(brim);
      attach(model, head, g);
    } else if (id === 'turban' && head) {
      const m = mat(0xe9e0cc, fab && FABRIC[fab] ? fab : null, 2, 0.9);
      const y0 = eyeY + 0.052, z0 = faceZ - 0.1;                 // brow line, middle of the skull
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.102, 28, 16, 0, 6.283, 0, 1.62), m); dome.scale.set(1, 1.2, 1.14); dome.position.set(0, y0, z0); g.add(dome);
      // wrapped bands, crossing over the brow
      for (const [y, r, tx, tz] of [[0.004, 0.094, 0.2, 0], [0.024, 0.097, 0.12, 0.2], [0.024, 0.097, 0.12, -0.2], [0.056, 0.085, -0.06, 0.12], [0.084, 0.064, -0.12, -0.1]]) {
        const b = new THREE.Mesh(new THREE.TorusGeometry(r, 0.017, 10, 32), m); b.rotation.set(Math.PI / 2 - tx, tz, 0, 'YXZ'); b.scale.set(1, 1.14, 1); b.position.set(0, y0 + y, z0); g.add(b);
      }
      attach(model, head, g);
    } else if (id === 'glasses' && head) {
      const m = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.4 });
      const le = findBone(model, /leye$/), re = findBone(model, /reye$/);     // real eye bones when the rig has them
      const eyes = le && re ? wp(le).add(wp(re)).multiplyScalar(0.5) : null;
      const ey = eyes ? eyes.y : eyeY, z = eyes ? eyes.z + 0.022 : faceZ;
      for (const sx of [-0.033, 0.033]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0035, 8, 20), m); r.position.set(sx, ey, z); g.add(r); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.026, 20), new THREE.MeshStandardMaterial({ color: 0x223344, transparent: true, opacity: 0.25 })); lens.position.set(sx, ey, z); g.add(lens); }
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.02, 6), m); br.rotation.z = Math.PI / 2; br.position.set(0, ey + 0.01, z); g.add(br);
      for (const sx of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.12, 6), m); arm.rotation.x = Math.PI / 2; arm.position.set(sx * 0.062, ey + 0.005, z - 0.06); g.add(arm); }
      attach(model, head, g);
    } else if (id === 'backpack' && spine) {
      const k = H / 1.75, sp = wp(spine), body = mat(0x1f6f78, null, 1, 0.85), trim = mat(0x14181c, null, 1, 0.8), tag = mat(0xf0a81e, null, 1, 0.6);
      const blob = (w, h, d, m, x, y, z) => { const geo = new THREE.SphereGeometry(0.5, 28, 20), a = geo.attributes.position;      // rounded box
        for (let i = 0; i < a.count; i++) for (let c = 0; c < 3; c++) { const v = a.getComponent(i, c) * 2; a.setComponent(i, c, 0.5 * Math.sign(v) * Math.pow(Math.abs(v), 0.45)); }
        geo.computeVertexNormals(); const o3 = new THREE.Mesh(geo, m); o3.scale.set(w, h, d); o3.position.set(x, y, z); o3.castShadow = true; g.add(o3); };
      const cy = sp.y + 0.075 * k, cz = sp.z - 0.205 * k;
      blob(0.31 * k, 0.4 * k, 0.17 * k, body, 0, cy, cz); blob(0.24 * k, 0.19 * k, 0.07 * k, body, 0, cy - 0.08 * k, cz - 0.095 * k);
      blob(0.2 * k, 0.016 * k, 0.012 * k, tag, 0, cy + 0.0 * k, cz - 0.128 * k);
      for (const s of [-1, 1]) {
        const pts = [[0.095, 0.17, -0.11], [0.105, 0.24, -0.02], [0.112, 0.2, 0.095], [0.12, 0.08, 0.14], [0.135, -0.06, 0.1], [0.14, -0.1, -0.09]]
          .map(([x, y, z]) => new THREE.Vector3(s * x * k, sp.y + (y + 0.02) * k, sp.z + z * k));
        const strap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.016 * k, 6), trim); strap.castShadow = true; g.add(strap);
      }
      attach(model, spine, g);
    } else if (id === 'beads' && (neck || spine)) {
      const m = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.3 });
      const nb = neck ? wp(neck) : new THREE.Vector3(0, top - 0.25, 0);
      for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.075 + k * 0.012, 0.007, 8, 40), k === 1 ? new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.3 }) : m); t.rotation.x = Math.PI / 2 + 0.25; t.position.set(0, nb.y - 0.03 - k * 0.025, nb.z + 0.015 + k * 0.01); g.add(t); }
      attach(model, spine || neck, g);
    } else if (id === 'bowtie' && (neck || spine)) {
      const m = mat(0x111111, fab && FABRIC[fab] ? fab : null, 1, 0.5); const nb = neck ? wp(neck) : new THREE.Vector3(0, top - 0.25, 0);
      for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.05, 4), m); w.rotation.z = sx * Math.PI / 2; w.position.set(sx * 0.03, nb.y - 0.035, nb.z + 0.075); g.add(w); }
      attach(model, spine || neck, g);
    } else if (id === 'cane' && R.hand) {
      const hp = wp(R.hand); const m = new THREE.MeshStandardMaterial({ color: 0x6a4325, roughness: 0.6 });
      const len = H * 0.52; const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, len, 10), m); shaft.position.set(hp.x, hp.y - len * 0.35, hp.z); g.add(shaft);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), new THREE.MeshStandardMaterial({ color: 0xb8892a, metalness: 0.6, roughness: 0.3 })); knob.position.set(hp.x, hp.y + len * 0.15 + 0.01, hp.z); g.add(knob);
      attach(model, R.hand, g);
    } else if ((id === 'agbada' || id === 'sleeves-wide') && spine) {
      const m = mat(0xf3f1ea, fabric, 1.2, 0.8);
      if (id === 'agbada' && pelvis) {
        const sy = (neck ? wp(neck).y : H * 0.86) - 0.045, hem = floor + H * 0.27;
        const prof = [[0.09, sy + 0.01], [0.16, sy - 0.02], [0.245, sy - 0.07], [0.26, sy - 0.2], [0.265, floor + H * 0.58], [0.3, floor + H * 0.45], [0.36, hem]];
        const robe = new THREE.Mesh(lathe(prof, 32, 0.8), m); g.add(robe);
        const trim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.012, 6, 36), mat(0xd4af37, null, 1, 0.4)); trim.rotation.x = Math.PI / 2; trim.scale.set(1, 0.8, 1); trim.position.y = hem; g.add(trim);
        attach(model, pelvis, g);
        const g2 = new THREE.Group(); model.updateWorldMatrix(true, true);
      }
      for (const S2 of [L, R]) {
        if (!S2.up || !S2.fore || !S2.hand) continue;
        model.updateWorldMatrix(true, true);
        const a = wp(S2.up), b = wp(S2.fore), c = wp(S2.hand);
        const gu = new THREE.Group(); const cu = cone(a, b, 0.075, 0.13); cu.material = m; gu.add(cu); const el = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), m); el.position.copy(b); gu.add(el); attach(model, S2.up, gu);
        const gf = new THREE.Group(); const cf = cone(b, c.clone().lerp(b, 0.12), 0.13, 0.095); cf.material = m; gf.add(cf); attach(model, S2.fore, gf);
      }
    }
    if (g.parent == null && g.children.length) { /* attached via wrap */ }
  }
}

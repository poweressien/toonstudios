// Procedural ENVIRONMENT KITS (no GLB needed): proc-tunnel, proc-bridge, proc-water.
// Use as {"glb":"proc-tunnel","at":[0,-100],"length":80} like any prop. Everything is modelled in METRES (the group is scaled by ACTOR_UNITS * gscale).
// All run along the z axis, centred on the prop's position, road surface at y = 0, so cars that drive along z stay on the road.
//   proc-tunnel : length (60) width (14, road width) height (6.5) lights (true) lightColor ("#ffb347") color (wall tint "#9a9a96")
//                 Concrete walls with panel seams, asphalt road with lane marks, kerbs, ceiling with sodium light strips, vent ducts,
//                 a portal frame at both ends and real point lights along the roof.
//   proc-bridge : length (120) width (14) towerHeight (34) color (towers/cables, "#c0392b") towers (number of towers, 2)
//                 Deck with asphalt + lane marks, railings, two-legged towers with cross beams, draped main cables, vertical hangers.
//   proc-water  : size (400) color ("#1d5f8a") wave (0.35, wave height in metres) speed (1)
//                 A large animated sea/lake surface with soft waves. Place it at "y": -6 under a bridge.
// These are scenery: people do not collide with them (walk paths should keep to the road).
import * as THREE from 'three';
import { ACTOR_UNITS } from './bodies.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...o });
const box = (w, h, d, x, y, z, m) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); return mesh; };
const canvasTex = (w, h, draw, rx = 1, ry = 1) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const noise = (ctx, w, h, n, a) => { for (let i = 0; i < n; i++) { const v = (Math.random() * 255) | 0; ctx.fillStyle = `rgba(${v},${v},${v},${a})`; ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } };

// asphalt strip with lane marks. Texture is 1 lane-pattern long; repeat along z.
function roadSurface(width, length, opts = {}) {
  const dashLen = 3, gap = 6, period = dashLen + gap, reps = length / period;
  const tex = canvasTex(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#3b3a38'; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 3500, 0.06);
    ctx.fillStyle = '#e8e6d8';
    ctx.fillRect(w * 0.035, 0, w * 0.018, h); ctx.fillRect(w * 0.947, 0, w * 0.018, h);                               // edge lines
    const dh = (dashLen / period) * h; ctx.fillRect(w * 0.49, 0, w * 0.02, dh);                                          // centre dashes (one per period)
  }, 1, reps);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, length), std(0xffffff, { map: tex, roughness: opts.roughness ?? 0.98, metalness: 0 }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return m;
}

function buildTunnel(o, g) {
  const L = +o.length || 60, W = +o.width || 14, H = +o.height || 6.5, T = 0.6;                 // length, road width, inner height, wall thickness
  const tint = new THREE.Color(o.color || '#9a9a96');
  const wallTex = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#' + tint.getHexString(); ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 5000, 0.12);
    ctx.fillStyle = 'rgba(30,30,30,0.55)'; ctx.fillRect(0, 0, 4, h); ctx.fillRect(0, h * 0.5, w, 3);                         // panel seams
    const gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0.0)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);   // grime toward the floor
  }, L / 5, 1);
  const wall = std(0xffffff, { map: wallTex, roughness: 0.92 });
  const ceil = std(new THREE.Color(tint).multiplyScalar(0.7), { roughness: 0.95 });
  const g0 = new THREE.Group(); g.add(g0);
  g0.add(roadSurface(W, L));
  for (const s of [-1, 1]) {
    const w = box(T, H + T, L, s * (W / 2 + T / 2), (H + T) / 2 - T * 0.5 + 0.0, 0, wall); w.position.y = H / 2; w.scale.y = 1; g0.add(w);          // side wall
    g0.add(box(0.5, 0.3, L, s * (W / 2 - 0.25), 0.15, 0, std(0x8a8a86)));                                                                          // kerb
    g0.add(box(0.15, 0.45, L, s * (W / 2 - 0.5), 0.75, 0, std(0x555555, { metalness: 0.4, roughness: 0.5 })));                                   // wall-mounted rail
  }
  g0.add(box(W + 2 * T, T, L, 0, H + T / 2, 0, ceil));                                                                                              // ceiling slab
  // vent ducts along the ceiling
  for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, L, 16), std(0x777c80, { metalness: 0.55, roughness: 0.45 })); d.rotation.x = Math.PI / 2; d.position.set(s * (W / 2 - 1.3), H - 0.55, 0); g0.add(d); }
  // light strips (emissive) every 6 m on both sides, real point lights every ~16 m
  const lightCol = new THREE.Color(o.lightColor || '#ffb347'), strip = new THREE.MeshBasicMaterial({ color: lightCol.clone().multiplyScalar(1.6) });
  const n = Math.max(2, Math.floor(L / 6));
  for (let i = 0; i < n; i++) { const z = -L / 2 + (i + 0.5) * (L / n); for (const s of [-1, 1]) g0.add(box(0.35, 0.12, 2.4, s * (W / 2 - 1.6), H - 0.08, z, strip)); }
  if (o.lights !== false) { const pc = Math.min(8, Math.max(2, Math.round(L / 16))); for (let i = 0; i < pc; i++) { const l = new THREE.PointLight(lightCol, 14, 26 * ACTOR_UNITS, 1.6); l.position.set(0, H - 0.6, -L / 2 + (i + 0.5) * (L / pc)); l.castShadow = false; g0.add(l); } }
  // portal frames at both ends (thicker concrete surround)
  for (const e of [-1, 1]) { const z = e * (L / 2 + 0.3), f = std(0xb4b2ac, { roughness: 0.9 });
    g0.add(box(1.4, H + 1.6, 1.0, -(W / 2 + 0.7 + T / 2), (H + 1.6) / 2, z, f)); g0.add(box(1.4, H + 1.6, 1.0, W / 2 + 0.7 + T / 2, (H + 1.6) / 2, z, f)); g0.add(box(W + 2 * T + 2.8, 1.6, 1.0, 0, H + 0.8, z, f)); }
  return { radius: 0.01 };
}

function buildBridge(o, g) {
  const L = +o.length || 120, W = +o.width || 14, TH = +o.towerHeight || 34, nT = Math.max(0, Math.min(4, o.towers ?? 2));
  const col = new THREE.Color(o.color || '#c0392b'), steel = std(col, { metalness: 0.55, roughness: 0.4 });
  const deckM = std(0x8c8c8c, { roughness: 0.8 }), dark = std(0x4a4a4e, { metalness: 0.4, roughness: 0.6 });
  g.add((() => { const r = roadSurface(W, L); r.position.y = 0.01; return r; })());
  g.add(box(W + 3.2, 1.3, L, 0, -0.66, 0, deckM));                                                                          // deck slab (top face just under the road)
  g.add(box(W + 1.6, 1.8, L, 0, -2.0, 0, dark));                                                                            // under-deck girder
  const towersAt = nT === 0 ? [] : nT === 1 ? [0] : Array.from({ length: nT }, (_, i) => -L * 0.3 + (i * (L * 0.6)) / (nT - 1));
  for (const s of [-1, 1]) {
    g.add(box(0.4, 0.14, L, s * (W / 2 + 0.2), 1.05, 0, steel));                                                            // top rail
    g.add(box(0.5, 0.5, L, s * (W / 2 + 0.25), 0.25, 0, deckM));                                                            // kerb
    const posts = Math.floor(L / 2.5); for (let i = 0; i <= posts; i++) g.add(box(0.1, 0.9, 0.1, s * (W / 2 + 0.2), 0.7, -L / 2 + (i * L) / posts, steel));
  }
  const legX = W / 2 + 1.9;
  for (const tz of towersAt) {
    for (const s of [-1, 1]) g.add(box(1.7, TH + 3, 1.7, s * legX, TH / 2 - 1.5, tz, steel));                              // legs
    for (const y of [TH * 0.45, TH * 0.78, TH - 1]) g.add(box(legX * 2, 1.1, 1.5, 0, y, tz, steel));                      // cross beams
    for (const s of [-1, 1]) g.add(box(2.1, 1.2, 2.1, s * legX, TH + 0.4, tz, steel));                                      // cap
  }
  // main cables: parabola between towers, straight down to the deck ends outside them
  const cableY = (z) => {
    if (!towersAt.length) return 4;
    const a = towersAt[0], b = towersAt[towersAt.length - 1];
    if (z >= a && z <= b) { const mid = (a + b) / 2, hw = (b - a) / 2 || 1, k = (z - mid) / hw; return 3.2 + (TH - 3.2) * k * k; }
    const edge = z < a ? -L / 2 : L / 2, from = z < a ? a : b, f = Math.min(1, Math.abs(z - from) / Math.max(1, Math.abs(edge - from)));
    return TH - (TH - 1.8) * f;
  };
  const cm = std(col.clone().multiplyScalar(0.85), { metalness: 0.7, roughness: 0.35 });
  if (towersAt.length) for (const s of [-1, 1]) {
    const pts = []; const N = 64; for (let i = 0; i <= N; i++) { const z = -L / 2 + (i * L) / N; pts.push(new THREE.Vector3(s * legX, cableY(z), z)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.28, 8, false), cm));
    for (let z = -L / 2 + 3; z <= L / 2 - 3; z += 4) { const y = cableY(z); if (y <= 2) continue; const h = y - 0.9; g.add(box(0.07, h, 0.07, s * legX, 0.9 + h / 2, z, std(0xcfd2d6, { metalness: 0.8, roughness: 0.3 }))); if (Math.abs(s * legX) > W / 2 + 0.3) g.add(box(Math.abs(legX - W / 2 - 0.2), 0.06, 0.06, s * (legX + W / 2 + 0.2) / 2, 0.9, z, std(0xcfd2d6))); }
  }
  return { radius: 0.01 };
}

function buildWater(o, g) {
  const S = +o.size || 400, seg = 96, amp = o.wave ?? 0.35, sp = o.speed ?? 1;
  const geo = new THREE.PlaneGeometry(S, S, seg, seg); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: o.color || '#1d5f8a', roughness: 0.22, metalness: 0.18, transparent: true, opacity: 0.94 }));
  m.receiveShadow = true; g.add(m);
  const pos = geo.attributes.position, base = Float32Array.from(pos.array);
  const upd = (t) => { for (let i = 0; i < pos.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; pos.array[i * 3 + 1] = amp * (Math.sin(x * 0.11 + t * 1.2 * sp) * 0.5 + Math.sin(z * 0.17 - t * 0.9 * sp) * 0.35 + Math.sin((x + z) * 0.31 + t * 2.1 * sp) * 0.15); } pos.needsUpdate = true; geo.computeVertexNormals(); };
  upd(0);
  return { radius: 0.01, update: upd };
}

export const ENV_KIT = { 'proc-tunnel': buildTunnel, 'proc-bridge': buildBridge, 'proc-water': buildWater };

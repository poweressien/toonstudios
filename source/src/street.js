// A lived-in street built in code, plus a walking crowd.
//   "world": {"type":"avenue","seed":3,"crowd":10,"cars":3}
// The road runs away from the camera (along z) with pavements and buildings on both sides, which suits a 9:16 frame.
// Road: |x| < 6 units. Pavements: 6..11.5. Buildings from |x| = 11.5. Every building differs (height, colour, shop sign, windows).
import * as THREE from 'three';

const rng = (seed) => { let s = (seed * 9301 + 49297) % 233280 || 1; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };
const WALLS = ['#b8a48a', '#a7694f', '#8d9aa3', '#c9b79a', '#7f8c72', '#b9785a', '#9b8f86', '#d3c4a8', '#6f7f8f', '#a89a6d', '#8a5a4a', '#bfb9ad'];
const SIGNS = ['MAMA NKECHI STORES', 'UYO PHONES & REPAIRS', 'DIVINE PHARMACY', 'SHARP CUTS BARBERS', 'SUYA SPOT', 'GOD IS GOOD PROVISIONS', 'ITAM FABRICS', 'CITY BAKERY', 'ELITE BOUTIQUE', 'QUICK CASH POS', 'IBOM ELECTRONICS', 'CHOP LIFE KITCHEN', 'BRIGHT STATIONERY', 'UNITY HARDWARE'];
const AWN = ['#9e2b25', '#1f5f8b', '#2e7d4f', '#d08a1e', '#5b3f8c', '#333d47'];
const pick = (r, a) => a[Math.floor(r() * a.length)];

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const grime = (x, w, h, r, n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * a})`; x.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 14); } };

function facade(r, wm, floors, wall, sign, awning) {
  return canvas(512, 128 * (floors + 1), (x, W, H) => {
    x.fillStyle = wall; x.fillRect(0, 0, W, H); grime(x, W, H, r, 2200, 0.09);
    const bays = Math.max(2, Math.round(wm / 1.9)), bw = W / bays, style = Math.floor(r() * 3);
    for (let f = 0; f < floors; f++) {
      const y = f * 128;
      x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(0, y + 122, W, 6);
      for (let b = 0; b < bays; b++) {
        const wx = b * bw + bw * (style === 2 ? 0.08 : 0.2), ww = bw * (style === 2 ? 0.84 : 0.6), wy = y + 26, wh = style === 1 ? 84 : 70;
        x.fillStyle = '#e8e2d6'; x.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        const g = x.createLinearGradient(wx, wy, wx + ww, wy + wh), lit = r() < 0.12;
        g.addColorStop(0, lit ? '#f4d492' : '#53697a'); g.addColorStop(0.55, lit ? '#c9954f' : '#1f2b36'); g.addColorStop(1, lit ? '#8a6238' : '#3c4e5c');
        x.fillStyle = g; x.fillRect(wx, wy, ww, wh);
        if (r() < 0.45) { x.fillStyle = pick(r, ['#cdbfa6', '#8f3b34', '#d8d8d8', '#4a6a8a']); x.fillRect(wx, wy, ww * (0.25 + r() * 0.4), wh * (0.4 + r() * 0.6)); }
        x.fillStyle = '#d9d2c4'; x.fillRect(wx + ww / 2 - 2, wy, 4, wh); x.fillRect(wx, wy + wh * 0.42, ww, 3);
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(wx - 6, wy + wh + 4, ww + 12, 5);
      }
    }
    const gy = floors * 128;                                            // shop front
    x.fillStyle = '#2a2523'; x.fillRect(0, gy, W, 128);
    x.fillStyle = awning; x.fillRect(8, gy + 2, W - 16, 32);
    x.fillStyle = '#f7f1e3'; x.font = 'bold 24px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(sign, W / 2, gy + 18, W - 40);
    for (let i = 0; i < 4; i++) {
      const sx = 14 + i * 124, door = i === 1;
      const g = x.createLinearGradient(sx, gy + 40, sx + 112, gy + 128); g.addColorStop(0, '#51646f'); g.addColorStop(1, '#161c21');
      x.fillStyle = g; x.fillRect(sx, gy + 42, 112, door ? 86 : 76);
      if (!door) for (let k = 0; k < 14; k++) { x.fillStyle = `hsla(${r() * 360},45%,${35 + r() * 30}%,0.85)`; x.fillRect(sx + 6 + r() * 92, gy + 70 + r() * 38, 8 + r() * 12, 8 + r() * 14); }
      x.strokeStyle = '#b9b1a2'; x.lineWidth = 4; x.strokeRect(sx, gy + 42, 112, door ? 86 : 76);
    }
  });
}

export function buildStreet(o, g) {                  // units here are metres (the prop is scaled to ToonStudio units)
  const r = rng(o.seed || 1), L = o.length || 70, z0 = -L * 0.72, z1 = z0 + L;
  const std = (c, extra) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, ...extra });
  const add = (geo, m, x, y, z, ry = 0) => { const n = new THREE.Mesh(geo, m); n.position.set(x, y, z); n.rotation.y = ry; n.receiveShadow = true; g.add(n); return n; };
  const box = (w, h, d, m, x, y, z) => { const n = add(new THREE.BoxGeometry(w, h, d), m, x, y, z); n.castShadow = true; return n; };
  const flat = (w, l, m, x, y, z) => { const n = add(new THREE.PlaneGeometry(w, l), m, x, y, z); n.rotation.x = -Math.PI / 2; return n; };
  const tiled = (t, u, v) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(u, v); return t; };
  const asphalt = canvas(256, 256, (x, w, h) => { x.fillStyle = '#44464a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { const v = 40 + r() * 60; x.fillStyle = `rgb(${v},${v},${v + 4})`; x.fillRect(r() * w, r() * h, 1.6, 1.6); } for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(20,20,22,0.18)'; x.beginPath(); x.ellipse(r() * w, r() * h, 10 + r() * 30, 6 + r() * 20, r() * 3, 0, 7); x.fill(); } });
  const paving = canvas(256, 256, (x, w, h) => { x.fillStyle = '#9d978c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 140 + r() * 30; x.fillStyle = `rgb(${v + 6},${v},${v - 9})`; x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); } grime(x, w, h, r, 700, 0.1); });
  flat(7, L, std('#ffffff', { map: tiled(asphalt, 2, L / 3.5) }), 0, 0.004, (z0 + z1) / 2);
  const walk = std('#ffffff', { map: tiled(paving, 1.6, L / 2) });
  for (const s of [-1, 1]) {
    flat(3.1, L, walk, s * 5.05, 0.006, (z0 + z1) / 2);
    box(0.18, 0.05, L, std('#c9c4b8'), s * 3.5, 0.02, (z0 + z1) / 2);                       // kerb
  }
  for (let z = z0 + 2; z < z1; z += 4) flat(0.14, 2, std('#e6e2d3'), 0, 0.008, z);
  for (let x = -3; x <= 3; x += 0.9) flat(0.5, 2.4, std('#dcd8cc'), x, 0.009, -9);          // zebra crossing
  const building = (x, z, w, ry) => {
    const floors = 1 + Math.floor(r() * 4), h = (floors + 1) * 3, wall = pick(r, WALLS), awning = pick(r, AWN), d = 3.5;
    const side = std(wall), front = std('#ffffff', { map: facade(r, w, floors, wall, pick(r, SIGNS), awning), roughness: 0.8 });
    const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry; g.add(grp);
    const put = (geo, m, px, py, pz) => { const n = new THREE.Mesh(geo, m); n.position.set(px, py, pz); n.castShadow = n.receiveShadow = true; grp.add(n); return n; };
    put(new THREE.BoxGeometry(w - 0.06, h, d), [side, side, side, side, front, side], 0, h / 2, -d / 2);
    put(new THREE.BoxGeometry(w, 0.35, d + 0.2), std('#6d665e'), 0, h + 0.17, -d / 2);                       // parapet
    const aw = put(new THREE.BoxGeometry(w * 0.92, 0.07, 0.8), std(awning), 0, 2.18, 0.38); aw.rotation.x = 0.22;
    if (floors > 1 && r() < 0.6) for (let f = 1; f < floors; f += 1) { put(new THREE.BoxGeometry(w * 0.7, 0.1, 0.55), std('#8c857a'), 0, 3 * f + 0.1, 0.27); put(new THREE.BoxGeometry(w * 0.7, 0.06, 0.05), std('#2d2d2d'), 0, 3 * f + 1.05, 0.52); for (let k = -3; k <= 3; k++) put(new THREE.BoxGeometry(0.035, 0.95, 0.035), std('#2d2d2d'), k * w * 0.11, 3 * f + 0.6, 0.52); }
    for (let k = 0; k < 2; k++) if (r() < 0.6) put(new THREE.BoxGeometry(0.6, 0.4, 0.3), std('#d5d5d0'), (r() - 0.5) * (w - 1), 3.6 + Math.floor(r() * floors) * 3, 0.16);   // air conditioners
    if (r() < 0.5) put(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14), std('#26292c'), (r() - 0.5) * (w - 1.4), h + 0.9, -d / 2);   // water tank
  };
  for (const s of [-1, 1]) for (let z = z0; z < z1;) { const w = 4 + r() * 4; building(s * 6.6, z + w / 2, w, -s * Math.PI / 2); z += w; }
  for (let x = -11; x < 11;) { const w = 4 + r() * 3; building(x + w / 2, z0 - 1.5, w, 0); x += w; }             // the far end of the street is closed
  const pole = std('#3b3f44', { metalness: 0.5, roughness: 0.5 }), wire = std('#15161a');
  for (let z = z0 + 5; z < z1 - 2; z += 11) for (const s of [-1, 1]) {
    box(0.16, 6.4, 0.16, pole, s * 3.75, 3.2, z + (s > 0 ? 5 : 0));
    box(1.1, 0.08, 0.08, pole, s * 3.25, 6.35, z + (s > 0 ? 5 : 0));
    box(0.34, 0.12, 0.2, std('#fff4cc', { emissive: '#ffe9a8', emissiveIntensity: 0.6 }), s * 2.75, 6.27, z + (s > 0 ? 5 : 0));
  }
  for (const [y, x] of [[5.7, -3.75], [5.45, -3.6], [5.7, 3.75]]) box(0.02, 0.02, L - 8, wire, x, y, (z0 + z1) / 2);
  g.traverse((n) => { if (n.isMesh) n.userData.scenery = true; });
  return { radius: 0.5 };
}

// ---- the script side: scenery, a few real props and passers-by
const PEOPLE = ['female_adult_01', 'male_adult_04', 'female_adult_05', 'male_adult_12', 'female_adult_12', 'male_adult_01', 'female_adult_03', 'male_adult_08'];
export function expandStreet(script, has, warnings) {
  if (!script || typeof script !== 'object' || !script.world) return script;
  const worlds = [].concat(script.world), w = worlds.find((x) => x && x.type === 'avenue');
  if (!w) return script;
  const r = rng((w.seed || 1) + 17), rest = worlds.filter((x) => x !== w), dur = script.duration || 15;
  const props = [{ id: '_avenue', glb: 'proc-street', at: [0, 0], seed: w.seed || 1, length: w.length || 70, solid: false }, ...(script.props || [])];
  const deco = (id, glb, x, z, face, extra) => { if (has.prop(glb)) props.push({ id, glb, at: [x, z], face, ...extra }); };
  for (let i = 0; i < (w.cars ?? 3); i++) props.push({ id: `_car${i}`, glb: 'proc-car', at: [i % 2 ? 4.5 : -4.5, -18 - i * 11], face: i % 2 ? 180 : 0, color: pick(r, ['#8b1e1e', '#1d3f6e', '#d9d9d6', '#222326', '#c9a227']) });      // built in code, always available
  deco('_stall', 'market-stall-umbrella', -8.6, -14, 90); deco('_kiosk', 'kiosk-shop', 9.4, -27, -90);
  deco('_bench', 'park-bench-wood', 9.6, -12, -90); deco('_bin', 'trash-bin', -6.9, -5, 0); deco('_tree', 'mango-tree', -8.2, -30, 0);
  const cast = [...(script.cast || [])], timeline = [...(script.timeline || [])];
  const want = Math.max(0, Math.min(16, w.crowd ?? 10)), pool = PEOPLE.filter(has.avatar);
  if (want && !pool.length) warnings.push('crowd: no suitable avatars in the kit');
  for (let i = 0; i < want && pool.length; i++) {
    const side = i % 2 ? 1 : -1, lane = Math.floor(i / 2) % 3, x = side * (6.8 + lane * 1.5), dir = lane === 1 ? -side : side;     // one direction and speed per lane: walkers never run into each other
    const z = -6 - lane * 3 - Math.floor(i / 6) * 13 - r() * 2, far = Math.min(dur * 2.1, 40);
    cast.push({ id: `_crowd${i}`, avatar: pool[(i * 3 + (w.seed || 1)) % pool.length], at: [x, z], face: dir > 0 ? 0 : 180, scale: 0.95 + r() * 0.1 });
    timeline.push({ who: `_crowd${i}`, do: 'walk', to: [x, z + dir * far], t: 0, avoid: false, footsteps: false, speed: 1.55 + lane * 0.2 });
  }
  const look = script.look && script.look.sky ? script.look : { ...(script.look || {}), sky: 'day' };
  return { ...script, set: 'avenue', world: rest.length ? rest : undefined, props, cast, timeline, look };
}

// A real-looking leather handbag, built in code (replaces the old box model; same size, so it is carried the same way).
// "color" repaints the leather.
import * as THREE from 'three';

function panel(wb, wt, h, r, depth, bevel) {
  const s = new THREE.Shape(), b = wb / 2, t = wt / 2;
  s.moveTo(-b + r, 0); s.lineTo(b - r, 0); s.quadraticCurveTo(b, 0, b - (b - t) * (r / h), r);
  s.lineTo(t + (b - t) * (r / h), h - r); s.quadraticCurveTo(t, h, t - r, h);
  s.lineTo(-t + r, h); s.quadraticCurveTo(-t, h, -t - (b - t) * (r / h), h - r);
  s.lineTo(-b + (b - t) * (r / h), r); s.quadraticCurveTo(-b, 0, -b + r, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 4, curveSegments: 12 });
  g.translate(0, 0, -(depth - bevel * 2) / 2); return g;
}

export function buildHandbag() {
  const root = new THREE.Group();
  const leather = new THREE.MeshPhysicalMaterial({ name: 'paintable', color: 0x6e1f2b, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ name: 'trim', color: 0x241418, roughness: 0.55 });
  const gold = new THREE.MeshStandardMaterial({ name: 'metal', color: 0xd9b25a, metalness: 0.9, roughness: 0.25 });
  const add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; root.add(o); return o; };
  const tube = (pts, rad, m) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 32, rad, 10), m);
  add(panel(0.29, 0.25, 0.21, 0.035, 0.11, 0.016), leather, 0, 0.022);
  add(panel(0.2, 0.245, 0.095, 0.03, 0.018, 0.006), leather, 0, 0.142, 0.058);                 // front flap
  add(new THREE.BoxGeometry(0.034, 0.028, 0.012), gold, 0, 0.152, 0.07);                        // clasp
  add(new THREE.TorusGeometry(0.008, 0.0028, 8, 20), gold, 0, 0.14, 0.075);
  for (const z of [-0.034, 0.034]) {
    tube([[-0.075, 0.232, z], [-0.07, 0.31, z * 0.8], [-0.035, 0.362, z * 0.6], [0, 0.372, z * 0.5], [0.035, 0.362, z * 0.6], [0.07, 0.31, z * 0.8], [0.075, 0.232, z]], 0.007, dark);
    for (const x of [-0.075, 0.075]) add(new THREE.TorusGeometry(0.012, 0.0032, 8, 20), gold, x, 0.23, z);
  }
  for (const s of [-1, 1]) tube([[s * 0.128, 0.045, 0.057], [s * 0.118, 0.12, 0.058], [s * 0.108, 0.215, 0.057]], 0.0018, dark);   // seams
  for (const x of [-0.11, 0.11]) for (const z of [-0.03, 0.03]) add(new THREE.SphereGeometry(0.007, 10, 8), gold, x, 0.018, z);   // feet studs
  return root;
}

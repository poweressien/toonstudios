// Data-driven character builder. A "design" is JSON: a standard skeleton + any number of shape parts.
// Every character built here is driven by the same animation channels, so ALL motions work on ALL designs.
import * as THREE from 'three';
import { toonMesh, ell, cyl, box } from './toon.js';
import { expandDesign } from './templates.js';

const D = Math.PI / 180;
const arr3 = (v, d = 0) => [v?.[0] ?? d, v?.[1] ?? d, v?.[2] ?? d];

export const SHAPES = ['sphere', 'ellipsoid', 'box', 'cylinder', 'cone', 'capsule', 'torus', 'dome', 'disc'];
// bones with L/R pairs: a part on "arm" is created on both sides (x / y-rot / z-rot mirrored)
export const MIRRORED = ['arm', 'hand', 'leg', 'ear'];
export const BONES = ['root', 'hips', 'torso', 'head', 'jaw', 'arm', 'armL', 'armR', 'hand', 'handL', 'handR', 'leg', 'legL', 'legR', 'ear', 'earL', 'earR', 'tail1..tailN'];

export function partGeo(shape, size) {
  const s = Array.isArray(size) ? size : [size ?? 0.5];
  switch (shape) {
    case 'sphere': case 'ellipsoid': { const [a, b = a, c = a] = s; return ell(a, b, c); }
    case 'box': { const [w, h = w, d = w] = s; return box(w, h, d); }
    case 'cylinder': { const [r1, r2 = r1, h = 1] = s; return cyl(r1, r2, h); }
    case 'cone': { const [r, h = 1] = s; return new THREE.ConeGeometry(r, h, 22); }
    case 'capsule': { const [r, l = 1] = s; return new THREE.CapsuleGeometry(r, l, 6, 16); }
    case 'torus': { const [R, r = 0.05] = s; return new THREE.TorusGeometry(R, r, 10, 36); }
    case 'dome': { const [a, b = a, c = a] = s; return new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(a, b, c); }
    case 'disc': { const [r, h = 0.05] = s; return cyl(r, r, h, 28); }
    default: return null;
  }
}

function makeStar(ou) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.12 : 0.28, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false });
  sg.translate(0, 0, -0.04);
  return toonMesh(sg, 0xffd23f, ou);
}

export function buildCharacter(input) {
  const warnings = [];
  const d = expandDesign(input, warnings);
  const R = { hipY: 0.9, legX: 0.25, torsoY: 0, shoulder: [0.55, 0.9], neck: [0, 1.0, 0.05], armLen: 0.7, ...(d.rig || {}) };
  const ou = { value: 0.035 };
  const root = new THREE.Group();
  const fx = new THREE.Group();
  root.add(fx);
  const grp = (parent, pos = [0, 0, 0]) => { const g = new THREE.Group(); g.position.set(pos[0], pos[1], pos[2]); parent.add(g); return g; };

  const bones = { root: fx };
  const hips = (bones.hips = grp(fx, [0, R.hipY, 0]));
  const torso = (bones.torso = grp(hips, [0, R.torsoY, 0]));
  const head = (bones.head = grp(torso, R.neck));
  const sx = R.shoulder[0], sy = R.shoulder[1];
  const arms = [], hands = [], legs = [], ears = [];
  for (const [side, n] of [[1, 'L'], [-1, 'R']]) {
    const a = grp(torso, [side * sx, sy, 0]); a.rotation.order = 'ZYX'; bones['arm' + n] = a; arms.push(a);
    const h = grp(a, [0, -R.armLen, 0]); bones['hand' + n] = h; hands.push(h);
    const l = grp(hips, [side * R.legX, 0, 0]); bones['leg' + n] = l; legs.push(l);
    const ep = R.ear?.pos || [side * 0.55, 0.5, 0];
    const e = grp(head, [side * Math.abs(ep[0]), ep[1], ep[2]]); bones['ear' + n] = e; ears.push({ g: e, side, base: R.ear?.base || 0 });
  }
  const jaw = R.jaw ? (bones.jaw = grp(head, R.jaw)) : null;

  // tail chain
  const T = d.tail || R.tail;
  const tailSegs = [];
  if (T && (T.n || 0) > 0) {
    let parent = grp(torso, T.pos || [0, 0.2, -0.4]);
    for (let i = 0; i < T.n; i++) {
      const seg = grp(parent, i === 0 ? [0, 0, 0] : [0, 0, -T.len * 0.92]);
      bones['tail' + (i + 1)] = seg; tailSegs.push(seg);
      if (T.color) {
        const r = (T.r ?? 0.12) * (1 - i * 0.07);
        const c = i === T.n - 1 && T.tip ? T.tip : T.color;
        const m = toonMesh(ell(r, r, T.len * 0.62), c, ou);
        m.position.z = -T.len * 0.45; seg.add(m);
      }
      parent = seg;
    }
  }

  // extra bones (wings, trunks, antennae...). Each may be driven by a channel.
  const extras = [];
  for (const eb of d.extraBones || []) {
    if (!eb.id) { warnings.push('extraBone without id'); continue; }
    const par = bones[eb.parent] || torso;
    if (eb.parent && !bones[eb.parent]) warnings.push(`extraBone ${eb.id}: unknown parent "${eb.parent}"`);
    const g = grp(par, arr3(eb.pos));
    const r0 = arr3(eb.rot).map((x) => x * D);
    g.rotation.set(r0[0], r0[1], r0[2]);
    bones[eb.id] = g;
    const drives = eb.drive ? (Array.isArray(eb.drive) ? eb.drive : [eb.drive]) : [];
    extras.push({ g, r0, drives });
  }

  // parts
  const sidesFor = (bone) => {
    if (MIRRORED.includes(bone)) return [[1, 'L'], [-1, 'R']];
    return null;
  };
  const addPart = (p) => {
    const geo = partGeo(p.shape, p.size);
    if (!geo) { warnings.push(`part "${p.id || p.shape}": unknown shape "${p.shape}" (use ${SHAPES.join(', ')})`); return; }
    const boneName = p.bone || 'torso';
    const targets = [];
    const sides = sidesFor(boneName);
    if (sides) for (const [s, n] of sides) targets.push({ b: bones[boneName + n], s });
    else if (bones[boneName]) targets.push({ b: bones[boneName], s: 1 });
    else { warnings.push(`part "${p.id || p.shape}": unknown bone "${boneName}" (attached to torso)`); targets.push({ b: torso, s: 1 }); }
    for (const { b, s } of targets) {
      const opts = { noOutline: p.outline === false };
      if (p.unlit) opts.mat = new THREE.MeshBasicMaterial({ color: p.color || '#ffffff' });
      else {
        const extra = {};
        if (p.opacity != null && p.opacity < 1) { extra.transparent = true; extra.opacity = p.opacity; }
        if (p.shape === 'dome') extra.side = THREE.DoubleSide;
        if (p.glow) extra.emissive = new THREE.Color(p.glow);
        if (Object.keys(extra).length) opts.matExtra = extra;
      }
      let m;
      try { m = toonMesh(geo, p.color || '#cccccc', ou, opts); } catch (e) { warnings.push(`part "${p.id || p.shape}": ${e.message}`); continue; }
      const pos = arr3(p.pos), rot = arr3(p.rot);
      m.position.set(pos[0] * s, pos[1], pos[2]);
      m.rotation.set(rot[0] * D, rot[1] * D * s, rot[2] * D * s);
      if (p.scale) { const sc = arr3(p.scale, 1); m.scale.set(sc[0], sc[1], sc[2]); }
      b.add(m);
    }
  };
  for (const p of d.parts || []) addPart(p);

  // face
  const F = d.face || {};
  const eyes = [];
  const E = F.eyes;
  if (E) {
    for (const side of [1, -1]) {
      const rx = E.rx ?? 0.2, ry = E.ry ?? 0.25, rz = E.rz ?? 0.12;
      const eg = grp(head, [side * (E.x ?? 0.25), E.y ?? 0.6, E.z ?? 0.5]);
      if (E.white !== false) eg.add(toonMesh(ell(rx, ry, rz), E.color || '#ffffff', ou, E.unlit ? { mat: new THREE.MeshBasicMaterial({ color: E.color || '#ffffff' }) } : {}));
      const k = E.white === false ? 1 : E.pupil_size ?? 0.45;
      const pupil = toonMesh(ell(rx * (E.white === false ? 0.9 : 0.42 * k / 0.45), ry * (E.white === false ? 0.9 : k), 0.06), E.pupil || '#16101a', ou, { noOutline: true, ...(E.unlit ? { mat: new THREE.MeshBasicMaterial({ color: E.pupil || '#16101a' }) } : {}) });
      pupil.position.z = rz * 0.85;
      eg.add(pupil);
      if (E.shine !== false) { const sh = toonMesh(ell(0.025, 0.035, 0.02, 8, 6), 0xffffff, ou, { noOutline: true, mat: new THREE.MeshBasicMaterial({ color: 0xffffff }) }); sh.position.set(0.02, 0.04, 0.05); pupil.add(sh); }
      eyes.push({ g: eg, pupil, base: E.z ?? 0.5, rx, ry });
    }
  }
  let mouth = null;
  if (F.mouth) {
    const M = F.mouth;
    mouth = toonMesh(new THREE.SphereGeometry(1, 16, 10), M.color || '#2a0f18', ou, { noOutline: true });
    const mp = arr3(M.pos, 0);
    mouth.position.set(mp[0], mp[1], mp[2]);
    mouth.scale.set(M.w ?? 0.18, 0.02, M.d ?? 0.07);
    head.add(mouth);
  }
  const stars = grp(head, [0, F.dizzyY ?? R.neck[1] + 0.55, 0]);
  const starMeshes = [0, 1, 2].map(() => { const m = makeStar(ou); stars.add(m); return m; });
  stars.visible = false;

  const heightGuess = d.height ?? R.hipY + R.neck[1] + 1.2;
  const rig = {
    root, ou, species: 'custom', design: d, warnings, bones,
    height: heightGuess, radius: d.radius ?? 0.7, shadowR: d.shadow ?? 1.5,
    apply(p, t = 0) {
      root.position.set(p.px, p.py, p.pz);
      root.rotation.y = p.ry * D;
      root.scale.setScalar(p.scale);
      ou.value = 0.035 / Math.max(0.2, p.scale);
      const vy = Math.max(0.25, 1 + p.stretch);
      const vxz = 1 / Math.sqrt(vy);
      const zz = 1 + 0.6 * p.smear;
      fx.scale.set(vxz / Math.sqrt(zz), vy / Math.sqrt(zz), vxz * zz);
      hips.rotation.x = p.pitch * D;
      torso.rotation.set(p.lean * D, p.twist * D, p.roll * D);
      head.rotation.set(p.headRx * D, p.headRy * D, p.headRz * D);
      arms[0].rotation.set(-p.armLx * D, 0, p.armLz * D);
      arms[1].rotation.set(-p.armRx * D, 0, -p.armRz * D);
      legs[0].rotation.x = -p.legLx * D;
      legs[1].rotation.x = -p.legRx * D;
      const n = tailSegs.length;
      if (n && T) for (const s of tailSegs) { s.rotation.x = (((T.base ?? 30) + p.tailUp) * D) / n; s.rotation.y = (p.tail * D) / n; }
      for (const e of ears) { const v = e.side > 0 ? p.earL : p.earR; e.g.rotation.z = -e.side * (e.base + v) * D; }
      if (jaw) jaw.rotation.x = p.mouth * 0.55;
      const bs = 1 + p.bulge * 0.75;
      for (const e of eyes) {
        e.g.scale.set(bs, bs * (1 - 0.93 * p.blink), bs);
        e.g.position.z = e.base + p.bulge * 0.1;
        e.pupil.position.x = p.lookX * e.rx * 0.5;
        e.pupil.position.y = p.lookY * e.ry * 0.45;
        const k = 1 + p.bulge * 0.25;
        e.pupil.scale.set(k, k, 1);
      }
      if (mouth) mouth.scale.y = 0.02 + 0.2 * p.mouth;
      for (const x of extras) {
        const r = [x.r0[0], x.r0[1], x.r0[2]];
        for (const dr of x.drives) {
          const ax = { x: 0, y: 1, z: 2 }[dr.axis || 'x'];
          r[ax] += ((dr.base || 0) + (p[dr.ch] ?? 0) * (dr.mul ?? 1)) * D;
        }
        x.g.rotation.set(r[0], r[1], r[2]);
      }
      stars.visible = p.dizzy > 0.02;
      if (stars.visible) {
        stars.scale.setScalar(0.4 + 0.6 * p.dizzy);
        starMeshes.forEach((m, i) => {
          const a = t * 6 + (i * Math.PI * 2) / 3;
          m.position.set(Math.cos(a) * 0.85, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.85);
          m.rotation.y = -a + Math.PI / 2;
        });
      }
    },
  };
  root.userData.rig = rig;
  return rig;
}

// Custom props: {"parts":[...]} with bone "root" only
export function buildCustomProp(design) {
  const ou = { value: 0.04 };
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  const warnings = [];
  for (const p of design.parts || []) {
    const geo = partGeo(p.shape, p.size);
    if (!geo) { warnings.push(`unknown shape "${p.shape}"`); continue; }
    const opts = { noOutline: p.outline === false };
    if (p.unlit) opts.mat = new THREE.MeshBasicMaterial({ color: p.color || '#fff' });
    else if (p.shape === 'dome') opts.matExtra = { side: THREE.DoubleSide };
    const m = toonMesh(geo, p.color || '#cccccc', ou, opts);
    const pos = arr3(p.pos), rot = arr3(p.rot);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0] * D, rot[1] * D, rot[2] * D);
    if (p.scale) { const sc = arr3(p.scale, 1); m.scale.set(sc[0], sc[1], sc[2]); }
    inner.add(m);
  }
  const rig = {
    root, ou, warnings, radius: design.radius ?? 1, sprite: false, height: design.height ?? 2,
    apply(p) {
      root.position.set(p.px, p.py, p.pz);
      root.rotation.set(p.rx * D, p.ry * D, p.rz * D);
      inner.scale.set(p.s, p.s * p.sy, p.s);
      ou.value = 0.04 / Math.max(0.2, p.s);
    },
  };
  root.userData.rig = rig;
  return rig;
}

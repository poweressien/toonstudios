import * as THREE from 'three';
import { toonMesh, toonMat, ell, cyl } from './toon.js';

const D = Math.PI / 180;

export const SPECIES = {
  cat:   { label: 'Cat',   body: '#e8873a', belly: '#fcebd2', accent: '#f4a0b0', scale: 1 },
  mouse: { label: 'Mouse', body: '#a58b78', belly: '#efdfcb', accent: '#f2a3a8', scale: 0.42 },
  dog:   { label: 'Dog',   body: '#b8804d', belly: '#f3deC2', accent: '#33261f', scale: 1.1 },
  bird:  { label: 'Bird',  body: '#4b9be3', belly: '#f8efd6', accent: '#ffb42e', scale: 0.7 },
};

const FACE = {
  cat:   { head: [0.8, 0.68, 0.72], eye: [0.27, 0.15, 0.58], eyeR: [0.24, 0.32, 0.14], muz: { r: [0.46, 0.3, 0.3], p: [0, -0.22, 0.52] }, nose: { p: [0, -0.08, 0.8], r: [0.12, 0.08, 0.08] }, mouth: { p: [0, -0.33, 0.8], w: 0.2 } },
  mouse: { head: [0.62, 0.6, 0.72], eye: [0.24, 0.17, 0.5], eyeR: [0.2, 0.28, 0.13], muz: { r: [0.3, 0.26, 0.42], p: [0, -0.16, 0.6] }, nose: { p: [0, -0.07, 1.0], r: [0.11, 0.1, 0.1] }, mouth: { p: [0, -0.3, 0.88], w: 0.15 } },
  dog:   { head: [0.78, 0.66, 0.74], eye: [0.27, 0.17, 0.58], eyeR: [0.2, 0.27, 0.13], muz: { r: [0.4, 0.3, 0.46], p: [0, -0.2, 0.6] }, nose: { p: [0, -0.05, 1.04], r: [0.16, 0.11, 0.11] }, mouth: { p: [0, -0.33, 0.95], w: 0.22 } },
  bird:  { head: [0.64, 0.62, 0.62], eye: [0.27, 0.12, 0.5], eyeR: [0.22, 0.3, 0.13], muz: null, nose: null, mouth: null },
};

export function buildCritter(o) {
  const sp = SPECIES[o.species] ? o.species : 'cat';
  const S = SPECIES[sp];
  const col = { body: o.body || S.body, belly: o.belly || S.belly, accent: o.accent || S.accent };
  const F = FACE[sp];
  const ou = { value: 0.035 };
  const root = new THREE.Group();
  const fx = new THREE.Group();
  root.add(fx);
  const H = 0.85;
  const pitchG = new THREE.Group();
  pitchG.position.y = H;
  fx.add(pitchG);

  const add = (parent, geo, color, pos = [0, 0, 0], opts = {}) => {
    const m = toonMesh(geo, color, ou, opts);
    m.position.set(pos[0], pos[1], pos[2]);
    if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    parent.add(m);
    return m;
  };
  const grp = (parent, pos = [0, 0, 0]) => {
    const g = new THREE.Group();
    g.position.set(pos[0], pos[1], pos[2]);
    parent.add(g);
    return g;
  };

  // ---- legs
  const legs = [];
  const bird = sp === 'bird';
  for (const side of [1, -1]) {
    const g = grp(pitchG, [side * (bird ? 0.22 : 0.3), 0, 0]);
    if (bird) {
      add(g, cyl(0.05, 0.05, 0.6), col.accent, [0, -0.32, 0]);
      add(g, ell(0.17, 0.05, 0.26), col.accent, [0, -0.7, 0.1]);
    } else {
      add(g, cyl(0.13, 0.15, 0.62), sp === 'dog' ? col.body : col.body, [0, -0.34, 0]);
      add(g, ell(0.2, 0.13, 0.32), col.belly, [0, -0.72, 0.1]);
    }
    legs.push(g);
  }

  // ---- torso
  const torso = grp(pitchG, [0, 0, 0]);
  const bodyR = bird ? [0.68, 0.74, 0.62] : sp === 'mouse' ? [0.5, 0.58, 0.46] : [0.55, 0.62, 0.5];
  add(torso, ell(...bodyR), col.body, [0, 0.45, 0]);
  add(torso, ell(bodyR[0] * 0.68, bodyR[1] * 0.68, 0.24), col.belly, [0, 0.42, bodyR[2] * 0.68]);

  // ---- head
  const neckY = bird ? 1.0 : 1.0;
  const head = grp(torso, [0, neckY, 0.05]);
  const hy = bird ? 0.45 : 0.55;
  const hg = grp(head, [0, hy, 0]);
  add(hg, ell(...F.head), col.body);
  hg.position.z = 0.05;

  if (F.muz) {
    add(hg, ell(...F.muz.r), col.belly, F.muz.p);
    add(hg, ell(...F.nose.r), sp === 'dog' ? 0x1d1518 : col.accent, F.nose.p);
  }

  // eyes
  const eyes = [];
  for (const side of [1, -1]) {
    const eg = grp(hg, [side * F.eye[0], F.eye[1], F.eye[2]]);
    add(eg, ell(...F.eyeR), 0xffffff);
    const pupil = add(eg, ell(F.eyeR[0] * 0.42, F.eyeR[1] * 0.45, 0.06), 0x16101a, [0, 0, F.eyeR[2] * 0.85], { noOutline: true });
    const shine = add(pupil, ell(0.025, 0.035, 0.02, 8, 6), 0xffffff, [0.02, 0.04, 0.05], { noOutline: true });
    eyes.push({ g: eg, pupil, side, base: F.eye[2], rx: F.eyeR[0], ry: F.eyeR[1] });
  }

  // mouth / beak
  let mouth = null, beakLo = null;
  if (F.mouth) {
    mouth = add(hg, new THREE.SphereGeometry(1, 16, 10), 0x2a0f18, F.mouth.p, { noOutline: true });
    mouth.scale.set(F.mouth.w, 0.02, 0.07);
  } else {
    add(hg, ell(0.19, 0.08, 0.3), col.accent, [0, -0.08, 0.68]);
    beakLo = grp(hg, [0, -0.17, 0.5]);
    add(beakLo, ell(0.15, 0.055, 0.22), col.accent, [0, -0.01, 0.17]);
  }

  // whiskers (cat, mouse)
  if (sp === 'cat' || sp === 'mouse') {
    const wm = toonMat(0x2a1b22);
    for (const side of [1, -1]) {
      for (let i = 0; i < 3; i++) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 5), wm);
        const a = (i - 1) * 0.28;
        w.rotation.z = Math.PI / 2 + a * side;
        w.position.set(side * (F.muz.r[0] + 0.12), F.muz.p[1] + 0.02 + (1 - i) * 0.0, F.muz.p[2] + 0.2);
        w.rotation.y = side * 0.25;
        w.position.y += (1 - i) * 0.03;
        hg.add(w);
      }
    }
  }

  // ears
  const ears = [];
  const earSign = sp === 'dog' ? 1 : -1;
  if (sp === 'cat') {
    for (const side of [1, -1]) {
      const g = grp(hg, [side * 0.5, 0.5, -0.05]);
      add(g, new THREE.ConeGeometry(0.3, 0.62, 14), col.body, [0, 0.31, 0]);
      add(g, new THREE.ConeGeometry(0.17, 0.42, 12), col.accent, [0, 0.24, 0.1], { noOutline: true });
      g.rotation.z = -side * 0.4;
      ears.push({ g, side, base: -side * 0.4, sign: -1, axis: 'z' });
    }
  } else if (sp === 'mouse') {
    for (const side of [1, -1]) {
      const g = grp(hg, [side * 0.5, 0.45, -0.08]);
      add(g, ell(0.44, 0.5, 0.08), col.body, [0, 0.42, 0]);
      add(g, ell(0.32, 0.38, 0.05), col.accent, [0, 0.42, 0.07], { noOutline: true });
      g.rotation.z = -side * 0.35;
      ears.push({ g, side, base: -side * 0.35, sign: -1, axis: 'z' });
    }
  } else if (sp === 'dog') {
    for (const side of [1, -1]) {
      const g = grp(hg, [side * 0.68, 0.38, 0]);
      add(g, ell(0.18, 0.46, 0.3), 0x5d3a22, [side * 0.06, -0.34, 0]);
      g.rotation.z = side * 0.28;
      ears.push({ g, side, base: side * 0.28, sign: 1, axis: 'z' });
    }
  } else {
    for (let i = -1; i <= 1; i++) {
      add(hg, new THREE.ConeGeometry(0.1, 0.4, 8), col.body, [i * 0.14, 0.7, -0.05], { rot: [-0.2, 0, -i * 0.35] });
    }
  }

  // dizzy stars
  const stars = grp(head, [0, hy + 0.95, 0.05]);
  {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.12 : 0.28, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false });
    sg.translate(0, 0, -0.04);
    for (let i = 0; i < 3; i++) {
      const m = toonMesh(sg, 0xffd23f, ou);
      m.userData.i = i;
      stars.add(m);
    }
  }
  stars.visible = false;

  // ---- arms
  const arms = [];
  for (const side of [1, -1]) {
    const g = grp(torso, [side * (bird ? 0.72 : 0.58), 0.88, 0]);
    g.rotation.order = 'ZYX';
    if (bird) {
      add(g, ell(0.1, 0.44, 0.3), col.body, [side * 0.04, -0.34, 0]);
    } else {
      add(g, cyl(0.1, 0.11, 0.62), col.body, [0, -0.32, 0]);
      add(g, ell(0.17, 0.17, 0.17), col.belly, [0, -0.7, 0]);
    }
    arms.push(g);
  }

  // ---- tail
  const tailCfg = { cat: { n: 4, len: 0.4, r: 0.13, base: 40, pos: [0, 0.2, -0.42] }, mouse: { n: 6, len: 0.34, r: 0.045, base: 18, pos: [0, 0.15, -0.38] }, dog: { n: 2, len: 0.3, r: 0.12, base: 70, pos: [0, 0.22, -0.42] }, bird: { n: 1, len: 0.5, r: 0.1, base: 25, pos: [0, 0.2, -0.55] } }[sp];
  const tailSegs = [];
  {
    let parent = grp(torso, tailCfg.pos);
    for (let i = 0; i < tailCfg.n; i++) {
      const seg = grp(parent, i === 0 ? [0, 0, 0] : [0, 0, -tailCfg.len * 0.92]);
      const r = tailCfg.r * (1 - i * 0.07);
      if (bird) {
        for (let f = -1; f <= 1; f++) add(seg, ell(0.1, 0.05, 0.5), f === 0 ? col.accent : col.body, [f * 0.14, 0, -0.35], { rot: [0, f * 0.3, 0] });
      } else {
        const tipCol = sp === 'cat' && i === tailCfg.n - 1 ? col.belly : sp === 'mouse' ? col.accent : col.body;
        add(seg, ell(r, r, tailCfg.len * 0.62), tipCol, [0, 0, -tailCfg.len * 0.45]);
      }
      tailSegs.push(seg);
      parent = seg;
    }
  }

  const rig = {
    root, ou, species: sp,
    height: 3.1 * (o.scale || 1),
    radius: 0.7,
    setScale(s) { ou.value = 0.035 / Math.max(0.2, s); },
    apply(p, t = 0) {
      root.position.set(p.px, p.py, p.pz);
      root.rotation.y = p.ry * D;
      root.scale.setScalar(p.scale);
      ou.value = 0.035 / Math.max(0.2, p.scale);
      const vy = Math.max(0.25, 1 + p.stretch);
      const vxz = 1 / Math.sqrt(vy);
      const zz = 1 + 0.6 * p.smear;
      fx.scale.set(vxz / Math.sqrt(zz), vy / Math.sqrt(zz), vxz * zz);
      pitchG.rotation.x = p.pitch * D;
      torso.rotation.set(p.lean * D, p.twist * D, p.roll * D);
      head.rotation.set(p.headRx * D, p.headRy * D, p.headRz * D);
      arms[0].rotation.set(-p.armLx * D, 0, p.armLz * D);
      arms[1].rotation.set(-p.armRx * D, 0, -p.armRz * D);
      legs[0].rotation.x = -p.legLx * D;
      legs[1].rotation.x = -p.legRx * D;
      const n = tailSegs.length;
      for (const s of tailSegs) {
        s.rotation.x = ((tailCfg.base + p.tailUp) * D) / n;
        s.rotation.y = (p.tail * D) / n;
      }
      for (const e of ears) {
        const v = e.side > 0 ? p.earL : p.earR;
        e.g.rotation.z = e.base + e.sign * v * D;
      }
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
      if (beakLo) beakLo.rotation.x = p.mouth * 0.55;
      stars.visible = p.dizzy > 0.02;
      if (stars.visible) {
        stars.scale.setScalar(0.4 + 0.6 * p.dizzy);
        stars.children.forEach((m, i) => {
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

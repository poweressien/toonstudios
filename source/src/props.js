import * as THREE from 'three';
import { toonMesh, toonMat, ell, cyl, box, canvasTex } from './toon.js';

const D = Math.PI / 180;

export const PROP_TYPES = {
  crate:  { label: 'Crate' },
  ball:   { label: 'Ball' },
  peel:   { label: 'Banana peel' },
  pan:    { label: 'Frying pan' },
  table:  { label: 'Table' },
  tree:   { label: 'Tree' },
  hole:   { label: 'Mouse hole' },
  anvil:  { label: 'Anvil' },
  puff:   { label: 'Dust puff' },
  text:   { label: 'Text pop' },
  burst:  { label: 'Impact burst' },
};

function plankTex() {
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#d99a52'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#7a4a1e'; c.lineWidth = 10;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.lineWidth = 8;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke();
    c.lineWidth = 3; c.strokeStyle = '#a56d33';
    for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(14, (h / 4) * i); c.lineTo(w - 14, (h / 4) * i); c.stroke(); }
  });
}

function textSprite(text, color = '#ffe13a') {
  const t = canvasTex(1024, 384, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    let size = 220;
    c.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
    while (c.measureText(text).width > w - 90 && size > 40) { size -= 8; c.font = `900 ${size}px "Arial Black", Impact, sans-serif`; }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = size * 0.18; c.strokeStyle = '#1b1320';
    c.strokeText(text, w / 2, h / 2 + 8);
    c.fillStyle = color;
    c.fillText(text, w / 2, h / 2 + 8);
  });
  const m = new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false });
  const s = new THREE.Sprite(m);
  s.scale.set(4.6, 1.72, 1);
  s.renderOrder = 50;
  return s;
}

function burstSprite() {
  const t = canvasTex(512, 512, (c, w, h) => {
    c.translate(w / 2, h / 2);
    const pts = 14;
    c.beginPath();
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 ? 105 : 235, a = (i / (pts * 2)) * Math.PI * 2;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.closePath();
    c.lineJoin = 'round'; c.lineWidth = 20; c.strokeStyle = '#1b1320'; c.stroke();
    c.fillStyle = '#ffd23f'; c.fill();
    c.beginPath();
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 ? 55 : 150, a = (i / (pts * 2)) * Math.PI * 2 + 0.1;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.closePath(); c.fillStyle = '#fff3a8'; c.fill();
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(3, 3, 1);
  s.renderOrder = 49;
  return s;
}

export function buildProp(o) {
  const ou = { value: 0.04 };
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  const add = (geo, color, pos = [0, 0, 0], opts = {}) => {
    const m = toonMesh(geo, color, ou, opts);
    m.position.set(pos[0], pos[1], pos[2]);
    if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    inner.add(m);
    return m;
  };
  let sprite = false;
  let radius = 0.9;

  switch (o.type) {
    case 'crate': {
      const tex = plankTex();
      add(box(1.8, 1.8, 1.8), 0xffffff, [0, 0.9, 0], { mat: new THREE.MeshToonMaterial({ map: tex, gradientMap: toonMat(0xffffff).gradientMap }) });
      radius = 1.2; break;
    }
    case 'ball':
      add(ell(0.7, 0.7, 0.7, 32, 20), o.color || 0xe94b4b, [0, 0.7, 0]);
      add(new THREE.TorusGeometry(0.7, 0.07, 10, 36), 0xffffff, [0, 0.7, 0], { rot: [Math.PI / 2, 0, 0], noOutline: true });
      radius = 0.8; break;
    case 'peel':
      add(ell(0.2, 0.07, 0.42), 0xffe14d, [0, 0.07, 0]);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        add(ell(0.17, 0.05, 0.55), 0xffd21f, [Math.cos(a) * 0.38, 0.1, Math.sin(a) * 0.38], { rot: [0.0, -a + Math.PI / 2, 0.25] });
      }
      radius = 0.7; break;
    case 'pan':
      add(cyl(0.75, 0.62, 0.22, 28), 0x3d3d46, [0, 0.12, 0]);
      add(cyl(0.12, 0.12, 1.1, 14), 0x6b4a2b, [1.1, 0.14, 0], { rot: [0, 0, Math.PI / 2] });
      radius = 1; break;
    case 'table':
      add(box(3.2, 0.2, 2), 0xb9783a, [0, 1.5, 0]);
      for (const x of [-1.4, 1.4]) for (const z of [-0.8, 0.8]) add(box(0.22, 1.4, 0.22), 0x8c5a2b, [x, 0.7, z]);
      radius = 1.8; break;
    case 'tree':
      add(cyl(0.35, 0.5, 2.6, 14), 0x8a5a2f, [0, 1.3, 0]);
      add(ell(1.7, 1.5, 1.7), 0x4cae4f, [0, 3.7, 0]);
      add(ell(1.1, 1.0, 1.1), 0x5cc15d, [0.8, 4.6, 0.3]);
      radius = 1.6; break;
    case 'hole':
      add(box(3.4, 3.2, 0.4), 0xc9a373, [0, 1.6, 0]);
      add(new THREE.CircleGeometry(0.9, 28, 0, Math.PI).scale(1, 1.25, 1), 0x160d12, [0, 0.0, 0.22], { noOutline: true });
      add(box(3.6, 0.3, 0.6), 0x8c6a45, [0, 0.15, 0.05]);
      radius = 1.8; break;
    case 'anvil':
      add(box(1.6, 0.5, 0.9), 0x3b3f4a, [0, 0.25, 0]);
      add(box(0.7, 0.6, 0.6), 0x3b3f4a, [0, 0.8, 0]);
      add(box(1.9, 0.5, 1.0), 0x2d3039, [0, 1.35, 0]);
      add(new THREE.ConeGeometry(0.4, 0.9, 12), 0x2d3039, [1.35, 1.35, 0], { rot: [0, 0, -Math.PI / 2] });
      radius = 1.2; break;
    case 'puff':
      for (const [x, y, z, r] of [[0, 0.5, 0, 0.6], [0.55, 0.4, 0.2, 0.45], [-0.5, 0.42, -0.1, 0.5], [0.1, 0.9, 0.2, 0.42], [-0.2, 0.35, 0.5, 0.4]]) add(ell(r, r, r, 20, 14), 0xf4f4f6, [x, y, z]);
      radius = 0.8; break;
    case 'text': {
      const s = textSprite(o.text || 'BONK!');
      inner.add(s); s.position.y = 1; sprite = true; radius = 1; break;
    }
    case 'burst': {
      const s = burstSprite();
      inner.add(s); s.position.y = 1.2; sprite = true; radius = 1; break;
    }
    default:
      add(box(1, 1, 1), 0xcccccc, [0, 0.5, 0]);
  }

  const rig = {
    root, ou, radius, sprite, height: 2,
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

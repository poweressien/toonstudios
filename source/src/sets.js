import * as THREE from 'three';
import { toonMesh, toonMat, ell, cyl, box, canvasTex } from './toon.js';

export const SETS = {
  backyard: { label: 'Backyard',    cam: { cx: 0, cy: 5.2, cz: 17, tx: 0, ty: 1.6, tz: 0, fov: 40 } },
  kitchen:  { label: 'Kitchen',     cam: { cx: 0, cy: 5.6, cz: 17, tx: 0, ty: 2, tz: 0, fov: 40 } },
  street:   { label: 'Street',      cam: { cx: 0, cy: 5.4, cz: 18, tx: 0, ty: 2, tz: -2, fov: 40 } },
  living:   { label: 'Living room', cam: { cx: 0, cy: 5.6, cz: 17, tx: 0, ty: 2, tz: 0, fov: 40 } },
  avenue:   { label: 'Avenue',      cam: { cx: 0, cy: 3, cz: 13, tx: 0, ty: 2.2, tz: -8, fov: 46 } },
  space:    { label: 'Space',       cam: { cx: 0, cy: 3, cz: 14, tx: 0, ty: 2, tz: 0, fov: 42 } },
  stage:    { label: 'Plain stage', cam: { cx: 0, cy: 5.2, cz: 17, tx: 0, ty: 1.6, tz: 0, fov: 40 } },
  open:     { label: 'Open ground (bring your own set)', cam: { cx: 0, cy: 5.2, cz: 17, tx: 0, ty: 1.6, tz: 0, fov: 40 } },
};

const OU = { value: 0.06 };

function mk(group) {
  return (geo, color, pos = [0, 0, 0], opts = {}) => {
    const m = toonMesh(geo, color, OU, opts);
    m.position.set(pos[0], pos[1], pos[2]);
    if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    group.add(m);
    return m;
  };
}

function floorPlane(group, color, size = 80, tex) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    tex ? new THREE.MeshToonMaterial({ map: tex, gradientMap: toonMat(0xffffff).gradientMap }) : toonMat(color),
  );
  m.rotation.x = -Math.PI / 2;
  group.add(m);
  return m;
}

export function buildSet(name) {
  const g = new THREE.Group();
  const add = mk(g);
  let bg = 0x9ed8ff;

  if (name === 'backyard') {
    bg = 0x8fd3ff;
    const f = floorPlane(g, 0x6cc24a);
    // lawn stripes
    for (let i = -4; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(80, 3.2), toonMat(0x78cf55));
      s.rotation.x = -Math.PI / 2; s.position.set(0, 0.01, i * 6.4); g.add(s);
    }
    for (let x = -26; x <= 26; x += 2.2) {
      add(box(1.8, 5, 0.3), 0xf2e3c2, [x, 2.5, -10]);
      add(new THREE.ConeGeometry(0.9, 0.9, 4).rotateY(Math.PI / 4), 0xf2e3c2, [x, 5.35, -10]);
    }
    add(box(60, 0.35, 0.5), 0xd8c59a, [0, 3.6, -9.8]);
    add(box(60, 0.35, 0.5), 0xd8c59a, [0, 1.4, -9.8]);
    for (const [x, s] of [[-14, 1.3], [-6.5, 0.9], [10, 1.2], [15, 1.6]]) add(ell(1.6 * s, 1.1 * s, 1.4 * s), 0x3f9c45, [x, 0.8 * s, -8.2]);
    for (let i = 0; i < 14; i++) {
      const x = ((i * 7.31) % 36) - 18, z = -8 + ((i * 3.7) % 14);
      add(ell(0.16, 0.16, 0.16, 10, 8), i % 2 ? 0xffffff : 0xffd23f, [x, 0.14, z], { noOutline: true });
    }
    const sun = new THREE.Mesh(new THREE.CircleGeometry(3.4, 32), new THREE.MeshBasicMaterial({ color: 0xffe36a }));
    sun.position.set(-18, 16, -30); g.add(sun);
    add(ell(3.5, 1.2, 1.4), 0xffffff, [14, 15, -28], { noOutline: true });
    add(ell(2.5, 1.0, 1.2), 0xffffff, [-4, 18, -30], { noOutline: true });
    return { group: g, bg, cam: { cx: 0, cy: 5.2, cz: 17, tx: 0, ty: 1.6, tz: 0, fov: 40 }, floor: 10 };
  }

  if (name === 'kitchen') {
    bg = 0xffe9b8;
    const tile = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#f7f1e4'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#7fb5c9'; c.fillRect(0, 0, w / 2, h / 2); c.fillRect(w / 2, h / 2, w / 2, h / 2);
    });
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set(10, 10);
    floorPlane(g, 0xffffff, 60, tile);
    add(box(60, 18, 0.5), 0xffd98a, [0, 9, -11]);
    add(box(60, 0.6, 0.7), 0xf2f2f2, [0, 0.3, -10.6]);
    // window
    add(box(7, 5.5, 0.4), 0xfefefe, [-8, 9, -10.7]);
    add(box(6.2, 4.7, 0.3), 0x9fdcff, [-8, 9, -10.5], { noOutline: true });
    add(box(0.25, 4.7, 0.35), 0xfefefe, [-8, 9, -10.4]);
    add(box(6.2, 0.25, 0.35), 0xfefefe, [-8, 9, -10.4]);
    // counter + cabinets
    add(box(22, 3.4, 2.6), 0xc47a4a, [10, 1.7, -9.4]);
    add(box(22.4, 0.5, 3), 0xf1ead8, [10, 3.6, -9.4]);
    for (let i = 0; i < 5; i++) { add(box(3.6, 2.6, 0.1), 0xd89463, [1.5 + i * 4.2, 1.8, -8.05], { noOutline: true }); add(ell(0.14, 0.14, 0.14, 8, 6), 0x3a2a20, [1.5 + i * 4.2 + 1.3, 2.4, -7.95], { noOutline: true }); }
    for (let i = 0; i < 4; i++) add(box(4, 3.2, 1.6), 0xc47a4a, [3 + i * 4.6, 12, -10.1]);
    // rug
    const rug = new THREE.Mesh(new THREE.CircleGeometry(5, 40), toonMat(0xd9594c));
    rug.rotation.x = -Math.PI / 2; rug.position.set(-3, 0.02, 2); g.add(rug);
    const rug2 = new THREE.Mesh(new THREE.CircleGeometry(3.6, 40), toonMat(0xf3d36b));
    rug2.rotation.x = -Math.PI / 2; rug2.position.set(-3, 0.03, 2); g.add(rug2);
    return { group: g, bg, cam: { cx: 0, cy: 5.6, cz: 17, tx: 0, ty: 2, tz: 0, fov: 40 }, floor: 10 };
  }

  if (name === 'street') {
    bg = 0x9bd7f5;
    floorPlane(g, 0x7a7f8c);
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(80, 5), toonMat(0xc9c3b6));
    sw.rotation.x = -Math.PI / 2; sw.position.set(0, 0.02, -7.5); g.add(sw);
    for (let x = -30; x <= 30; x += 6) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.35), toonMat(0xf3e9a6));
      s.rotation.x = -Math.PI / 2; s.position.set(x, 0.03, 1); g.add(s);
    }
    const cols = [0xf08a5d, 0xf2c14e, 0x6bc4a6, 0xe0728f, 0x7fa8e8, 0xb48be0];
    const win = canvasTex(128, 128, (c, w, h) => { c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, w, h); c.fillStyle = '#9fe0ff'; c.fillRect(26, 22, 76, 84); c.strokeStyle = '#1b1320'; c.lineWidth = 6; c.strokeRect(26, 22, 76, 84); c.beginPath(); c.moveTo(64, 22); c.lineTo(64, 106); c.moveTo(26, 64); c.lineTo(102, 64); c.stroke(); });
    for (let i = 0; i < 8; i++) {
      const w = 6.5, h = 9 + ((i * 5) % 6), x = -26 + i * 7.2;
      add(box(w, h, 5), cols[i % cols.length], [x, h / 2, -13]);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: win, transparent: true }));
      win.wrapS = win.wrapT = THREE.RepeatWrapping; win.repeat.set(2, Math.round(h / 3));
      pl.position.set(x, h / 2, -10.45); g.add(pl);
    }
    for (const x of [-9, 9]) { add(cyl(0.12, 0.16, 6.2, 10), 0x3c4350, [x, 3.1, -6]); add(ell(0.5, 0.5, 0.5, 14, 10), 0xfff1a0, [x, 6.4, -6]); }
    return { group: g, bg, cam: { cx: 0, cy: 5.4, cz: 18, tx: 0, ty: 2, tz: -2, fov: 40 }, floor: 12 };
  }

  if (name === 'living') {
    bg = 0xf6d6c6;
    const wood = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#c98f5a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8f5f35'; c.lineWidth = 4; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(0, (i * h) / 4); c.lineTo(w, (i * h) / 4); c.stroke(); } for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(((i * 53) % 200) + 20, (i * h) / 4); c.lineTo(((i * 53) % 200) + 20, ((i + 1) * h) / 4); c.stroke(); } });
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(8, 8);
    floorPlane(g, 0xffffff, 60, wood);
    const paper = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#f2b8a2'; c.fillRect(0, 0, w, h); c.fillStyle = '#e99f86'; c.fillRect(0, 0, w / 2, h); });
    paper.wrapS = paper.wrapT = THREE.RepeatWrapping; paper.repeat.set(30, 1);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 18), new THREE.MeshToonMaterial({ map: paper, gradientMap: toonMat(0xffffff).gradientMap }));
    wall.position.set(0, 9, -11); g.add(wall);
    add(box(60, 0.9, 0.4), 0xfdf6ea, [0, 0.45, -10.8]);
    add(box(9, 2.2, 3.4), 0x6a8fd8, [-3, 1.1, -8.6]);
    add(box(9, 3.2, 0.9), 0x5a7fc8, [-3, 2.6, -10]);
    add(box(1, 2.2, 3.4), 0x5a7fc8, [-8, 1.7, -8.6]);
    add(box(1, 2.2, 3.4), 0x5a7fc8, [2, 1.7, -8.6]);
    add(box(3.6, 2.8, 0.2), 0xf3d36b, [9, 8, -10.8]);
    add(box(3.0, 2.2, 0.25), 0x9fdcff, [9, 8, -10.65], { noOutline: true });
    add(box(3.6, 2.8, 0.2), 0x8c5a2b, [-9, 8.5, -10.8]);
    add(box(3.0, 2.2, 0.25), 0xe6a3b8, [-9, 8.5, -10.65], { noOutline: true });
    const rug = new THREE.Mesh(new THREE.CircleGeometry(6, 40), toonMat(0x7a56c9));
    rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.02, 1); g.add(rug);
    const rug2 = new THREE.Mesh(new THREE.CircleGeometry(4.6, 40), toonMat(0xf3a8d0));
    rug2.rotation.x = -Math.PI / 2; rug2.position.set(0, 0.03, 1); g.add(rug2);
    add(cyl(0.12, 0.12, 5, 10), 0x3a2a20, [11, 2.5, -7]);
    add(new THREE.ConeGeometry(1.3, 1.6, 20, 1, true), 0xffe9a0, [11, 5.6, -7]);
    return { group: g, bg, cam: { cx: 0, cy: 5.6, cz: 17, tx: 0, ty: 2, tz: 0, fov: 40 }, floor: 10 };
  }

  if (name === 'avenue') {       // open ground and a day sky; the road and buildings come from the proc-street prop
    floorPlane(g, 0x6f6a62, 300).position.y = -0.03;
    return { group: g, bg: 0xbcd9ee, cam: { cx: 0, cy: 3, cz: 13, tx: 0, ty: 2.2, tz: -8, fov: 46 }, floor: 30 };
  }

  if (name === 'space') {       // no floor: stars and a planet far below
    let n = 7;
    const r = () => (n = (n * 16807) % 2147483647) / 2147483647, pts = [];
    for (let i = 0; i < 900; i++) { const a = r() * Math.PI * 2, y = r() * 2 - 1, q = Math.sqrt(1 - y * y); pts.push(Math.cos(a) * q * 70, y * 70, Math.sin(a) * q * 70); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
    x.fillStyle = '#2b6fc4'; x.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 420; i++) { x.fillStyle = i < 260 ? '#4f8f4a' : 'rgba(255,255,255,0.55)'; x.beginPath(); x.ellipse(r() * 1024, r() * 512, 8 + r() * 34, 4 + r() * 14, r() * 3, 0, 7); x.fill(); }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const earth = new THREE.Mesh(new THREE.SphereGeometry(30, 64, 48), new THREE.MeshBasicMaterial({ map, fog: false }));
    earth.position.set(0, -34, -16); earth.rotation.set(1.15, 0, 0.3); g.add(earth);
    return { group: g, bg: 0x03040a, cam: { cx: 0, cy: 3, cz: 14, tx: 0, ty: 2, tz: 0, fov: 42 }, floor: 30 };
  }

  if (name === 'open') {                      // dark earth only, no stage markings: the scene's own set pieces cover it
    floorPlane(g, 0x3a332b, 400); g.children[g.children.length - 1].position.y = -0.3;
    return { group: g, bg: 0x2c3350, cam: { cx: 0, cy: 5.2, cz: 17, tx: 0, ty: 1.6, tz: 0, fov: 40 }, floor: 30 };
  }

  // stage
  bg = 0x2c3350;
  floorPlane(g, 0x4b567f);
  const ring = new THREE.Mesh(new THREE.RingGeometry(11.5, 12.2, 64), toonMat(0xffd23f));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring);
  return { group: g, bg, cam: { cx: 0, cy: 5.2, cz: 17, tx: 0, ty: 1.6, tz: 0, fov: 40 }, floor: 11 };
}

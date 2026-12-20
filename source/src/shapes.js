// Ready-made EDITABLE objects: {"glb":"proc-shape","preset":"house","color":"#c9a36b","size":[w,h,d]} -> a list of parts (metres).
// Every part has an id, so "edit" can recolour / reshape / hide it. Add your own "parts" on top; they are appended.
const B = (id, at, size, color, x = {}) => ({ id, type: 'box', at, size, color, ...x });
const C = (id, at, size, color, x = {}) => ({ id, type: 'cylinder', at, size, color, ...x });
const S = (id, at, size, color, x = {}) => ({ id, type: 'sphere', at, size, color, ...x });
const K = (id, at, size, color, x = {}) => ({ id, type: 'cone', at, size, color, ...x });
const win = (id, at, rot = [0, 0, 0]) => B(id, at, [0.7, 0.9, 0.08], '#9ad0ff', { glass: 0.55, rot });
const dim = (o, w, h, d) => { const s = o.size || []; return [s[0] ?? w, s[1] ?? h, s[2] ?? d]; };

export const PRESETS = {
  house(o) { const [w, h, d] = dim(o, 7, 3.2, 6), c = o.color || '#e8d9b8';
    return [B('walls', [0, h / 2, 0], [w, h, d], c), { id: 'roof', type: 'prism', at: [0, h + 0.9, 0], size: [w + 0.8, 1.8, d + 0.8], color: o.roof || '#9c3b2e', rot: [0, 90, 0] },
      B('door', [0, 1.05, d / 2 + 0.03], [1.1, 2.1, 0.08], '#5a3a22'), win('win_l', [-w / 3, h * 0.6, d / 2 + 0.04]), win('win_r', [w / 3, h * 0.6, d / 2 + 0.04]), B('step', [0, 0.1, d / 2 + 0.5], [1.8, 0.2, 0.8], '#9a9a9a')]; },
  apartment(o) { const [w, h, d] = dim(o, 12, 18, 10), c = o.color || '#b8b2a6', out = [B('body', [0, h / 2, 0], [w, h, d], c), B('roofcap', [0, h + 0.2, 0], [w + 0.4, 0.4, d + 0.4], '#6d6d72')], fl = Math.floor(h / 3), cols = Math.max(2, Math.floor(w / 3));
    for (let f = 0; f < fl; f++) for (let k = 0; k < cols; k++) out.push(win(`w${f}_${k}`, [(k - (cols - 1) / 2) * (w / cols), 2 + f * 3, d / 2 + 0.04]));
    out.push(B('door', [0, 1.1, d / 2 + 0.04], [1.6, 2.2, 0.08], '#3a3a40')); return out; },
  shop(o) { const [w, h, d] = dim(o, 8, 4, 7), c = o.color || '#d9a441';
    return [B('body', [0, h / 2, 0], [w, h, d], c), B('awning', [0, 2.8, d / 2 + 0.8], [w, 0.12, 1.8], o.roof || '#b3262e', { rot: [-12, 0, 0] }), B('window', [0, 1.5, d / 2 + 0.04], [w * 0.6, 1.5, 0.08], '#9ad0ff', { glass: 0.5 }), B('door', [w * 0.38, 1.05, d / 2 + 0.04], [1, 2.1, 0.08], '#4a3220'), B('sign', [0, h - 0.4, d / 2 + 0.06], [w * 0.7, 0.6, 0.1], '#ffffff')]; },
  tower(o) { const [w, h] = dim(o, 3, 10), c = o.color || '#c9a36b';
    return [C('shaft', [0, h / 2, 0], [w, h, w], c), K('roof', [0, h + 1, 0], [w * 1.3, 2, w * 1.3], o.roof || '#a02828'), B('door', [0, 1, w / 2], [0.9, 2, 0.08], '#4a3220')]; },
  hut(o) { const [w, h] = dim(o, 4, 2.4), c = o.color || '#b98d5a';
    return [C('wall', [0, h / 2, 0], [w, h, w], c), K('thatch', [0, h + 0.8, 0], [w * 1.3, 1.8, w * 1.3], '#8a6a2a'), B('door', [0, 0.9, w / 2], [0.8, 1.8, 0.08], '#3a2616')]; },
  tree(o) { const [w, h] = dim(o, 3, 6);
    return [C('trunk', [0, h * 0.25, 0], [0.5, h * 0.5, 0.5], '#6b4423'), S('leaves', [0, h * 0.68, 0], [w, w * 0.9, w], o.color || '#3f8f3a'), S('leaves2', [w * 0.3, h * 0.6, 0], [w * 0.7, w * 0.6, w * 0.7], '#4aa044')]; },
  pine(o) { const [w, h] = dim(o, 2.6, 7);
    return [C('trunk', [0, 0.6, 0], [0.4, 1.2, 0.4], '#5a3a22'), K('l1', [0, h * 0.35, 0], [w, h * 0.4, w], o.color || '#2f6f3a'), K('l2', [0, h * 0.6, 0], [w * 0.75, h * 0.35, w * 0.75], '#38803f'), K('l3', [0, h * 0.82, 0], [w * 0.5, h * 0.3, w * 0.5], '#43914a')]; },
  palm(o) { const h = dim(o, 0, 6)[1];
    const out = [C('trunk', [0, h / 2, 0], [0.35, h, 0.35], '#8a6a42')]; for (let i = 0; i < 6; i++) { const a = i * 60; out.push(B(`frond${i}`, [Math.sin(a * Math.PI / 180) * 0.9, h + 0.1, Math.cos(a * Math.PI / 180) * 0.9], [0.5, 0.06, 2.2], o.color || '#3c9a3c', { rot: [-20, a, 0] })); } return out; },
  rock(o) { const [w] = dim(o, 1.6); return [S('main', [0, w * 0.35, 0], [w, w * 0.7, w * 0.85], o.color || '#8b8d92', { rough: 0.95 }), S('side', [w * 0.45, w * 0.2, 0.2], [w * 0.5, w * 0.4, w * 0.45], '#7a7c80', { rough: 0.95 })]; },
  bush(o) { const [w] = dim(o, 1.4); return [S('a', [0, w * 0.4, 0], [w, w * 0.8, w], o.color || '#3a8a35'), S('b', [w * 0.4, w * 0.3, 0.1], [w * 0.7, w * 0.6, w * 0.7], '#44993e')]; },
  fence(o) { const [w, h] = dim(o, 6, 1.1), out = [B('rail1', [0, h * 0.75, 0], [w, 0.08, 0.06], o.color || '#b08850'), B('rail2', [0, h * 0.4, 0], [w, 0.08, 0.06], o.color || '#b08850')], n = Math.max(2, Math.round(w / 1.2) + 1); for (let i = 0; i < n; i++) out.push(B(`post${i}`, [-w / 2 + i * w / (n - 1), h / 2, 0], [0.1, h, 0.1], o.color || '#b08850')); return out; },
  wall(o) { const [w, h, d] = dim(o, 6, 2.4, 0.3); return [B('wall', [0, h / 2, 0], [w, h, d], o.color || '#cfc7b8'), B('cap', [0, h + 0.05, 0], [w + 0.1, 0.1, d + 0.1], '#a9a396')]; },
  streetlight(o) { const h = dim(o, 0, 6)[1]; return [C('pole', [0, h / 2, 0], [0.15, h, 0.15], '#444'), B('arm', [0.5, h, 0], [1.1, 0.1, 0.1], '#444'), S('bulb', [1.0, h - 0.1, 0], [0.4, 0.25, 0.4], '#fff2b0', { emissive: '#ffe9a0' })]; },
  bench(o) { const [w] = dim(o, 1.8); return [B('seat', [0, 0.45, 0], [w, 0.08, 0.5], o.color || '#8a5a2b'), B('back', [0, 0.8, -0.22], [w, 0.4, 0.06], o.color || '#8a5a2b'), B('leg1', [-w / 2 + 0.1, 0.22, 0], [0.08, 0.45, 0.45], '#333'), B('leg2', [w / 2 - 0.1, 0.22, 0], [0.08, 0.45, 0.45], '#333')]; },
  table(o) { const [w, h, d] = dim(o, 1.6, 0.75, 0.9), out = [B('top', [0, h, 0], [w, 0.06, d], o.color || '#8b5e34')]; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z], i) => out.push(B(`leg${i}`, [x * (w / 2 - 0.06), h / 2, z * (d / 2 - 0.06)], [0.07, h, 0.07], o.color || '#6e4826'))); return out; },
  chair(o) { const c = o.color || '#7a4e2a'; const out = [B('seat', [0, 0.45, 0], [0.45, 0.05, 0.45], c), B('back', [0, 0.8, -0.2], [0.45, 0.65, 0.05], c)]; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z], i) => out.push(B(`leg${i}`, [x * 0.19, 0.22, z * 0.19], [0.05, 0.45, 0.05], c))); return out; },
  sofa(o) { const c = o.color || '#5b6d8a'; return [B('base', [0, 0.3, 0], [2.2, 0.5, 0.95], c), B('back', [0, 0.75, -0.4], [2.2, 0.55, 0.2], c), B('arm_l', [-1.05, 0.55, 0], [0.2, 0.5, 0.95], c), B('arm_r', [1.05, 0.55, 0], [0.2, 0.5, 0.95], c), B('cushion', [0, 0.6, 0.05], [1.7, 0.15, 0.7], '#7a8caa')]; },
  bed(o) { return [B('frame', [0, 0.25, 0], [1.6, 0.4, 2.1], '#6b4423'), B('mattress', [0, 0.55, 0.05], [1.5, 0.25, 2.0], o.color || '#e8e8f0'), B('pillow', [0, 0.75, -0.8], [0.9, 0.12, 0.4], '#ffffff'), B('headboard', [0, 0.8, -1.05], [1.6, 0.9, 0.08], '#6b4423')]; },
  tv(o) { return [B('screen', [0, 0.9, 0], [1.2, 0.7, 0.06], '#10141c', { emissive: '#233a5a', emissiveIntensity: 0.4 }), B('stand', [0, 0.5, 0], [0.1, 0.5, 0.1], '#222'), B('foot', [0, 0.05, 0], [0.5, 0.05, 0.3], '#222')]; },
  car_box(o) { const c = o.color || '#2a5fa8'; const out = [B('body', [0, 0.65, 0], [1.8, 0.7, 4.2], c, { metal: 0.4, rough: 0.3 }), B('cabin', [0, 1.2, -0.2], [1.6, 0.6, 2.2], '#9ad0ff', { glass: 0.5 })];
    [[-1, 1.3], [1, 1.3], [-1, -1.3], [1, -1.3]].forEach(([x, z], i) => out.push(C(`wheel${i}`, [x * 0.9, 0.33, z], [0.66, 0.26, 0.66], '#15161a', { rot: [0, 0, 90] }))); return out; },
  bus(o) { const c = o.color || '#e3b32a'; const out = [B('body', [0, 1.6, 0], [2.5, 2.6, 9], c), B('strip', [0, 2.0, 0], [2.52, 0.8, 8.4], '#9ad0ff', { glass: 0.5 })];
    [[-1, 3], [1, 3], [-1, -3], [1, -3]].forEach(([x, z], i) => out.push(C(`wheel${i}`, [x * 1.2, 0.5, z], [1, 0.3, 1], '#15161a', { rot: [0, 0, 90] }))); return out; },
  truck(o) { const c = o.color || '#c4452d'; const out = [B('cab', [0, 1.5, 2.4], [2.3, 2.2, 2], c), B('bed', [0, 1.7, -1.8], [2.4, 2.6, 5], '#d9d9dc'), B('glass', [0, 2.0, 3.41], [1.9, 0.8, 0.05], '#9ad0ff', { glass: 0.5 })];
    [[-1, 2.4], [1, 2.4], [-1, -1], [1, -1], [-1, -3], [1, -3]].forEach(([x, z], i) => out.push(C(`wheel${i}`, [x * 1.1, 0.5, z], [1, 0.4, 1], '#15161a', { rot: [0, 0, 90] }))); return out; },
  gate(o) { const [w, h] = dim(o, 4, 2.2); return [B('post_l', [-w / 2, h / 2, 0], [0.3, h, 0.3], '#666'), B('post_r', [w / 2, h / 2, 0], [0.3, h, 0.3], '#666'), B('bar', [0, h * 0.5, 0], [w - 0.3, 0.1, 0.08], o.color || '#222'), B('bar2', [0, h * 0.8, 0], [w - 0.3, 0.1, 0.08], o.color || '#222')]; },
  stage_light(o) { return [C('stand', [0, 1.5, 0], [0.1, 3, 0.1], '#222'), B('lamp', [0, 3.1, 0], [0.5, 0.35, 0.4], '#333'), B('glow', [0, 3.1, 0.22], [0.4, 0.25, 0.03], '#fff6c8', { emissive: '#fff0a0' })]; },
  crate(o) { const [w] = dim(o, 1); return [B('box', [0, w / 2, 0], [w, w, w], o.color || '#a67b45'), B('band1', [0, w / 2, 0], [w + 0.02, 0.1, w + 0.02], '#6e4826'), B('band2', [0, w / 2, 0], [0.1, w + 0.02, w + 0.02], '#6e4826')]; },
  barrel(o) { return [C('body', [0, 0.45, 0], [0.7, 0.9, 0.7], o.color || '#b5352b'), C('ring1', [0, 0.25, 0], [0.74, 0.06, 0.74], '#444'), C('ring2', [0, 0.65, 0], [0.74, 0.06, 0.74], '#444')]; },
  sign(o) { return [C('post', [0, 1.2, 0], [0.1, 2.4, 0.1], '#555'), B('board', [0, 2.2, 0.06], [1.2, 0.8, 0.06], o.color || '#2b6cb0')]; },
  pool(o) { const [w, , d] = dim(o, 6, 0.1, 3); return [B('rim', [0, 0.05, 0], [w + 0.6, 0.1, d + 0.6], '#d8d8d8'), B('water', [0, 0.11, 0], [w, 0.04, d], o.color || '#3aa7d9', { glass: 0.8, rough: 0.05 })]; },
  road(o) { const [w, , d] = dim(o, 6, 0.05, 30); const out = [B('asphalt', [0, 0.02, 0], [w, 0.04, d], '#3a3a3f')]; for (let z = -d / 2 + 2; z < d / 2; z += 4) out.push(B(`dash${z}`, [0, 0.05, z], [0.2, 0.02, 2], '#f2d94a')); return out; },
};

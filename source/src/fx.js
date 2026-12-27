// Visual effects as a pure function of time (so exports repeat exactly): muzzle flash, explosion, smoke, dust.
// project.fx = [{type:'explosion'|'muzzle'|'smoke'|'dust', t, position:[x,y,z]}]
import * as THREE from 'three';

const rand = (seed) => { seed = (Math.imul(seed + 7919, 2654435761) >>> 0) % 2147483647 || 1; const g = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; g(); g(); g(); return g; };   // seeds are scrambled + warmed up: neighbouring seeds no longer give correlated values

export function createFx(scene) {
  const soft = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = rand(5);
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2, d = r() * 30, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, s = 14 + r() * 18;
      const grad = g.createRadialGradient(x, y, 0, x, y, s); grad.addColorStop(0, 'rgba(255,255,255,0.4)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(c);
  })();
  const mk = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); return new THREE.CanvasTexture(c); };
  const ringTex = mk((g) => { const gr = g.createRadialGradient(64, 64, 34, 64, 64, 62); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  const starTex = mk((g) => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 24 : 60, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.closePath(); g.fill(); g.lineWidth = 5; g.strokeStyle = '#000'; g.stroke(); });
  const sqTex = mk((g) => { g.fillStyle = '#fff'; g.fillRect(34, 50, 60, 28); });
  const root = new THREE.Group(); scene.add(root);
  const lights = [0, 1].map(() => { const l = new THREE.PointLight(0xffa040, 0, 14, 1.6); scene.add(l); return l; });
  const pool = []; let used = 0;
  const sprite = (color, additive, p, size, opacity, tex, rot) => {
    let m = pool[used];
    if (!m) { m = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false })); pool.push(m); root.add(m); }
    used++;
    m.visible = true; m.position.fromArray(p); m.scale.setScalar(size * 3); m.material.rotation = rot ?? ((used * 2.4) % 6.28); if (m.material.map !== (tex || soft)) { m.material.map = tex || soft; m.material.needsUpdate = true; }
    m.material.color.set(color); m.material.opacity = Math.max(0, opacity); m.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
  };
  function update(list, t) {
    used = 0; let li = 0;
    const light = (p, i) => { const l = lights[li++]; if (l) { l.position.fromArray(p); l.intensity = i; } };
    for (const f of list || []) {
      const age = t - f.t, p = f.position;
      if (age < 0 || !p) continue;
      if (f.type === 'muzzle' && age < 0.07) { sprite('#ffd27a', true, p, 0.07, 1); sprite('#ff7a1a', true, p, 0.14, 0.6); light(p, 14); }
      if (f.type === 'explosion' && age < 3) {
        const r = rand(99 + Math.round(f.t * 100));
        if (age < 0.6) { const k = 1 - age / 0.6; sprite('#fff2c0', true, p, 0.2 + age * 2.6, k); sprite('#ff6a10', true, p, 0.4 + age * 3.6, k * 0.8); light(p, 90 * k * k); }
        for (let i = 0; i < 40; i++) {
          const a = r() * Math.PI * 2, up = r(), v = 2 + r() * 5, y = p[1] + up * v * age - 4.9 * age * age;
          if (y > 0 && age < 1.5) sprite('#ffb040', true, [p[0] + Math.cos(a) * v * age * 0.7, y, p[2] + Math.sin(a) * v * age * 0.7], 0.035, 1 - age / 1.5);
        }
        for (let i = 0; i < 14; i++) {
          const a = r() * Math.PI * 2, d = r() * 1.2;
          sprite('#2a2724', false, [p[0] + Math.cos(a) * d * Math.min(1, age * 2), p[1] + r() * 0.5 + age * (0.4 + r() * 0.5), p[2] + Math.sin(a) * d * Math.min(1, age * 2)], 0.22 + age * 0.3, Math.max(0, 0.5 * (1 - age / 3)));
        }
      }
      if (f.type === 'shockwave' && age < 0.8) { const k = age / 0.8; sprite('#ffffff', true, p, 0.25 + k * 3.2, (1 - k) * 0.95, ringTex, 0); sprite('#ffd27a', true, p, 0.15 + k * 2.2, (1 - k) * 0.6, ringTex, 0); }
      if (f.type === 'stars' && age < 0.9) {            // comic impact stars bursting outward
        const r = rand(11 + Math.round(f.t * 100)), k = age / 0.9;
        for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + r() * 0.5, v = 1.6 + r() * 2.2; sprite(['#ffe14a', '#ffffff', '#ff9a2a'][i % 3], false, [p[0] + Math.cos(a) * v * age, p[1] + 0.3 + Math.abs(Math.sin(a)) * v * age * 0.8, p[2] + Math.sin(a) * v * age * 0.4], 0.09 + r() * 0.05, 1 - k * k, starTex, r() * 6.28); }
      }
      if (f.type === 'spark' && age < 1.3) {
        const r = rand(17 + Math.round(f.t * 100));
        for (let i = 0; i < 36; i++) { const a = r() * Math.PI * 2, v = 1.5 + r() * 4.5, up = 1 + r() * 3.5, y = p[1] + up * age - 5.5 * age * age; if (y > 0) sprite(r() > 0.5 ? '#ffd27a' : '#fff2c0', true, [p[0] + Math.cos(a) * v * age, y, p[2] + Math.sin(a) * v * age], 0.022, 1 - age / 1.3); }
      }
      if (f.type === 'beam' && f.to && age < (f.dur || 1)) {
        const d = f.dur || 1, grow = Math.min(1, age / 0.12), fade = Math.min(1, (d - age) * 6), c = f.color || '#ff2a1a';
        const v = f.to.map((x, i) => x - p[i]), n = Math.min(400, Math.ceil(Math.hypot(...v) / 0.025)), w = f.radius || 0.07;
        for (let i = 0; i <= n * grow; i++) {
          const q = p.map((x, j) => x + v[j] * (i / n)), pulse = 1 + 0.18 * Math.sin(i * 0.9 - age * 40);
          sprite(c, false, q, w * pulse, 0.85 * fade); sprite('#ffffff', true, q, w * 0.45, fade);
        }
        const end = p.map((x, j) => x + v[j] * grow);
        sprite(c, true, end, w * 5 * (1 + 0.15 * Math.sin(age * 50)), fade); sprite('#ffffff', true, end, w * 2.4, fade); light(end, 30 * fade);
      }
      if (f.type === 'aura' && age < (f.dur || 3)) {
        const d = f.dur || 3, c = f.color || '#4dff5a', fade = Math.min(1, age * 4, (d - age) * 3), w = f.radius || 0.55;
        for (let i = 0; i < 34; i++) {
          const r = rand(211 + i), k = (age * (0.7 + r() * 0.8) + r()) % 1, a = r() * Math.PI * 2;
          sprite(c, true, [p[0] + Math.cos(a) * w * (1 - k * 0.4), p[1] + k * 1.9, p[2] + Math.sin(a) * w * (1 - k * 0.4)], 0.05 + 0.1 * (1 - k), 0.75 * (1 - k) * fade);
        }
        light([p[0], p[1] + 1, p[2]], 8 * fade);
      }
      const dur = f.dur || 5;
      if ((f.type === 'confetti' || f.type === 'money') && age < dur) {
        const money = f.type === 'money', spread = f.radius || 2.4, pal = ['#ff4d6d', '#ffd23f', '#3bceac', '#4d9de0', '#b07cff', '#ffffff'];
        for (let i = 0; i < (money ? 60 : 140); i++) {
          const r = rand(41 + i), x0 = (r() - 0.5) * spread * 2, z0 = (r() - 0.5) * spread * 2, v = 0.9 + r() * 1.4, y = p[1] + 5.5 - age * v;
          if (y < 0.05) continue;
          sprite(money ? '#7fcf86' : pal[i % pal.length], false, [p[0] + x0 + Math.sin(age * 2 + i) * 0.25, y, p[2] + z0 + Math.cos(age * 1.7 + i) * 0.25], money ? 0.22 : 0.11, Math.min(1, (dur - age) * 2), sqTex, age * (2 + r() * 4) + i);
        }
      }
      if (f.type === 'fire' && age < dur) for (let i = 0; i < 16; i++) {
        const k = (age * 0.9 + i / 16) % 1, r = rand(53 + i);
        sprite(k < 0.5 ? '#ffb040' : '#ff5a10', true, [p[0] + (r() - 0.5) * 0.5 * (1 - k), p[1] + k * 1.6, p[2] + (r() - 0.5) * 0.5 * (1 - k)], 0.28 * (1 - k * 0.7), 0.9 * (1 - k) * Math.min(1, age * 4, dur - age));
        if (i % 3 === 0) sprite('#33302d', false, [p[0] + (r() - 0.5) * 0.7, p[1] + 1.2 + k * 2, p[2] + (r() - 0.5) * 0.7], 0.2 + k * 0.4, 0.3 * (1 - k) * Math.min(1, dur - age));
      }
      if (f.type === 'tyresmoke' && age < 3) for (let i = 0; i < 18; i++) {
        const k = Math.min(1, age / 2.6 + i / 40), r = rand(67 + i);
        sprite('#d9d9d9', false, [p[0] + (r() - 0.5) * 1.2 + k * 1.2 * (r() - 0.5), p[1] + 0.15 + k * 0.7, p[2] + (r() - 0.5) * 1.2 + k * 1.5 * (i % 2 ? 1 : -1) * 0.5], 0.18 + k * 0.55, 0.5 * (1 - k) * Math.min(1, age * 5));
      }
      if (f.type === 'smoke' && age < 6) for (let i = 0; i < 18; i++) {
        const k = (age * 0.5 + i / 18) % 1, r = rand(7 + i);
        sprite('#8d9099', false, [p[0] + (r() - 0.5) * k * 1.4, p[1] + k * 2.4, p[2] + (r() - 0.5) * k * 1.4], 0.12 + k * 0.4, 0.35 * (1 - k) * Math.min(1, 6 - age));
      }
      if (f.type === 'dust' && age < 2) for (let i = 0; i < 10; i++) {
        const r = rand(31 + i), a = r() * Math.PI * 2, d = (0.2 + r() * 0.9) * Math.min(1, age * 2);
        sprite('#b8a98d', false, [p[0] + Math.cos(a) * d, p[1] + 0.1 + age * 0.35 * (0.4 + r()), p[2] + Math.sin(a) * d], 0.15 + age * 0.25, 0.45 * (1 - age / 2));
      }
    }
    for (let i = used; i < pool.length; i++) pool[i].visible = false;
    for (let i = li; i < lights.length; i++) lights[i].intensity = 0;
  }
  // camera shake produced by explosions: returns extra shake amount at time t
  const shakeAt = (list, t) => { let s = 0; for (const f of list || []) if (f.type === 'explosion') { const a = t - f.t; if (a >= 0 && a < 1.4) s = Math.max(s, 0.9 * Math.exp(-a * 3.2)); } return s; };
  return { update, shakeAt, dispose() { root.removeFromParent(); } };
}

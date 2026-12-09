// Visual effects as a pure function of time (so exports repeat exactly): muzzle flash, explosion, smoke, dust.
// project.fx = [{type:'explosion'|'muzzle'|'smoke'|'dust', t, position:[x,y,z]}]
import * as THREE from 'three';

const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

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
  const root = new THREE.Group(); scene.add(root);
  const lights = [0, 1].map(() => { const l = new THREE.PointLight(0xffa040, 0, 14, 1.6); scene.add(l); return l; });
  const pool = []; let used = 0;
  const sprite = (color, additive, p, size, opacity) => {
    let m = pool[used];
    if (!m) { m = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false })); pool.push(m); root.add(m); }
    used++;
    m.visible = true; m.position.fromArray(p); m.scale.setScalar(size * 3); m.material.rotation = (used * 2.4) % 6.28;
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

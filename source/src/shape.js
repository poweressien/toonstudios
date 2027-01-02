// Body shaping for realistic adults: pushes the skin out or in around landmarks found from the skeleton.
// o.body = { belly, chest, hips, glutes, thighs, calves } each -1..1. Never applied to child characters.
import * as THREE from 'three';

export const SHAPES = [['belly', 'Belly'], ['chest', 'Chest'], ['hips', 'Hips'], ['glutes', 'Backside'], ['thighs', 'Thighs / laps'], ['calves', 'Calves'], ['nose', 'Nose'], ['jaw', 'Jaw width'], ['lips', 'Lips'], ['cheeks', 'Cheeks']];
export const isChild = (id) => /child|boy|girl|kid|teen|baby/i.test(id || '');

export function shapeBody(model, o) {
  const B = o.body || {};
  if (isChild(o.avatar) || !SHAPES.some(([k]) => B[k])) return;
  model.updateMatrixWorld(true);
  const bone = {};
  model.traverse((n) => { if (!n.isBone) return; const k = n.name.replace(/^.*?(Bip0?1)[ _]?/i, '').replace(/[ _]/g, '').toLowerCase(); bone[k] = n.getWorldPosition(new THREE.Vector3()); });
  const { pelvis: P, neck: N, lthigh: LT, rthigh: RT, lcalf: LC, rcalf: RC, lfoot: LF, rfoot: RF } = bone;
  if (!(P && N && LT && RT && LC && RC && LF && RF)) return;
  const h = N.y - P.y, mix = (a, b, t) => a.clone().lerp(b, t), out = new THREE.Vector3(), v = new THREE.Vector3();
  const fwd = new THREE.Vector3().subVectors(LT, RT).cross(new THREE.Vector3(0, 1, 0)).normalize();   // character's front
  const parts = [];
  const part = (key, c, radius, push) => { if (B[key]) parts.push({ c, radius, amt: Math.max(-1, Math.min(1, B[key])), push }); };
  const ahead = (c, k) => c.clone().addScaledVector(fwd, h * k);
  const radial = (p, c) => out.set(p.x - c.x, 0, p.z - c.z).normalize();
  part('belly', ahead(mix(P, N, 0.2), 0.22), h * 0.42, () => out.copy(fwd).multiplyScalar(h * 0.17));
  for (const s of [1, -1]) {
    const T = s > 0 ? LT : RT, C = s > 0 ? LC : RC, F = s > 0 ? LF : RF, side = new THREE.Vector3().subVectors(LT, RT).multiplyScalar(s * 0.5);
    part('chest', ahead(mix(P, N, 0.68).add(side), 0.2), h * 0.24, () => out.copy(fwd).multiplyScalar(h * 0.11));
    part('glutes', ahead(P.clone().add(side), -0.22), h * 0.3, () => out.copy(fwd).multiplyScalar(-h * 0.15));
    part('hips', P.clone().addScaledVector(side, 2.2), h * 0.34, () => out.copy(side).normalize().multiplyScalar(h * 0.1));
    part('thighs', mix(T, C, 0.35), h * 0.4, (p, c) => radial(p, c).multiplyScalar(h * 0.085));
    part('calves', mix(C, F, 0.3), h * 0.32, (p, c) => radial(p, c).multiplyScalar(h * 0.055));
  }
  const { mnose: NO, mupperlip: UL, mbottomlip: BL, lcheek: LK, rcheek: RK } = bone;
  if (NO && UL && BL && LK && RK) {
    const lip = mix(UL, BL, 0.5), chin = BL.clone().setY(BL.y - h * 0.05), across = new THREE.Vector3().subVectors(LT, RT).normalize();
    part('nose', ahead(NO, 0.02), h * 0.085, () => out.copy(fwd).multiplyScalar(h * 0.035));
    part('lips', ahead(lip, 0.01), h * 0.07, () => out.copy(fwd).multiplyScalar(h * 0.022));
    part('jaw', chin, h * 0.2, (p, c) => out.copy(across).multiplyScalar(THREE.MathUtils.clamp(p.clone().sub(c).dot(across) / (h * 0.1), -1, 1) * h * 0.035));
    for (const [K, s] of [[LK, 1], [RK, -1]]) part('cheeks', K, h * 0.11, () => out.copy(across).multiplyScalar(s * h * 0.02).addScaledVector(fwd, h * 0.015));
  }
  model.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const src = m.geometry.attributes.position, pos = new Float32Array(src.count * 3);
    // in the bind pose one matrix takes stored vertices to world space; its inverse brings the offsets back
    const b0 = m.skeleton.bones[0];
    const M = new THREE.Matrix4().copy(m.matrixWorld).multiply(m.bindMatrixInverse).multiply(b0.matrixWorld).multiply(m.skeleton.boneInverses[0]).multiply(m.bindMatrix);
    const inv = M.clone().invert();
    for (let i = 0; i < src.count; i++) {
      v.fromBufferAttribute(src, i).applyMatrix4(M);
      const w0 = v.clone();
      for (const q of parts) {
        const d = w0.distanceTo(q.c);
        if (d < q.radius) v.addScaledVector(q.push(w0, q.c), q.amt * (1 - (d / q.radius) ** 2) ** 2);
      }
      v.applyMatrix4(inv).toArray(pos, i * 3);
    }
    m.geometry = m.geometry.clone();
    m.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  });
}

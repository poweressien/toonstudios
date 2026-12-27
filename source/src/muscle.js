import * as THREE from 'three';
const BULK = [[/spine[12]|clavicle/i, 1], [/upperarm/i, 1.1], [/forearm/i, 0.85], [/neck/i, 0.7], [/spine$/i, 0.45], [/thigh/i, 0.55], [/calf/i, 0.4]];
export function addMuscle(model, amount) {
  const k = Math.max(0, Math.min(2.5, +amount || 0));
  model.traverse((n) => {
    if (!n.isSkinnedMesh || !k) return;
    const geo = n.geometry.clone(), pos = geo.attributes.position, nor = geo.attributes.normal, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    if (!nor || !si) return;
    geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(new THREE.Vector3()), step = Math.max(size.x, size.y, size.z) * 0.022 * k;
    const bulk = n.skeleton.bones.map((b) => (BULK.find(([re]) => re.test(b.name)) || [0, 0])[1]);
    const out = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      let w = 0;
      for (let j = 0; j < 4; j++) w += sw.getComponent(i, j) * (bulk[si.getComponent(i, j)] || 0);
      out.set([pos.getX(i) + nor.getX(i) * step * w, pos.getY(i) + nor.getY(i) * step * w, pos.getZ(i) + nor.getZ(i) * step * w], i * 3);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
    n.geometry = geo;
  });
}

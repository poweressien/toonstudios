// CC0 clips (Quaternius) played on any character: {"who":"a","do":"mocap","clip":"Roll","t":2}
import * as THREE from 'three';
import { bonesOf } from './ik.js';
import UAL from './ual.json';
export const UAL_CLIPS = Object.keys(UAL.clips);
const pick = (b, k) => (k.length === 2 && (k[0] === 'l' || k[0] === 'r')
  ? ({ u: b[k[0]].u, f: b[k[0]].f, h: b[k[0]].h, t: b['leg' + k[0].toUpperCase()].t, c: b['leg' + k[0].toUpperCase()].c, o: b['leg' + k[0].toUpperCase()].f })[k[1]] : b[k]);
const relQ = (n, model) => model.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(n.getWorldQuaternion(new THREE.Quaternion()));
export function captureRest(model) {       // call once, before any animation: the bind pose
  model.updateMatrixWorld(true);
  const b = bonesOf(model);
  model.userData.rest = UAL.bones.map((k, i) => {
    const n = pick(b, k); if (!n) return null;
    const q = relQ(n, model), d = UAL.dirs[i], child = d && pick(b, UAL.bones[i + 1]);
    if (child) { const from = model.worldToLocal(child.getWorldPosition(new THREE.Vector3())).sub(model.worldToLocal(n.getWorldPosition(new THREE.Vector3()))).normalize();
      q.premultiply(new THREE.Quaternion().setFromUnitVectors(from, new THREE.Vector3(...d))); }
    return q;
  });
}
export function applyMocap(model, project, id, time) {
  if (model.userData.baseY !== undefined) model.position.y = model.userData.baseY;
  const m = (project.mocaps || []).filter((x) => x.who === id && time >= x.t && time < x.t + (x.dur || UAL.clips[x.clip]?.dur || 0)).pop();
  const clip = m && UAL.clips[m.clip], rest = model.userData.rest; if (!clip || !rest) return;
  const len = m.dur || clip.dur, frames = clip.y.length, x = ((time - m.t) / len) * (frames - 1), a = Math.floor(x), c = Math.min(frames - 1, a + 1);
  const w = Math.min(1, (time - m.t) / 0.12, (m.t + len - time) / 0.2), b = bonesOf(model), n = UAL.bones.length;
  const qa = new THREE.Quaternion(), qc = new THREE.Quaternion();
  UAL.bones.forEach((k, i) => {
    const bone = pick(b, k); if (!bone || !rest[i]) return;
    qa.fromArray(clip.q, (a * n + i) * 4).slerp(qc.fromArray(clip.q, (c * n + i) * 4), x - a).multiply(rest[i]);
    model.updateMatrixWorld(true);
    const local = relQ(bone.parent, model).invert().multiply(qa);
    bone.quaternion.slerp(local, w);
  });
  if (model.userData.baseY === undefined) model.userData.baseY = model.position.y;
  model.position.y += clip.y[a] * 1.0 * w;
}

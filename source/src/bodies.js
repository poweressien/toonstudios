// Shared helpers for things that attach to, ride on, or aim at realistic actors.
//  - bodies:    actor id -> { model, root }  (filled by buildActor, so IK / attach / seat can find the skeleton)
//  - findBone:  friendly bone names ("rhand", "head", "pelvis"...) -> THREE.Bone of a Rocketbox avatar
//  - propUnits: how many ToonStudio units one metre of a prop is (so offsets can be written in metres)
import { kit } from './kit.js';

export const ACTOR_UNITS = 1.75;            // metres -> ToonStudio units (keep in step with actor.js ACTOR_SCALE)
export const bodies = new Map();
export const isProc = (g) => typeof g === 'string' && g.startsWith('proc-');

const KEYS = {
  rhand: 'r hand', lhand: 'l hand', righthand: 'r hand', lefthand: 'l hand', hand: 'r hand',
  head: 'head', neck: 'neck', pelvis: 'pelvis', hips: 'pelvis', hip: 'pelvis',
  spine: 'spine', spine1: 'spine1', spine2: 'spine2', chest: 'spine2',
  rforearm: 'r forearm', lforearm: 'l forearm', rarm: 'r upperarm', larm: 'l upperarm',
  rshoulder: 'r clavicle', lshoulder: 'l clavicle', rfoot: 'r foot', lfoot: 'l foot',
};

export function findBone(model, key) {
  if (!model) return null;
  if (!model.__bn) {
    const m = {};
    model.traverse((n) => { if (n.isBone) m[n.name.replace(/^(AK|AA_VI)_\d+_/, '').replace(/[_\s]+/g, ' ').toLowerCase()] = n; });
    model.__bn = m;
  }
  const k = String(key || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const want = (KEYS[k] || String(key || '')).toLowerCase().replace(/[_\s]+/g, ' ');
  let best = null;
  for (const [name, b] of Object.entries(model.__bn)) if (name.includes(want) && (!best || name.length < best[0].length)) best = [name, b];
  return best ? best[1] : null;
}

// units per metre of a prop (catalog scale x gscale x animated size)
export function propUnits(o, pose) {
  const s = pose && pose.s != null ? pose.s : 1;
  if (o.glb && !isProc(o.glb)) {
    const pinfo = kit.catalog && kit.catalog.props.find((p) => p.id === o.glb);
    return (o.gscale || 1) * (pinfo && pinfo.scale ? pinfo.scale : (o.gscale ? 1 : 2)) * s;
  }
  return ACTOR_UNITS * (o.gscale || 1) * s;
}

// ---- vehicles: where people sit and where the hands go. proc-car is built in code; kit cars carry a "vehicle" block in catalog.json.
// Car-local metres: x = driver's left, y = up, z = forward.  seats = where the actor's feet-root goes so the hips land on the cushion.
export const PROC_VEHICLE = {
  seats: { driver: [0.42, 0.1, 0.12], passenger: [-0.42, 0.1, 0.12], rear_left: [0.42, 0.1, -0.85], rear_right: [-0.42, 0.1, -0.85] },
  wheel: { l: [0.58, 1.08, 0.56], r: [0.26, 1.08, 0.56] },
  feet: { l: [0.14, 0.27, 0.6], r: [-0.12, 0.27, 0.66] },       // where the feet rest, relative to the seat anchor (pedals / footwell)
  doors: true,
};
export function vehicleOf(o) {
  if (!o || !o.glb) return null;
  if (o.glb === 'proc-car') return PROC_VEHICLE;
  const pinfo = kit.catalog && kit.catalog.props.find((p) => p.id === o.glb);
  return pinfo && pinfo.vehicle ? pinfo.vehicle : null;
}

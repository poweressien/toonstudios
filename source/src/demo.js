// Demo: cat sneaks up on mouse, mouse bolts, cat chases, slips on a banana peel,
// then a frying pan drops on its head.
export const DEMO = {
  name: 'Kitchen Chase', set: 'kitchen', fps: 24,
  cast: [
    { id: 'cat', species: 'cat', name: 'Cat', at: [-9, 1.4], face: 90 },
    { id: 'mouse', species: 'mouse', name: 'Mouse', at: [-3.2, 1.4], face: 90 },
  ],
  props: [
    { id: 'peel', type: 'peel', name: 'Banana peel', at: [3.4, 1.4] },
    { id: 'pan', type: 'pan', name: 'Frying pan', at: [6.0, 1.4], y: 12 },
    { id: 'bonk', type: 'text', name: 'BONK text', text: 'BONK!', at: [6.2, 1.4], y: 5.2, s: 0 },
    { id: 'burst', type: 'burst', name: 'Impact burst', at: [6.2, 1.4], y: 3.2, s: 0 },
  ],
  timeline: [
    { who: 'cat', do: 'sneak', to: [-6.4, 1.4], t: 0.3 },
    { who: 'cat', do: 'take', dur: 0.8 },
    { who: 'mouse', do: 'take', t: 2.2, dur: 0.7 },
    { who: 'mouse', do: 'run', to: [10.5, 1.4], t: 2.95 },
    { who: 'cat', do: 'run', to: [3.0, 1.4], noStop: true, t: 3.1 },
    { who: 'cat', do: 'slip', slide: 3.0 },
    { who: 'pan', do: 'drop', from: 12, land: 2.7, dur: 0.38, after: 'cat', gap: -0.7 },
    { who: 'cat', do: 'bonk', dur: 2.0, after: 'pan', gap: -0.25 },
    { who: 'bonk', do: 'pop', dur: 1.5, after: 'pan', gap: -0.23 },
    { who: 'burst', do: 'pop', dur: 0.7, after: 'pan', gap: -0.23 },
    { who: 'mouse', do: 'face', to: [6.2, 1.4], after: 'pan', gap: 0.1 },
    { who: 'mouse', do: 'laugh', dur: 1.6 },
  ],
  camera: [
    { t: 0, pos: [-5, 5, 17], look: [-5, 2, 0], fov: 40 },
    { t: 2.6, dur: 2.0, pos: [2, 4.4, 15], look: [2, 1.8, 0], fov: 37 },
    { t: 5.0, dur: 1.4, pos: [5.5, 4.8, 15.5], look: [5.5, 2.7, 0], fov: 38 },
  ],
};

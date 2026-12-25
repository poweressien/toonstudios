// Compound actions: one line in the script becomes all the small commands a believable action needs.
// selfie: {"who":"a","do":"selfie","t":16,"dur":4,"prop":"phone"}  raise the phone, look into it, grin, two shutter
// flashes, and the camera becomes the phone. Afterwards the hand goes back (to the wheel when driving).
export function expandActions(script) {
  const tl = script.timeline || [];
  if (!tl.some((c) => c.do === 'selfie' && c.who !== 'camera')) return script;
  const out = [], fx = [...(script.fx || [])];
  for (const c of tl) {
    if (c.do !== 'selfie' || c.who === 'camera') { out.push(c); continue; }
    const who = c.who, t = c.t || 0, dur = Math.max(2, c.dur || 4), end = t + dur;
    const car = tl.filter((x) => x.who === who && x.do === 'seat' && (x.t || 0) <= t).map((x) => x.car).pop();
    const arm = { id: who, bone: 'head', off: [0.34, 0.16, 0.58] };
    out.push({ who, do: 'reach', hand: 'l', target: arm, t, dur: 0.6 },
      { who, do: 'look', target: { id: who, bone: 'head', off: [0.3, 0.08, 1] }, t: t + 0.2, dur: 0.5 },
      { who, do: 'express', mood: 'happy', t: t + 0.3, dur: dur - 0.6 });
    if (c.prop) out.push({ who: c.prop, do: 'attach', to: who, bone: 'lhand', anchor: 'center', mode: 'bone', rot: [90, 0, 0], t },
      { who: c.prop, do: 'detach', at: [0, -5000], t: t + 0.15 });
    out.push({ who: 'camera', do: 'selfie', target: who, t, dur, fov: c.fov, dist: c.dist });
    for (const at of [t + 1.7, t + Math.max(2, dur - 0.8)]) { out.push({ do: 'sound', id: 'camera-shutter', t: at, vol: 0.9 }); fx.push({ type: 'flash', t: at, dur: 0.16 }); }
    out.push({ who, do: 'reach', hand: 'l', target: car ? { id: car, wheel: 'l' } : null, t: end, dur: 0.6 }, { who, do: 'look', target: null, t: end, dur: 0.5 });
  }
  return { ...script, timeline: out, fx };
}

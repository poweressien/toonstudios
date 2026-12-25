// Compound actions: one line in the script becomes all the small commands a believable action needs.
// selfie: {"who":"a","do":"selfie","t":16,"dur":4,"prop":"phone"}  raise the phone, look into it, grin, two shutter
// flashes, and the camera becomes the phone. Afterwards the hand goes back (to the wheel when driving).
// gun: {"who":"a","do":"gun","t":0,"kind":"pistol"|"rifle","color":"#222","size":1}
// aim / shoot: {"who":"a","do":"shoot","t":2,"target":"b","shots":3,"gap":0.25,"kill":true}   reload, roll: {"who":"a","do":"reload"|"roll","t":4}
function expandGuns(script) {
  const tl = script.timeline || [];
  if (!tl.some((c) => /^(gun|aim|shoot|reload|roll|mocap)$/.test(c.do))) return script;
  const guns = {}, rolls = [], out = [], fx = [...(script.fx || [])];
  const at = (id) => ((script.cast || []).find((o) => o.id === id) || {}).at || [0, 0];
  const gun = (c) => guns[c.who] || (guns[c.who] = { who: c.who, t: c.t || 0, aims: [], shots: [], reloads: [] });
  for (const c of tl) {
    const t = c.t || 0;
    if (c.do === 'gun') Object.assign(gun(c), { t, kind: c.kind, color: c.color, size: c.size });
    else if (c.do === 'aim') gun(c).aims.push({ t, dur: c.dur || 2, target: c.target });
    else if (c.do === 'reload') { gun(c).reloads.push(t); gun(c).aims.push({ t, dur: 1.2 }); }
    else if (c.do === 'roll' || c.do === 'mocap') rolls.push({ who: c.who, t, dur: c.dur, clip: c.clip || 'Roll' });
    else if (c.do === 'shoot') {
      const g = gun(c), n = c.shots || 1, gap = c.gap || 0.25;
      g.aims.push({ t: Math.max(0, t - 0.3), dur: n * gap + 0.7, target: c.target });
      for (let i = 0; i < n; i++) { g.shots.push(t + i * gap); out.push({ do: 'sound', id: c.sound || 'gunshot', t: t + i * gap, vol: 1 }); }
      if (c.kill && c.target) { const a = at(c.who), b = at(c.target), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        out.push({ who: c.target, do: 'hit', t: t + (n - 1) * gap + 0.05, push: [(b[0] - a[0]) / d, (b[1] - a[1]) / d], force: c.force || 7, sound: false, recover: false });
        gun({ who: c.target, t: 0 }).dead = t + (n - 1) * gap + 0.05; }
    } else out.push(c);
  }
  return { ...script, timeline: out, fx, guns: Object.values(guns), rolls };
}
export function expandActions(input) {
  const script = expandGuns(input);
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

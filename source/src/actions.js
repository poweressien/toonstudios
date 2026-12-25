// Compound actions: one line in the script becomes all the small commands a believable action needs.
// selfie: {"who":"a","do":"selfie","t":16,"dur":4,"prop":"phone"}  raise the phone, look into it, grin, two shutter
// flashes, and the camera becomes the phone. Afterwards the hand goes back (to the wheel when driving).
// gun: {"who":"a","do":"gun","t":0,"kind":"pistol"|"rifle","color":"#222","size":1}
// aim / shoot: {"who":"a","do":"shoot","t":2,"target":"b","shots":3,"gap":0.25,"kill":true}   reload, roll: {"who":"a","do":"reload"|"roll","t":4}
function expandGuns(script) {
  const tl = script.timeline || [];
  if (!tl.some((c) => /^(gun|aim|shoot|reload|roll|mocap|cover)$/.test(c.do))) return script;
  const guns = {}, rolls = [], out = [], fx = [...(script.fx || [])];
  // where someone is at time t (cover moves them), for the direction of each bullet
  const at = (id, t = 0) => {
    const m = tl.filter((c) => c.who === id && c.do === 'cover' && c.move && (c.t || 0) <= t).pop();
    return m ? m.move : ((script.cast || []).find((o) => o.id === id) || {}).at || [0, 0];
  };
  const covers = [], reacts = [];
  const gun = (c) => guns[c.who] || (guns[c.who] = { who: c.who, t: c.t || 0, aims: [], shots: [], reloads: [] });
  for (const c of tl) {
    const t = c.t || 0;
    if (c.do === 'gun') Object.assign(gun(c), { t, kind: c.kind, color: c.color, size: c.size });
    else if (c.do === 'aim') gun(c).aims.push({ t, dur: c.dur || 2, target: c.target });
    else if (c.do === 'reload') { gun(c).reloads.push(t); gun(c).aims.push({ t, dur: 1.2 }); }
    else if (c.do === 'cover') {          // {"who":"a","do":"cover","t":2,"dur":5,"move":[x,z],"run":1}  dash there, then crouch
      const run = c.move ? c.run || 1 : 0;
      if (c.move) out.push({ who: c.who, do: 'run', to: c.move, t, dur: run });
      covers.push({ who: c.who, t: t + run * 0.85, end: t + (c.dur || 4) });
    }
    else if (c.do === 'roll' || c.do === 'mocap') rolls.push({ who: c.who, t, dur: c.dur, clip: c.clip || 'Roll' });
    else if (c.do === 'shoot') {
      const g = gun(c), n = c.shots || 1, gap = c.gap || 0.25;
      g.aims.push({ t: Math.max(0, t - 0.3), dur: n * gap + 0.7, target: c.target });
      const a = at(c.who, t), b = at(c.target, t), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dir = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
      for (let i = 0; i < n; i++) {
        const s = t + i * gap; g.shots.push(s); out.push({ do: 'sound', id: c.sound || 'gunshot', t: s, vol: 1 });
        out.push({ who: 'camera', do: 'shake', t: s, amount: c.kill ? 0.55 : 0.3, dur: 0.18 });
        if (c.miss) {                                               // passes beside the target and sparks behind him
          const side = i % 2 ? 1.1 : -1.1, p = [b[0] + dir[0] * 2.5 - dir[1] * side, 1.6 + (i % 3) * 0.5, b[1] + dir[1] * 2.5 + dir[0] * side];
          (g.misses = g.misses || []).push({ t: s, at: p });
          fx.push({ type: 'spark', t: s + 0.02, at: p, strength: 0.5 }, { type: 'dust', t: s + 0.02, at: [p[0], 0.2, p[2]], strength: 0.4, dur: 1 });
          reacts.push({ who: c.target, t: s + 0.03, kind: 'duck', dir });
        } else if (c.target && !c.kill) reacts.push({ who: c.target, t: s + 0.02, kind: 'hit', part: c.part || 'chest', dir });
      }
      if (c.kill && c.target) {
        out.push({ who: c.target, do: 'hit', t: t + (n - 1) * gap + 0.05, push: dir, part: c.part || 'chest', force: c.force || 4.5, lift: c.part === 'legs' ? 0 : 0.8, sound: false, recover: false });
        reacts.push({ who: c.target, t: t + (n - 1) * gap, kind: 'hit', part: c.part || 'chest', dir });
        gun({ who: c.target, t: 0 }).dead = t + (n - 1) * gap + 0.05; }
    } else out.push(c);
  }
  return { ...script, timeline: out, fx, guns: Object.values(guns), rolls, covers, reacts };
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

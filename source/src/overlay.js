// Captions (subtitles) drawn over the picture: project.captions = [{t, dur, text, pos:'bottom'|'top'}]
export const activeCaptions = (p, t) => (p.captions || []).filter((c) => t >= c.t && t < c.t + c.dur);
export function drawCaptions(ctx, W, H, p, t) {
  const caps = activeCaptions(p, t); if (!caps.length) return;
  const size = Math.round(H * 0.055); ctx.save();
  ctx.font = `700 ${size}px system-ui, "Segoe UI", Roboto, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, size * 0.22); ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
  const lines = { bottom: [], top: [] };
  for (const c of caps) {
    const arr = lines[c.pos === 'top' ? 'top' : 'bottom']; let cur = '';
    for (const w of c.text.split(/\s+/)) { const n = (cur + ' ' + w).trim(); if (ctx.measureText(n).width > W * 0.86 && cur) { arr.push(cur); cur = w; } else cur = n; }
    if (cur) arr.push(cur);
  }
  const lh = size * 1.2;
  lines.bottom.forEach((l, i) => { const y = H * 0.88 - (lines.bottom.length - 1 - i) * lh; ctx.strokeText(l, W / 2, y); ctx.fillText(l, W / 2, y); });
  lines.top.forEach((l, i) => { const y = H * 0.1 + i * lh; ctx.strokeText(l, W / 2, y); ctx.fillText(l, W / 2, y); });
  ctx.restore();
}

// Colour grade, vignette and letterbox bars drawn over the finished frame: project.look = { grade:'warm'|'cool'|'noir'|'film'|'teal', vignette:0..1, bars:0..0.2 }
export const hasLookFx = (p) => !!(p && (p.quality === 'cinema' || (p.look && (p.look.grade || p.look.vignette || p.look.bars || p.look.grain || p.look.glow))));
export function applyLook(ctx, W, H, p) {
  const cine = p && p.quality === 'cinema' && !p.style, l = (p && p.look) || (cine ? {} : null); if (!l) return;
  ctx.save();
  const glow = l.glow ?? (cine ? 0.08 : 0), grain = l.grain ?? (cine ? 0.03 : 0);
  if (glow > 0 && 'filter' in ctx) { ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.min(0.6, glow); ctx.filter = `blur(${Math.max(4, Math.round(W / 70))}px) brightness(1.15) contrast(1.25)`; ctx.drawImage(ctx.canvas, 0, 0); ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  const tint = { warm: ['rgba(255,150,60,0.16)', 'soft-light'], cool: ['rgba(60,120,255,0.16)', 'soft-light'], teal: ['rgba(20,120,140,0.20)', 'soft-light'], film: ['rgba(255,190,120,0.10)', 'soft-light'], noir: ['rgba(0,0,0,0.0)', 'source-over'] }[l.grade];
  if (l.grade === 'noir') { const im = ctx.getImageData(0, 0, W, H), d = im.data; for (let i = 0; i < d.length; i += 4) { const g = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, c = Math.max(0, Math.min(255, (g - 128) * 1.25 + 118)); d[i] = d[i + 1] = d[i + 2] = c; } ctx.putImageData(im, 0, 0); }
  else if (tint) { ctx.globalCompositeOperation = tint[1]; ctx.fillStyle = tint[0]; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }
  if (l.vignette) { const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.hypot(W, H) * 0.55); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${Math.min(0.9, l.vignette)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  if (grain > 0) { grainPattern(ctx, W, H, grain); }
  if (l.bars) { const b = Math.round(H * Math.min(0.2, l.bars)); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, b); ctx.fillRect(0, H - b, W, b); }
  ctx.restore();
}

let _noise = null;
function grainPattern(ctx, W, H, amt) {          // film grain: a noise tile drawn at a random offset every frame
  if (!_noise) { _noise = document.createElement('canvas'); _noise.width = _noise.height = 256; const g = _noise.getContext('2d'), im = g.createImageData(256, 256); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = Math.min(0.4, amt * 2);
  const ox = -Math.floor(Math.random() * 256), oy = -Math.floor(Math.random() * 256);
  for (let x = ox; x < W; x += 256) for (let y = oy; y < H; y += 256) ctx.drawImage(_noise, x, y);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

// Screen-space effects: project.fx entries {type:'speedlines'|'flash'|'impactframe'|'vignettepulse', t, dur}
export function drawScreenFx(ctx, W, H, p, t) {
  for (const f of p.fx || []) {
    const d = f.dur || (f.type === 'flash' ? 0.25 : 1.2), a = t - f.t; if (a < 0 || a > d) continue;
    const k = a / d;
    if (f.type === 'speedlines') {
      ctx.save(); const cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2, n = f.count || 70; ctx.fillStyle = `rgba(255,255,255,${(f.strength ?? 0.8) * Math.min(1, 4 * (1 - k))})`;
      const seed = Math.floor(a * 24);                                   // lines re-roll 24 times a second like hand-drawn smears
      let s = seed * 9301 + 49297; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
      for (let i = 0; i < n; i++) { const ang = rnd() * Math.PI * 2, r0 = R * (0.38 + rnd() * 0.4), w = 0.01 + rnd() * 0.018; ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0); ctx.lineTo(cx + Math.cos(ang - w) * R * 1.05, cy + Math.sin(ang - w) * R * 1.05); ctx.lineTo(cx + Math.cos(ang + w) * R * 1.05, cy + Math.sin(ang + w) * R * 1.05); ctx.fill(); }
      ctx.restore();
    } else if (f.type === 'flash') { ctx.save(); ctx.fillStyle = `rgba(255,255,255,${(f.strength ?? 0.9) * (1 - k)})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    else if (f.type === 'impactframe') { ctx.save(); ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = `rgba(255,255,255,${1 - k})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    else if (f.type === 'vignettepulse') { ctx.save(); const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.6); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(${f.color || '120,0,0'},${(f.strength ?? 0.7) * Math.sin(k * Math.PI)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }
}

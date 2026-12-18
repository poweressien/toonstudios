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
export const hasLookFx = (p) => !!(p && p.look && (p.look.grade || p.look.vignette || p.look.bars));
export function applyLook(ctx, W, H, p) {
  const l = p && p.look; if (!l) return;
  ctx.save();
  const tint = { warm: ['rgba(255,150,60,0.16)', 'soft-light'], cool: ['rgba(60,120,255,0.16)', 'soft-light'], teal: ['rgba(20,120,140,0.20)', 'soft-light'], film: ['rgba(255,190,120,0.10)', 'soft-light'], noir: ['rgba(0,0,0,0.0)', 'source-over'] }[l.grade];
  if (l.grade === 'noir') { const im = ctx.getImageData(0, 0, W, H), d = im.data; for (let i = 0; i < d.length; i += 4) { const g = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, c = Math.max(0, Math.min(255, (g - 128) * 1.25 + 118)); d[i] = d[i + 1] = d[i + 2] = c; } ctx.putImageData(im, 0, 0); }
  else if (tint) { ctx.globalCompositeOperation = tint[1]; ctx.fillStyle = tint[0]; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }
  if (l.vignette) { const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.hypot(W, H) * 0.55); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${Math.min(0.9, l.vignette)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  if (l.bars) { const b = Math.round(H * Math.min(0.2, l.bars)); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, b); ctx.fillRect(0, H - b, W, b); }
  ctx.restore();
}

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

import { keyTimes, EASE_NAMES } from './anim.js';
import { actionTime, screenTime } from './timewarp.js';

// Canvas dope-sheet: one row per object, diamonds at key times, draggable playhead.
export class Timeline {
  constructor(canvas, cb) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.cb = cb; // { seek(t), select(id), moveKeys(id,t0,t1), getState() }
    this.pxPerSec = 90;
    this.scroll = 0;
    this.labelW = 120;
    this.rowH = 24;
    this.drag = null;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const t = this.xToT(e.offsetX);
        this.pxPerSec = Math.min(400, Math.max(25, this.pxPerSec * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
        this.scroll = Math.max(0, t - (e.offsetX - this.labelW) / this.pxPerSec);
      } else this.scroll = Math.max(0, this.scroll + e.deltaY / this.pxPerSec * 0.6 + e.deltaX / this.pxPerSec);
      this.draw();
    }, { passive: false });
  }
  xToT(x) { return this.scroll + (x - this.labelW) / this.pxPerSec; }
  tToX(t) { return this.labelW + (t - this.scroll) * this.pxPerSec; }
  rows() {
    const s = this.cb.getState();
    return [{ id: 'camera', name: 'Camera' }, ...s.project.objects.map((o) => ({ id: o.id, name: o.name }))];
  }
  keyXs(id) { const p = this.cb.getState().project; return keyTimes(p, id).map((t) => ({ t, x: this.tToX(screenTime(p, t)) })); }   // t: action time (as stored), x: where it sits on the film's clock
  hit(x, y) {
    const rows = this.rows(), s = this.cb.getState();
    const ri = Math.floor((y - 26) / this.rowH);
    if (ri < 0 || ri >= rows.length) return null;
    const id = rows[ri].id;
    for (const k of this.keyXs(id)) if (Math.abs(k.x - x) < 6) return { id, t: k.t };
    return { id, t: null, row: true };
  }
  down(e) {
    this.c.setPointerCapture(e.pointerId);
    const x = e.offsetX, y = e.offsetY;
    if (y < 26 || x < this.labelW) {
      if (y >= 26) { const h = this.hit(this.labelW + 1, y); if (h) this.cb.select(h.id); }
      else { this.drag = { type: 'scrub' }; this.cb.seek(Math.max(0, this.xToT(x))); }
      return;
    }
    const h = this.hit(x, y);
    if (!h) return;
    this.cb.select(h.id);
    if (h.t != null) this.drag = { type: 'key', id: h.id, t0: h.t, t: h.t, moved: false, sx: x };
    else { this.drag = { type: 'scrub' }; this.cb.seek(Math.max(0, this.xToT(x))); }
  }
  move(e) {
    const d = this.drag;
    if (!d) return;
    if (d.type === 'scrub') this.cb.seek(Math.max(0, this.xToT(e.offsetX)));
    else if (d.type === 'key') {
      if (Math.abs(e.offsetX - d.sx) > 3) d.moved = true;
      if (d.moved) {
        const s = this.cb.getState();
        const q = 1 / s.project.fps;
        d.t = Math.max(0, Math.round(this.xToT(e.offsetX) / q) * q);
        this.cb.seek(d.t, true);
        this.draw();
      }
    }
  }
  up() {
    const d = this.drag;
    this.drag = null;
    if (d && d.type === 'key') {
      const p = this.cb.getState().project;
      if (d.moved && Math.abs(actionTime(p, d.t) - d.t0) > 1e-4) this.cb.moveKeys(d.id, d.t0, actionTime(p, d.t));
      else this.cb.seek(screenTime(p, d.t0));
    }
  }
  resize() {
    const r = this.c.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.c.width = Math.max(10, Math.floor(r.width * dpr));
    this.c.height = Math.max(10, Math.floor(r.height * dpr));
    this.dpr = dpr;
    this.draw();
  }
  draw() {
    const { ctx, c } = this;
    const s = this.cb.getState();
    if (!s) return;
    const dpr = this.dpr || 1, W = c.width / dpr, H = c.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.documentElement);
    const col = (n) => css.getPropertyValue(n).trim();
    ctx.fillStyle = col('--panel2'); ctx.fillRect(0, 0, W, H);
    const rows = this.rows();
    // ruler
    ctx.fillStyle = col('--panel'); ctx.fillRect(0, 0, W, 26);
    const fps = s.project.fps;
    let step = 1;
    for (const st of [0.25, 0.5, 1, 2, 5]) if (st * this.pxPerSec >= 56) { step = st; break; }
    ctx.font = '11px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    const t0 = Math.floor(this.scroll / step) * step;
    for (let t = t0; this.tToX(t) < W; t += step) {
      const x = this.tToX(t);
      if (x < this.labelW) continue;
      ctx.strokeStyle = col('--line'); ctx.beginPath(); ctx.moveTo(x, 18); ctx.lineTo(x, H); ctx.stroke();
      ctx.fillStyle = col('--muted'); ctx.fillText(t.toFixed(step < 1 ? 2 : 0) + 's', x + 4, 12);
    }
    // duration end
    const xe = this.tToX(s.project.duration);
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(Math.max(this.labelW, xe), 26, W, H);
    ctx.strokeStyle = col('--accent2'); ctx.beginPath(); ctx.moveTo(xe, 0); ctx.lineTo(xe, H); ctx.stroke();
    // rows
    rows.forEach((r, i) => {
      const y = 26 + i * this.rowH;
      const sel = s.selected === r.id;
      ctx.fillStyle = sel ? col('--sel') : i % 2 ? 'rgba(255,255,255,0.02)' : 'transparent';
      ctx.fillRect(0, y, W, this.rowH);
      ctx.strokeStyle = col('--line'); ctx.beginPath(); ctx.moveTo(0, y + this.rowH); ctx.lineTo(W, y + this.rowH); ctx.stroke();
      for (const { t, x } of this.keyXs(r.id)) {
        if (x < this.labelW - 4 || x > W + 4) continue;
        const dragging = this.drag && this.drag.type === 'key' && this.drag.moved && this.drag.id === r.id && Math.abs(this.drag.t0 - t) < 1e-4;
        const kx = dragging ? this.tToX(this.drag.t) : x;
        ctx.save(); ctx.translate(kx, y + this.rowH / 2); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = dragging ? col('--accent2') : r.id === 'camera' ? '#8ab4ff' : col('--accent');
        ctx.strokeStyle = '#0006'; ctx.fillRect(-4.5, -4.5, 9, 9); ctx.strokeRect(-4.5, -4.5, 9, 9);
        ctx.restore();
      }
      ctx.fillStyle = col('--panel'); ctx.fillRect(0, y, this.labelW, this.rowH - 1);
      ctx.fillStyle = sel ? col('--text') : col('--muted'); ctx.font = (sel ? '600 ' : '') + '12px system-ui, sans-serif';
      ctx.fillText(r.name.slice(0, 16), 10, y + this.rowH / 2);
    });
    ctx.fillStyle = col('--panel'); ctx.fillRect(0, 0, this.labelW, 26);
    ctx.fillStyle = col('--muted'); ctx.font = '11px system-ui, sans-serif'; ctx.fillText('Timeline', 8, 13);
    // playhead
    const px = this.tToX(s.t);
    if (px >= this.labelW) {
      ctx.strokeStyle = '#ff5470'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = '#ff5470'; ctx.beginPath(); ctx.moveTo(px - 6, 0); ctx.lineTo(px + 6, 0); ctx.lineTo(px, 10); ctx.fill();
    }
    // follow playhead during playback
    if (s.playing && (px > W - 30 || px < this.labelW)) this.scroll = Math.max(0, s.t - 1);
  }
}

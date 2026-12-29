// The neural voice must not block the page. A stand-in engine that burns CPU for 4 s per line replaces the
// real one (no model download needed); the page's own timer has to keep ticking while it "speaks".
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { launch, check, summary } from '../lib.mjs';
const real = path.resolve('../../site'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-'));
for (const f of fs.readdirSync(real)) if (f !== 'vendor') fs.symlinkSync(path.join(real, f), path.join(tmp, f));
fs.mkdirSync(path.join(tmp, 'vendor/kokoro'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'vendor/kokoro/kokoro.bundle.js'), `
export const env = { backends: { onnx: { wasm: {} } } };
export const KokoroTTS = { from_pretrained: async () => ({ generate: async (text) => {
  const end = performance.now() + 4000; while (performance.now() < end) {}
  return { audio: new Float32Array(24000).fill(0.01), sampling_rate: 24000 };
} }) };`);
const t = await launch({ site: tmp });
try {
  await t.eval(() => { window.__gap = 0; let last = performance.now(); setInterval(() => { const n = performance.now(); window.__gap = Math.max(window.__gap, n - last); last = n; }, 100); });
  await t.load({ name: 'voice', duration: 8, set: 'stage', cast: [{ id: 'a', avatar: 'female_adult_09', at: [0, 0], face: 0 }], timeline: [
    { who: 'a', do: 'say', t: 1, text: 'One line.', voice: 'kokoro' }, { who: 'a', do: 'say', t: 4, text: 'Another line.', voice: 'kokoro' }] }, 2000);
  await t.eval(() => { window.__gap = 0; });
  await new Promise((r) => setTimeout(r, 12000));
  const r = await t.eval(() => { const T = window.__toon.S || window.__toon; return { gap: window.__gap, dur: T.project.speech || null }; });
  check('both lines were spoken', JSON.stringify(r.dur).includes('Another line.'));
  check('page kept responding while speaking', r.gap < 1500, `longest stall ${Math.round(r.gap)} ms`);
  check('no page errors', !t.errors.length, t.errors.join(' | '));
} finally { await t.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
summary('voice_worker');

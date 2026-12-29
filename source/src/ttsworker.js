// The neural voice runs in a background worker: synthesis takes seconds per line, and on the page's own
// thread that froze the whole studio ("Page Unresponsive") while a film was being exported.
const CODE = `
let tts = null;
self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === 'load') {
      let mod = null, why = '';
      for (const url of m.urls) { try { mod = await import(url); break; } catch (e) { why = url + ': ' + e.message; } }
      if (!mod) { postMessage({ id: m.id, error: why, noCode: true }); return; }
      if (m.ortBase) {
        try {
          const r = await fetch(m.ortBase + 'ort-wasm-simd-threaded.jsep.wasm', { method: 'HEAD' });
          if (r.ok) { const env = mod.env || (await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/+esm')).env; env.backends.onnx.wasm.wasmPaths = m.ortBase; }
        } catch (e) { /* no local copy: the library default is used */ }
      }
      const progress_callback = (p) => { if (p && p.status === 'progress' && p.total) postMessage({ id: m.id, progress: { status: p.status, file: p.file, loaded: p.loaded, total: p.total } }); };
      for (let tries = 0; ; tries++) {
        const gpu = m.gpu && tries === 0;
        try { tts = await mod.KokoroTTS.from_pretrained(m.model, gpu ? { dtype: 'fp32', device: 'webgpu', progress_callback } : { dtype: 'q8', device: 'wasm', progress_callback }); break; }
        catch (e) { if (tries >= 2) throw e; postMessage({ id: m.id, retry: true }); await new Promise((r) => setTimeout(r, 2000 * (tries + 1))); }
      }
      postMessage({ id: m.id, ok: true });
    } else {
      const a = await tts.generate(m.text, m.opts);
      const audio = new Float32Array(a.audio);
      postMessage({ id: m.id, ok: true, audio, sampling_rate: a.sampling_rate }, [audio.buffer]);
    }
  } catch (e) { postMessage({ id: m.id, error: String((e && e.message) || e) }); }
};`;

// Returns an object with the same generate() as KokoroTTS. Rejects with .noWorker when a worker cannot be used here.
export function workerTTS({ urls, ortBase, gpu, model, onProgress, onRetry }) {
  let w;
  try { w = new Worker(URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' })), { type: 'module' }); }
  catch (e) { return Promise.reject(Object.assign(e, { noWorker: true })); }
  const pending = new Map(); let seq = 0, dead = null;
  w.onmessage = (ev) => {
    const d = ev.data, p = pending.get(d.id);
    if (!p) return;
    if (d.progress) return void onProgress(d.progress);
    if (d.retry) return void onRetry();
    pending.delete(d.id);
    if (d.error) p.rej(Object.assign(new Error(d.error), { noWorker: !!d.noCode })); else p.res(d);
  };
  w.onerror = (ev) => {
    dead = Object.assign(new Error('the voice worker stopped: ' + (ev.message || 'could not start')), { noWorker: true });
    for (const p of pending.values()) p.rej(dead);
    pending.clear();
  };
  const call = (msg) => new Promise((res, rej) => { if (dead) return rej(dead); const id = ++seq; pending.set(id, { res, rej }); w.postMessage({ ...msg, id }); });
  const api = { inWorker: true, generate: (text, opts) => call({ type: 'gen', text, opts }) };
  return call({ type: 'load', urls, ortBase, gpu, model }).then(() => api, (e) => { w.terminate(); throw e; });
}

import { ZipWriter } from './zip.js';
import { bake } from './tune.js';

import { Muxer, ArrayBufferTarget } from './vendor/mp4-muxer.mjs';

function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

export { save as saveBlob };
export const safeName = (s) => (s || 'cartoon').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'cartoon';

// quantize time to "on twos" (hold each drawing for 2 frames) for a hand-animated feel
export function frameTime(project, i) {
  const fps = project.fps;
  const j = project.twos ? i - (i % 2) : i;
  return j / fps;
}

const toBlob = (canvas, type = 'image/png', q) => new Promise((res) => canvas.toBlob(res, type, q));

export function exportStill(stage, project, t) {
  stage.render(project, t, { gizmos: false });
  return toBlob(stage.canvas).then((b) => save(b, `${safeName(project.name)}_still.png`));
}

export async function exportPNGSequence(stage, project, onProgress, signal) {
  const total = Math.round(project.duration * project.fps);
  const zip = new ZipWriter();
  const pad = String(total).length < 4 ? 4 : String(total).length;
  for (let i = 0; i < total; i++) {
    if (signal && signal.aborted) throw new Error('cancelled');
    stage.render(project, frameTime(project, i), { gizmos: false });
    const b = await toBlob(stage.canvas);
    zip.add(`frames/frame_${String(i).padStart(pad, '0')}.png`, new Uint8Array(await b.arrayBuffer()));
    onProgress && onProgress((i + 1) / total, `Frame ${i + 1}/${total}`);
    if (i % 4 === 3) await new Promise((r) => setTimeout(r));
  }
  const readme = `ToonStudio PNG sequence\nfps: ${project.fps}\nframes: ${total}\nsize: ${project.width}x${project.height}\n\nMake an MP4 with ffmpeg:\nffmpeg -framerate ${project.fps} -i frames/frame_%0${pad}d.png -c:v libx264 -pix_fmt yuv420p out.mp4\n`;
  zip.add('README.txt', new TextEncoder().encode(readme));
  save(zip.finish(), `${safeName(project.name)}_frames.zip`);
}

export function bestWebmType() {
  const list = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return list.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || null;
}

// Frame-accurate WebM: render each frame, then push it into a manually-requested capture track.
export async function exportWebM(stage, project, onProgress, signal, au = {}) {
  const type = bestWebmType();
  if (!type) throw new Error('This browser cannot record WebM. Use the PNG sequence export instead.');
  const total = Math.round(project.duration * project.fps);
  const stream = stage.canvas.captureStream(0);
  const track = stream.getVideoTracks()[0];
  // ---- audio track: either a rendered mix (buffer) or live tab-audio capture (needed for browser voices)
  let actx = null, src = null;
  if (au.tabStream) { for (const a of au.tabStream.getAudioTracks()) stream.addTrack(a); }
  else if (au.buffer) {
    actx = new (window.AudioContext || window.webkitAudioContext)(); const dest = actx.createMediaStreamDestination();
    src = actx.createBufferSource(); src.buffer = au.buffer; src.connect(dest); for (const a of dest.stream.getAudioTracks()) stream.addTrack(a);
  }
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.round(project.width * project.height * project.fps * 0.35) });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  rec.start();
  if (src) src.start();
  if (au.live) au.live();
  const t0 = performance.now();
  for (let i = 0; i < total; i++) {
    if (signal && signal.aborted) { rec.stop(); throw new Error('cancelled'); }
    stage.render(project, frameTime(project, i), { gizmos: false });
    track.requestFrame && track.requestFrame();
    const target = t0 + ((i + 1) * 1000) / project.fps;
    // pace real time to the video clock so duration/fps are correct in the file
    while (performance.now() < target) await new Promise((r) => setTimeout(r, 2));
    onProgress && onProgress((i + 1) / total, `Recording ${i + 1}/${total}`);
  }
  await new Promise((r) => setTimeout(r, 120));
  rec.stop();
  await done;
  if (au.tabStream) au.tabStream.getTracks().forEach((t) => t.stop());
  if (actx) actx.close();
  save(new Blob(chunks, { type: 'video/webm' }), `${safeName(project.name)}.webm`);
}


// ---- MP4 (H.264/AAC) rendered offline with WebCodecs: exact timing, plays everywhere, tab can stay in the background.
export const mp4Supported = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
// Constant-quality first (bits go only where the picture needs them), capped variable bitrate as the fallback.
async function pickVideo(width, height, framerate) {
  const list = [['avc1.640033', 'avc'], ['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42001f', 'avc'], ['vp09.00.31.08', 'vp9']];
  const capped = Math.round(Math.max(9e5, width * height * framerate * 0.055));
  for (const [codec, mux] of list) {
    for (const config of [{ codec, width, height, framerate, bitrateMode: 'quantizer' }, { codec, width, height, framerate, bitrateMode: 'variable', bitrate: capped }]) {
      try {
        const r = await VideoEncoder.isConfigSupported(config);
        if (r.supported && r.config.bitrateMode === config.bitrateMode) return { config, mux, quantizer: config.bitrateMode === 'quantizer' };
      } catch (e) { /* try next */ }
    }
  }
  throw new Error('This browser cannot encode video. Use a recent Chrome or Edge, or the WebM / PNG export.');
}
async function pickAudio(sampleRate) {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
    const config = { codec, sampleRate, numberOfChannels: 2, bitrate: 96000 };
    try { if ((await AudioEncoder.isConfigSupported(config)).supported) return { config, mux }; } catch (e) { /* try next */ }
  }
  return null;
}
// frames: optional {total, draw(i)} to render something other than project (used for multi-scene films)
export async function exportMP4(stage, project, onProgress, signal, au = {}, film = null) {
  if (!mp4Supported()) throw new Error('MP4 export needs WebCodecs (recent Chrome or Edge). Use WebM or PNG instead.');
  const total = film ? film.total : Math.round(project.duration * project.fps);
  const w = project.width - (project.width % 2), h = project.height - (project.height % 2);
  const fps = project.fps;
  const video = await pickVideo(w, h, fps);
  const q = project.exportQ || (video.mux === 'vp9' ? 33 : 26);          // lower = sharper and bigger
  const buf = au.buffer || null;
  const audio = buf ? await pickAudio(buf.sampleRate) : null;
  const muxer = new Muxer({
    target: new ArrayBufferTarget(), fastStart: 'in-memory', firstTimestampBehavior: 'offset',
    video: { codec: video.mux, width: w, height: h, frameRate: fps },
    ...(audio ? { audio: { codec: audio.mux, numberOfChannels: 2, sampleRate: buf.sampleRate } } : {}),
  });
  let failure = null;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { failure = e; } });
  venc.configure(video.config);
  const aenc = audio ? new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { failure = e; } }) : null;
  if (aenc) aenc.configure(audio.config);
  try {
    for (let i = 0; i < total; i++) {
      if (signal && signal.aborted) throw new Error('cancelled');
      if (failure) throw failure;
      const src = film ? await film.draw(i) : null; if (!film) stage.render(project, frameTime(project, i), { gizmos: false });
      const vf = new VideoFrame(src || stage.canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      venc.encode(vf, { keyFrame: i % (fps * 5) === 0, ...(video.quantizer ? { [video.mux]: { quantizer: q } } : {}) }); vf.close();
      while (venc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 4));
      if (i % 4 === 0) { onProgress && onProgress((i + 1) / total, `Rendering ${i + 1}/${total}`); await new Promise((r) => setTimeout(r)); }
    }
    if (aenc) {
      const sr = buf.sampleRate, n = Math.min(buf.length, Math.round((total / fps) * sr));
      const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
      for (let p = 0; p < n; p += sr) {
        const c = Math.min(sr, n - p), data = new Float32Array(c * 2);
        data.set(L.subarray(p, p + c), 0); data.set(R.subarray(p, p + c), c);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: c, numberOfChannels: 2, timestamp: Math.round((p / sr) * 1e6), data });
        aenc.encode(ad); ad.close();
      }
      await aenc.flush();
    }
    await venc.flush();
    if (failure) throw failure;
  } finally { if (venc.state !== 'closed') venc.close(); if (aenc && aenc.state !== 'closed') aenc.close(); }
  muxer.finalize();
  save(new Blob([muxer.target.buffer], { type: 'video/mp4' }), `${safeName(project.name)}.mp4`);
  return { audio: audio ? audio.mux : null, silent: !audio && !!buf, bytes: muxer.target.buffer.byteLength, mode: video.quantizer ? 'constant quality' : 'capped bitrate' };
}

export function saveFilm(scenes, idx, source) {
  const clean = scenes.map((p) => { const c = { ...bake(p) }; delete c.warnings; return c; });
  save(new Blob([JSON.stringify({ format: 'toonfilm', idx, scenes: clean, ...(source ? { source } : {}) }, null, 1)], { type: 'application/json' }), `${safeName(scenes[0].name)}_film.toon.json`);
}

export function saveProject(project) {
  const clean = { ...bake(project) };
  delete clean.warnings;
  save(new Blob([JSON.stringify(clean, null, 1)], { type: 'application/json' }), `${safeName(project.name)}.toon.json`);
}

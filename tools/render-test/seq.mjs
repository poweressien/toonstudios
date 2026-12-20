// usage: node seq.mjs <film.json> <out-dir> <t0> <t1> <fps> [sceneIndex] [width]
// Renders a frame SEQUENCE (not just stills) so motion can be inspected. Uses system Chrome if CHROME is set.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const ROOT = process.env.SITE || path.resolve('../../site');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.hdr': 'application/octet-stream' };
const PORT = 8100 + Math.floor(Math.random() * 500);
const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' }); r.end(d); } }); }).listen(PORT);
const [,, film, outDir, t0s, t1s, fpss, sceneIdx = '0'] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=900,1100'], defaultViewport: { width: 900, height: 1100 } });
const page = await browser.newPage();
page.on('console', (m) => { const t = m.text(); if (/error|warn|fail/i.test(t)) console.log('[page]', t.slice(0, 200)); });
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));
await page.goto(`http://localhost:${PORT}/ToonStudio.html`, { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => window.__toon && (window.__toon.S || window.__toon).test, { timeout: 30000 });
await new Promise((r) => setTimeout(r, 4000));
const script = JSON.parse(fs.readFileSync(film, 'utf8'));
const res = await page.evaluate(async (script, si) => {
  const W = window.__toon, T = W.S || W; T.stage = T.stage || W.stage; const r = await T.test.liveLoad(script, 20000);
  if (si > 0 && T.scenes[si]) { T.sceneIdx = si; T.project = T.scenes[si]; T.stage.rebuild(T.project); }
  await new Promise((r) => setTimeout(r, 6000));
  return { warnings: [...(r.warnings || []), ...(T.stage.warnings || [])], scenes: T.scenes.map((s) => s.name + ':' + s.duration) };
}, script, +sceneIdx);
console.log(JSON.stringify(res));
const t0 = +t0s, t1 = +t1s, fps = +fpss; let n = 0;
for (let t = t0; t <= t1 + 1e-6; t += 1 / fps) {
  const b64 = await page.evaluate((t) => { const T = window.__toon.S || window.__toon; return T.test.shot(t, 540); }, t);
  fs.writeFileSync(path.join(outDir, `f${String(n++).padStart(4, '0')}.png`), Buffer.from(b64, 'base64'));
}
console.log('frames', n);
await browser.close(); srv.close();

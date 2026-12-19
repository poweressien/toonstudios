// usage: node shot.mjs <film.json> <out-prefix> <t1,t2,...> [sceneIndex]
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const ROOT = process.env.SITE || '/home/claude/toonstudios/site';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' }); r.end(d); } }); }).listen(8099);
const [,, film, prefix, times, sceneIdx = '0'] = process.argv;
const exe = await chromium.executablePath();
const browser = await puppeteer.launch({ executablePath: exe, headless: 'shell', args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,900'], defaultViewport: { width: 1280, height: 900 } });
const page = await browser.newPage();
page.on('console', (m) => { const t = m.text(); if (/error|warn|fail/i.test(t)) console.log('[page]', t.slice(0, 200)); });
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));
await page.goto('http://localhost:8099/ToonStudio.html', { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => window.__toon && (window.__toon.S || window.__toon).test, { timeout: 30000 });
await page.waitForFunction(() => document.body.innerText.includes('people') || true, { timeout: 5000 });
await new Promise((r) => setTimeout(r, 4000));                    // let the kit load itself
const script = JSON.parse(fs.readFileSync(film, 'utf8'));
const res = await page.evaluate(async (script, si) => {
  const W = window.__toon, T = W.S || W; T.stage = T.stage || W.stage; const r = await T.test.liveLoad(script, 20000);
  if (si > 0 && T.scenes[si]) { T.sceneIdx = si; T.project = T.scenes[si]; T.stage.rebuild(T.project); }
  await new Promise((r) => setTimeout(r, 6000));                  // models / repaint
  return { warnings: [...(r.warnings || []), ...(T.stage.warnings || [])], scenes: T.scenes.map((s) => s.name + ':' + s.duration) };
}, script, +sceneIdx);
console.log(JSON.stringify(res));
for (const t of times.split(',').map(Number)) {
  await page.evaluate((t) => { const T = window.__toon.S || window.__toon; T.test.seek(t); T.test.frame(); }, t);
  await new Promise((r) => setTimeout(r, 700));
  const el = await page.$('#view'); await el.screenshot({ path: `${prefix}_${String(t).replace('.', '_')}.png` });
  console.log('shot', t);
}
await browser.close(); srv.close();

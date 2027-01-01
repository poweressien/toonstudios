// Shared headless harness for ToonStudio tests. Serves site/, launches bundled Chromium (software GL), exposes helpers.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
export async function launch({ site = process.env.SITE || path.resolve('../../site'), port = 8099 + Math.floor(Math.random() * 500) } = {}) {
  const srv = http.createServer((q, r) => { let f = path.join(site, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' }); r.end(d); } }); }).listen(port);
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), headless: 'shell', args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,900'], defaultViewport: { width: 1280, height: 900 } });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => { window.__noAutoCheck = true; });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`http://localhost:${port}/ToonStudio.html`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__toon && (window.__toon.S || window.__toon).test, { timeout: 30000 });
  await new Promise((r) => setTimeout(r, 4000));
  const api = {
    page, errors,
    async load(script, settleMs = 6000) {
      const res = await page.evaluate(async (script) => { const W = window.__toon, T = W.S || W; T.stage = T.stage || W.stage; const r = await T.test.liveLoad(script, 20000); return { warnings: [...(r.warnings || []), ...(T.stage.warnings || [])] }; }, script);
      await new Promise((r) => setTimeout(r, settleMs)); return res;
    },
    async scene(i) { await page.evaluate((si) => { const T = (window.__toon.S || window.__toon); T.stage = T.stage || window.__toon.stage; T.sceneIdx = si; T.project = T.scenes[si]; T.stage.rebuild(T.project); }, i); await new Promise((r) => setTimeout(r, 4000)); },
    async seek(t) { await page.evaluate((t) => { const T = window.__toon.S || window.__toon; T.test.seek(t); T.test.frame(); }, t); await new Promise((r) => setTimeout(r, 500)); },
    async eval(fn, ...a) { return page.evaluate(fn, ...a); },
    async shot(file) { const el = await page.$('canvas'); await el.screenshot({ path: file }); return file; },
    async close() { await browser.close(); srv.close(); },
  };
  return api;
}
// tiny assert/test runner
let pass = 0, fail = 0; const failures = [];
export function check(name, ok, detail = '') { if (ok) { pass++; console.log('  PASS', name); } else { fail++; failures.push(name); console.log('  FAIL', name, detail); } }
export function summary(suite) { console.log(`\n${suite}: ${pass} passed, ${fail} failed`); if (fail) { console.log('Failures:', failures.join('; ')); process.exitCode = 1; } }

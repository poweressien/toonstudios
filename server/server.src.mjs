// ToonStudio Live: an MCP server (stdio, for Claude) with a built-in relay (WebSocket, for the ToonStudio page).
//   Claude  --MCP/stdio-->  this process  --WebSocket (127.0.0.1)-->  ToonStudio.html in your browser
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocketServer } from 'ws';
import { z } from 'zod';

const PORT = +(process.env.TOONSTUDIO_PORT || 8787);
const TOKEN = process.env.TOONSTUDIO_TOKEN || '';
const log = (...a) => process.stderr.write('[toonstudio] ' + a.join(' ') + '\n');

// ------------------------------------------------------------------ relay (browser side)
let app = null;                       // the connected ToonStudio page
let seq = 0; const waiting = new Map();
let scene = { name: 'Live scene', set: 'stage', fps: 24, width: 1280, height: 720, cast: [], props: [], audio: [], timeline: [], camera: [] };
let lastBuild = null;

const SECRET = process.env.TOONSTUDIO_SECRET || '';
const CLOUD = process.argv.includes('--http') || !!SECRET;      // cloud mode: remote MCP over HTTPS + relay on one web port
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const EXTRA_ORIGINS = (process.env.TOONSTUDIO_ALLOWED_ORIGINS || '').split(',').map((x) => x.trim().replace(/\/$/, '')).filter(Boolean);
const wss = new WebSocketServer({ noServer: true });
const where = CLOUD ? 'the Live link button (use your cloud address and secret key)' : `the "Live link" button (relay port ${PORT})`;
wss.on('connection', (ws, req) => {
  if (!CLOUD && TOKEN && new URL(req.url, 'http://x').searchParams.get('token') !== TOKEN) { ws.close(4001, 'bad token'); return; }
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  if (app && app.readyState === 1) app.close(4000, 'replaced by a newer page');
  app = ws; log('ToonStudio page connected');
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw.toString()); } catch { return; }
    if (m.id && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); clearTimeout(w.t); m.error ? w.rej(new Error(m.error)) : w.res(m.result); }
  });
  ws.on('close', () => { if (app === ws) { app = null; log('ToonStudio page disconnected'); } });
  ws.send(JSON.stringify({ hello: true, port: PORT }));
});
function ask(cmd, args = {}, ms = 60000) {
  return new Promise((res, rej) => {
    if (!app || app.readyState !== 1) return rej(new Error(`ToonStudio is not connected. Ask the user to open ToonStudio, press ${where} and keep that tab open.`));
    const id = ++seq; const t = setTimeout(() => { waiting.delete(id); rej(new Error(`ToonStudio did not answer "${cmd}" within ${ms / 1000}s (is the tab hidden or busy?)`)); }, ms);
    waiting.set(id, { res, rej, t }); app.send(JSON.stringify({ id, cmd, ...args }));
  });
}

// ------------------------------------------------------------------ scene document helpers
const arr = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
function patch(a) {
  const root = scene;
  if (Array.isArray(root.scenes)) { const i = Math.max(0, Math.min(root.scenes.length - 1, a.scene_index || 0)); scene = root.scenes[i]; try { return patch2(a, root); } finally { scene = root; } }
  return patch2(a, root);
}
function patch2(a) {
  const s = scene;
  if (a.reset) scene = { name: 'Live scene', set: 'stage', fps: 24, width: 1280, height: 720, cast: [], props: [], audio: [], timeline: [], camera: [] };
  Object.assign(scene, a.set || {});
  if (a.clear_timeline) { scene.timeline = []; scene.camera = []; }
  for (const id of arr(a.remove_ids)) {
    scene.cast = scene.cast.filter((c) => c.id !== id); scene.props = scene.props.filter((c) => c.id !== id);
    scene.timeline = scene.timeline.filter((c) => c.who !== id);
  }
  for (const c of arr(a.add_cast)) { scene.cast = scene.cast.filter((x) => x.id !== c.id); scene.cast.push(c); }
  for (const c of arr(a.add_props)) { scene.props = scene.props.filter((x) => x.id !== c.id); scene.props.push(c); }
  scene.audio.push(...arr(a.add_audio)); scene.timeline.push(...arr(a.add_timeline)); scene.camera.push(...arr(a.add_camera));
  void s;
}
const text = (t) => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 1) }] });
const fail = (e) => ({ isError: true, content: [{ type: 'text', text: e.message || String(e) }] });
async function build() {
  lastBuild = await ask('load', { script: scene }, 120000);
  return lastBuild;
}
const summary = (b) => `Built "${b.name}": ${b.duration.toFixed(1)} s, ${b.objects.map((o) => o.id).join(', ')}.` + (b.warnings.length ? `\nWARNINGS (fix these):\n- ${b.warnings.join('\n- ')}` : '\nNo warnings.');

// ------------------------------------------------------------------ MCP server (Claude side)
function makeServer() {
const server = new McpServer({ name: 'toonstudio', version: '1.0.0' }, {
  instructions: `ToonStudio is the user's 3D animation tool (realistic people with motion capture, wardrobe, voices, props, sound). You drive it live.
Workflow: 1) toonstudio_status (is the page connected?). 2) toonstudio_brief once, to learn the scene format and every id you may use. 3) toonstudio_set_scene with a full scene, or toonstudio_patch_scene to change it. 4) toonstudio_screenshot at several times to LOOK at the result and fix problems (framing, overlapping people, props). 5) When it looks right, toonstudio_export (WebM records in real time in the user's browser; the user may have to click once in the tab). Scenes are short: 10-30 s. Always check screenshots before telling the user it is done.`,
});
const J = z.record(z.any());
const tool = (name, desc, shape, fn) => server.tool(name, desc, shape, async (a) => { try { return await fn(a); } catch (e) { return fail(e); } });

tool('toonstudio_status', 'Is the ToonStudio page connected, and what is loaded (kit, project name, duration)?', {}, async () => {
  if (!app) return text(`NOT CONNECTED. Ask the user to open ToonStudio.html, load the asset kit, press the "Live link" button (top bar) and keep the tab open.${CLOUD ? ' (Cloud relay: the page must use this server\'s address and the secret key.)' : ' Relay is listening on 127.0.0.1:' + PORT + '.'}`);
  return text(await ask('state', {}, 15000));
});
tool('toonstudio_brief', 'Get the full instructions: scene JSON format, every person/clip/prop/sound/fabric id, camera tips. Read this before writing a scene.', {}, async () => text((await ask('brief', {}, 20000)).text));
tool('toonstudio_catalog', 'Search the asset kit. kind: people | clips | props | sfx | music. Optional text filter on id/appearance.', { kind: z.enum(['people', 'clips', 'props', 'sfx', 'music']), filter: z.string().optional() }, async (a) => text(await ask('catalog', a, 20000)));
tool('toonstudio_set_scene', 'Replace the whole scene with a Scene Script (JSON object as in the brief) and build it. Returns duration and warnings.', { script: J }, async ({ script }) => {
  scene = { cast: [], props: [], audio: [], timeline: [], camera: [], ...script }; return text(summary(await build()));
});
tool('toonstudio_patch_scene', 'Change the current scene without resending it, then rebuild. Add or replace cast/props (by id), append timeline commands, audio, camera moves; remove ids; change settings (name, set, fps, width, height). reset:true starts empty.', {
  set: J.optional(), add_cast: z.array(J).optional(), add_props: z.array(J).optional(), add_audio: z.array(J).optional(), add_timeline: z.array(J).optional(), add_camera: z.array(J).optional(), scene_index: z.number().optional(),
  remove_ids: z.array(z.string()).optional(), clear_timeline: z.boolean().optional(), reset: z.boolean().optional(),
}, async (a) => { patch(a); return text(summary(await build())); });
tool('toonstudio_scenes', 'Films: list or change the scenes of the film open in ToonStudio. action: list | select | add | duplicate | remove (index = scene number from 0). A film is built with toonstudio_set_scene using {"scenes":[...]}; patch_scene then takes scene_index.', { action: z.enum(['list', 'select', 'add', 'duplicate', 'remove']), index: z.number().optional() }, async (a) => text(await ask('scenes', a, 60000)));
tool('toonstudio_get_scene', 'Return the current Scene Script as the relay holds it.', {}, async () => text(scene));
tool('toonstudio_screenshot', 'Render the scene at one or more times (seconds) and return the pictures. Use this to check framing, wardrobe, props and timing. Default width 960.', { times: z.array(z.number()).min(1).max(6), width: z.number().optional() }, async ({ times, width }) => {
  const content = [];
  for (const t of times) { const r = await ask('shot', { t, width: width || 960 }, 60000); content.push({ type: 'text', text: `t = ${t}s` }, { type: 'image', data: r.data, mimeType: r.mime }); }
  return { content };
});
tool('toonstudio_control', 'Playback in the page: action play | pause | seek (with t seconds).', { action: z.enum(['play', 'pause', 'seek']), t: z.number().optional() }, async (a) => text(await ask('control', a, 15000)));
tool('toonstudio_export', 'Start an export in the page. kind: mp4 (best: rendered frame by frame, exact timing, with sound, works with the tab in the background), webm (real-time recording with sound; keep the tab visible; Chrome may ask the user to share tab audio if the scene uses browser voices), png (PNG sequence zip + audio wav), still (current frame). The file lands in the user\'s downloads. Returns when finished.', { kind: z.enum(['mp4', 'webm', 'png', 'still']) }, async ({ kind }) => text(await ask('export', { kind }, 30 * 60000)));

return server;
}

// ------------------------------------------------------------------ transports
if (!CLOUD) {
  const { createServer } = await import('node:http');
  const http = createServer((q, r) => { r.writeHead(426); r.end('ToonStudio relay'); });
  http.on('upgrade', (req, sock, head) => {
    const o = req.headers.origin;
    if (o && o !== 'null' && !LOCAL_ORIGIN.test(o)) { sock.destroy(); return; }
    wss.handleUpgrade(req, sock, head, (ws) => wss.emit('connection', ws, req));
  });
  http.on('error', (e) => log('relay error: ' + e.message + (e.code === 'EADDRINUSE' ? ` (port ${PORT} is busy: another Claude session is probably running ToonStudio Live; set TOONSTUDIO_PORT to use a different one)` : '')));
  http.listen(PORT, '127.0.0.1');
  await makeServer().connect(new StdioServerTransport());
  log(`ready. Relay on ws://127.0.0.1:${PORT}`);
} else {
  if (SECRET.length < 12) { log('TOONSTUDIO_SECRET must be set to a random string of at least 12 characters.'); process.exit(1); }
  const { createServer } = await import('node:http');
  const { StreamableHTTPServerTransport } = await import('@modelcontextprotocol/sdk/server/streamableHttp.js');
  const fs = await import('node:fs'), path = await import('node:path'), { timingSafeEqual } = await import('node:crypto');
  const ROOT = path.resolve(process.env.TOONSTUDIO_PUBLIC || (fs.existsSync('site') ? 'site' : 'public'));
  const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
  const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.css': 'text/css' };
  const body = (q) => new Promise((res, rej) => { let n = 0; const c = []; q.on('data', (d) => { n += d.length; if (n > 4e6) { rej(new Error('too big')); q.destroy(); } else c.push(d); }); q.on('end', () => { try { res(c.length ? JSON.parse(Buffer.concat(c).toString()) : undefined); } catch (e) { rej(e); } }); });
  const http = createServer(async (q, r) => {
    try {
      const u = new URL(q.url, 'http://x');
      if (u.pathname === '/healthz') { r.writeHead(200); r.end('ok'); return; }
      if (u.pathname.startsWith('/mcp')) {                                  // /mcp/<SECRET>  (the secret is part of the connector address)
        const key = decodeURIComponent(u.pathname.slice(5));
        if (!same(key, SECRET)) { r.writeHead(404); r.end('not found'); return; }
        if (q.method !== 'POST') { r.writeHead(405, { Allow: 'POST' }); r.end(); return; }
        const t = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
        const srv = makeServer(); r.on('close', () => { t.close(); srv.close(); });
        await srv.connect(t); await t.handleRequest(q, r, await body(q)); return;
      }
      if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405); r.end(); return; }
      let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'ToonStudio.html'; if (p === '/') p = '/ToonStudio.html';
      const f = path.resolve(ROOT, '.' + p);
      if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404, { 'content-type': 'text/plain' }); r.end(fs.existsSync(ROOT) ? 'not found' : 'ToonStudio relay is running. (No site files here: put ToonStudio.html and the kit in the public folder, or host the site on GitHub Pages.)'); return; }
      const st = fs.statSync(f);
      r.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'public, max-age=300' });
      if (q.method === 'HEAD') r.end(); else fs.createReadStream(f).pipe(r);
    } catch (e) { log('http error: ' + e.message); if (!r.headersSent) r.writeHead(500); r.end('error'); }
  });
  http.on('upgrade', (req, sock, head) => {
    const u = new URL(req.url, 'http://x'); const o = (req.headers.origin || '').replace(/\/$/, '');
    const okOrigin = !o || o === 'null' || LOCAL_ORIGIN.test(o) || EXTRA_ORIGINS.includes(o) || o === 'https://' + req.headers.host || o === 'http://' + req.headers.host;
    if (u.pathname !== '/relay' || !same(u.searchParams.get('key') || '', SECRET) || !okOrigin) { sock.write('HTTP/1.1 403 Forbidden\r\n\r\n'); sock.destroy(); return; }
    wss.handleUpgrade(req, sock, head, (ws) => wss.emit('connection', ws, req));
  });
  setInterval(() => wss.clients.forEach((c) => { if (c.isAlive === false) return c.terminate(); c.isAlive = false; c.ping(); }), 25000);
  http.listen(+(process.env.PORT || PORT), '0.0.0.0', () => log(`cloud mode ready on port ${process.env.PORT || PORT}. MCP address: /mcp/<secret>, relay: /relay?key=<secret>, site files: ${ROOT}`));
}

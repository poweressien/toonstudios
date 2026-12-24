// ToonStudio Live: an MCP server (stdio, for Claude) with a built-in relay (WebSocket, for the ToonStudio page).
//   Claude  --MCP/stdio-->  this process  --WebSocket (127.0.0.1)-->  ToonStudio.html in your browser
import { synth, listVoices } from '../source/src/eleven.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocketServer } from 'ws';
import { z } from 'zod';

const PORT = +(process.env.TOONSTUDIO_PORT || 8787);
const TOKEN = process.env.TOONSTUDIO_TOKEN || '';
const log = (...a) => process.stderr.write('[toonstudio] ' + a.join(' ') + '\n');

// ------------------------------------------------------------------ relay (browser side)
let app = null;                       // the connected ToonStudio page
let seenAt = 0, connectedAt = 0, lastSync = null, lastJob = null;     // when the page was last seen, what it said about itself, the newest export job
const STARTED = Date.now();
let seq = 0; const waiting = new Map();
let scene = { name: 'Live scene', set: 'stage', fps: 24, width: 1280, height: 720, cast: [], props: [], audio: [], timeline: [], camera: [] };   // (see blankScene)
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
  const page = new URL(req.url || '/', 'http://x').searchParams.get('page') || '';
  if (app && app.readyState === 1) { if (page && app.page === page) app.close(1000, 'same page reconnected'); else app.close(4000, 'replaced by a newer page'); }
  app = ws; ws.page = page; log('ToonStudio page connected');
  connectedAt = seenAt = Date.now();
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw.toString()); } catch { return; }
    seenAt = Date.now();
    if (m.event === 'ping') { try { ws.send('{"pong":1}'); } catch (e) { /* closed */ } return; }
    if (m.id && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); clearTimeout(w.t); m.error ? w.rej(new Error(m.error)) : w.res(m.result); return; }
    if (m.event === 'export') lastJob = m.job;                                   // progress of the export job, pushed by the page about once a second
    else if (m.event === 'sync') {                                              // the page says what film it holds (also after this server restarted)
      lastSync = m; if (m.export && m.export.state !== 'none') lastJob = m.export;
      if (m.script && isBlank(scene)) { scene = m.script; log('restored the film from the page: ' + (m.name || '')); }
    }
  });
  ws.on('close', () => { if (app === ws) { app = null; log('ToonStudio page disconnected'); } });
  ws.send(JSON.stringify({ hello: true, port: PORT }));
});
async function ask(cmd, args = {}, ms = 60000) {
  // a dropped link usually comes back within seconds: wait for it instead of failing the whole step
  for (let i = 0; i < 40 && (!app || app.readyState !== 1) && seenAt && Date.now() - seenAt < 120000; i++) await new Promise((r) => setTimeout(r, 500));
  return new Promise((res, rej) => {
    if (!app || app.readyState !== 1) return rej(new Error(`ToonStudio is not connected. Ask the user to open ToonStudio, press ${where} and keep that tab open.`));
    const id = ++seq; const t = setTimeout(() => { waiting.delete(id); rej(new Error(`ToonStudio did not answer "${cmd}" within ${ms / 1000}s (is the tab hidden or busy?)`)); }, ms);
    waiting.set(id, { res, rej, t }); app.send(JSON.stringify({ id, cmd, ...args }));
  });
}

// ------------------------------------------------------------------ scene document helpers
const arr = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const blankScene = () => ({ name: 'Live scene', set: 'stage', fps: 24, width: 1280, height: 720, cast: [], props: [], audio: [], timeline: [], camera: [] });
const isBlank = (s) => !s || (!(Array.isArray(s.scenes) && s.scenes.length) && !(s.cast && s.cast.length) && !(s.props && s.props.length) && !(s.timeline && s.timeline.length));
// the page is the source of truth for what is loaded: before changing a film, take its current script (falls back to our copy)
async function adoptPageScript() {
  if (!app || app.readyState !== 1) return;
  try { const g = await ask('get_script', {}, 15000); noScript = !!g && !g.script;
    if (g && g.script) { scene = g.script; pageEdited = !!g.edited; } } catch (e) { /* older page or busy: use our copy */ }
}
let noScript = false;
let pageEdited = false;
function patch(a) {
  const root = scene;
  const multi = Array.isArray(root.scenes) && root.scenes.length > 0;
  const i = multi ? Math.max(0, Math.min(root.scenes.length - 1, a.scene_index || 0)) : 0;
  patchOne(multi ? root.scenes[i] : root, a);
}
function patchOne(sc, a) {                       // changes the scene object IN PLACE (a "reset" used to be silently dropped for films)
  if (a.reset) { const keep = { name: sc.name, set: sc.set, fps: sc.fps, width: sc.width, height: sc.height }; for (const k of Object.keys(sc)) delete sc[k]; Object.assign(sc, blankScene(), keep); }
  for (const k of ['cast', 'props', 'audio', 'timeline', 'camera']) if (!Array.isArray(sc[k])) sc[k] = [];
  Object.assign(sc, a.set || {});
  if (a.clear_timeline) { sc.timeline = []; sc.camera = []; }
  for (const id of arr(a.remove_ids)) {
    sc.cast = sc.cast.filter((c) => c.id !== id); sc.props = sc.props.filter((c) => c.id !== id);
    sc.timeline = sc.timeline.filter((c) => c.who !== id);
  }
  for (const c of arr(a.add_cast)) { sc.cast = sc.cast.filter((x) => x.id !== c.id); sc.cast.push(c); }
  for (const c of arr(a.add_props)) { sc.props = sc.props.filter((x) => x.id !== c.id); sc.props.push(c); }
  sc.audio.push(...arr(a.add_audio)); sc.timeline.push(...arr(a.add_timeline)); sc.camera.push(...arr(a.add_camera));
}
const text = (t) => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 1) }] });
const fail = (e) => ({ isError: true, content: [{ type: 'text', text: e.message || String(e) }] });
// ---- ElevenLabs: the key stays on this server (environment variable ELEVENLABS_API_KEY), never in the page or the repo
const ELEVEN = () => { const k = process.env.ELEVENLABS_API_KEY; if (!k) throw new Error('ElevenLabs is not set up: add ELEVENLABS_API_KEY to the server environment (Render > your service > Environment).'); return k; };
const made = new Map();                          // voiceName|text -> audio, so a rebuild never pays twice
async function speak(line) {
  const id = `${line.voiceName}|${line.text}`;
  if (!made.has(id)) { made.set(id, await synth(ELEVEN(), { voice: line.voiceName, text: line.text, model: line.model, speed: line.speed })); if (made.size > 200) made.delete(made.keys().next().value); }
  return ask('voice_put', { voiceName: line.voiceName, text: line.text, ...made.get(id) }, 60000);
}
async function ensureVoices(doc) {
  const films = Array.isArray(doc.scenes) && doc.scenes.length ? doc.scenes : [doc];
  const lines = new Map();
  for (const f of films) for (const c of f.timeline || []) if (c.do === 'say' && c.voice === 'elevenlabs' && c.text) { const voiceName = c.voiceName || c.voice_name || ''; lines.set(`${voiceName}|${c.text}`, { voiceName, text: c.text, speed: c.speed }); }
  if (!lines.size) return '';
  try {
    const { missing } = await ask('voice_missing', { lines: [...lines.values()] }, 30000);
    for (const l of missing) await speak(l);
    return missing.length ? `\nElevenLabs: generated ${missing.length} line(s).` : '';
  } catch (e) { return `\nELEVENLABS PROBLEM: ${e.message}`; }
}
let voiceMsg = '';
async function build() {
  voiceMsg = await ensureVoices(scene);
  lastBuild = await ask('load', { script: scene }, 100000);
  return lastBuild;
}
const voiceNote = (v) => (!v || v.state === 'ready' || v.state === 'idle' ? '' : v.state === 'preparing' ? `\nVoices are still being prepared in the browser (${v.engine || 'voice engine'}: ${v.msg || '...'}). The scene is built; timing of spoken lines is estimated until they finish. Check toonstudio_status (voices) before exporting.` : `\nVOICE PROBLEM (the film will have NO DIALOGUE until this is fixed): ${v.msg}. Fix: use "voice":"elevenlabs" (needs ELEVENLABS_API_KEY) or a "file", or try the build again.`);
const summary = (b) => `Built "${b.name}": ${b.duration.toFixed(1)} s, ${b.objects.map((o) => o.id).join(', ')}.` + (b.warnings.length ? `\nWARNINGS (fix these):\n- ${b.warnings.join('\n- ')}` : '\nNo warnings.') + voiceNote(b.voices) + voiceMsg;

// ------------------------------------------------------------------ MCP server (Claude side)
function makeServer() {
const server = new McpServer({ name: 'toonstudio', version: '1.0.0' }, {
  instructions: `ToonStudio is the user's 3D animation tool (realistic people with motion capture, wardrobe, voices, props, sound). You drive it live.
Workflow: 1) toonstudio_status (is the page connected?). Never guess an asset id: use toonstudio_find (ranked search with ready-to-paste snippets). 2) toonstudio_brief once, to learn the scene format and every id you may use. 3) toonstudio_set_scene with a full scene, or toonstudio_patch_scene to change it. 4) toonstudio_screenshot at several times to LOOK at the result and fix problems (framing, overlapping people, props). Then toonstudio_validate (automatic quality check: missing assets, floating or overlapping people, camera with no subject, audio problems) and fix every error it reports. 5) When it looks right, toonstudio_export (WebM records in real time in the user's browser; the user may have to click once in the tab). Scenes are short: 10-30 s. Always check screenshots before telling the user it is done.`,
});
const J = z.record(z.any());
const tool = (name, desc, shape, fn) => server.tool(name, desc, shape, async (a) => { try { return await fn(a); } catch (e) { return fail(e); } });

tool('toonstudio_status', 'Is the ToonStudio page connected, and what is loaded (kit, project name, duration, scenes, voices, export job)?', {}, async () => {
  if (!app) return text(`NOT CONNECTED. Ask the user to open ToonStudio.html, load the asset kit, press the "Live link" button (top bar) and keep the tab open.${CLOUD ? ' (Cloud relay: the page must use this server\'s address and the secret key.)' : ' Relay is listening on 127.0.0.1:' + PORT + '.'}` + (seenAt ? ` The page was last seen ${Math.round((Date.now() - seenAt) / 1000)} s ago.` : '') + (CLOUD ? ` Server up ${Math.round((Date.now() - STARTED) / 1000)} s (a short uptime means the free host just woke up or restarted).` : '') + (lastJob ? ` Last export job: ${lastJob.state} ${lastJob.percent ?? ''}%.` : ''));
  const st = await ask('state', {}, 15000);
  return text({ ...st, connectedSeconds: Math.round((Date.now() - connectedAt) / 1000) });
});
tool('toonstudio_brief', 'Get the full instructions: scene JSON format, every person/clip/prop/sound/fabric id, camera tips. Read this before writing a scene.', {}, async () => text((await ask('brief', {}, 20000)).text));
tool('toonstudio_catalog', 'Search the asset kit. kind: people | clips | props | sfx | music. Optional text filter on id/appearance.', { kind: z.enum(['people', 'clips', 'props', 'sfx', 'music']), filter: z.string().optional() }, async (a) => text(await ask('catalog', a, 20000)));
tool('toonstudio_set_scene', 'Replace the whole scene with a Scene Script (JSON object as in the brief) and build it. Returns duration and warnings.', { script: J }, async ({ script }) => {
  scene = { cast: [], props: [], audio: [], timeline: [], camera: [], ...script }; return text(summary(await build()));
});
tool('toonstudio_patch_scene', 'Change a scene without resending the film (default: the scene currently selected; pass scene_index to patch another), then rebuild. Add or replace cast/props (by id), append timeline commands, audio, camera moves; remove ids; change settings (name, set, fps, width, height). reset:true starts empty.', {
  set: J.optional(), add_cast: z.array(J).optional(), add_props: z.array(J).optional(), add_audio: z.array(J).optional(), add_timeline: z.array(J).optional(), add_camera: z.array(J).optional(), scene_index: z.number().optional(),
  remove_ids: z.array(z.string()).optional(), clear_timeline: z.boolean().optional(), reset: z.boolean().optional(), discard_hand_edits: z.boolean().optional(),
}, async (a) => {
  await adoptPageScript();
  if (noScript && !a.reset) {
    const st = await ask("state", {}, 15e3);
    if (st.objects && st.objects.length) throw new Error("Patch refused: the film on screen has " + st.objects.length + " objects but no scene script, so patching would rebuild it as a blank scene. Nothing was changed. Use toonstudio_set_scene to write a new script, or pass reset:true to start empty on purpose.");
  }
  if (pageEdited && !a.discard_hand_edits) throw new Error('The user edited this film by hand in ToonStudio since it was built. Patching rebuilds from the script and would discard those edits, so nothing was changed. Ask the user; if they agree, call again with discard_hand_edits:true.');
  pageEdited = false;
  const multi = Array.isArray(scene.scenes) && scene.scenes.length > 1;
  if (multi && a.scene_index === undefined) {         // default = the scene the user is looking at (it used to be scene 0)
    try { const st = await ask('state', {}, 15000); const c = (st.scenes || []).find((x) => x.current); if (c) a = { ...a, scene_index: c.index }; } catch (e) { /* keep scene 0 */ }
  }
  patch(a); const out = summary(await build());
  if (multi && a.scene_index) { try { await ask('scenes', { action: 'select', index: a.scene_index }, 60000); } catch (e) { /* stay on scene 0 */ } }   // building reloads the film at scene 0: go back to the patched scene
  return text(out); });
tool('toonstudio_scenes', 'Films: list or change the scenes of the film open in ToonStudio. action: list | select | add | duplicate | remove (index = scene number from 0). A film is built with toonstudio_set_scene using {"scenes":[...]}; patch_scene then takes scene_index.', { action: z.enum(['list', 'select', 'add', 'duplicate', 'remove']), index: z.number().optional() }, async (a) => text(await ask('scenes', a, 90000)));
tool('toonstudio_get_scene', 'Return the current Scene Script (the film JSON) exactly as the open ToonStudio page holds it. Use it to see what is loaded before editing.', {}, async () => {
  await adoptPageScript();
  return text(pageEdited ? { edited_by_hand: true, note: 'The user changed the film by hand since it was built; this script no longer matches what is on screen.', script: scene } : scene);
});
tool('toonstudio_voice', 'Real voices from the user\'s ElevenLabs account. action "voices": list them. action "speak": make one line now (voiceName + text) and store it in ToonStudio. Scenes need no extra step: a say line with "voice":"elevenlabs","voiceName":"..." is generated automatically when the scene is built. Generating speech uses the user\'s ElevenLabs credits.', { action: z.enum(['voices', 'speak']), voiceName: z.string().optional(), text: z.string().max(2500).optional(), speed: z.number().min(0.7).max(1.2).optional() }, async (a) => {
  if (a.action === 'voices') return text(await listVoices(ELEVEN()));
  if (!a.voiceName || !a.text) throw new Error('speak needs voiceName and text');
  const r = await speak(a);
  return text({ stored: true, seconds: r.seconds, use: { do: 'say', voice: 'elevenlabs', voiceName: a.voiceName, text: a.text } });
});
tool('toonstudio_asset', 'Reusable, editable assets saved in the ToonStudio browser. action: list | get (name) | save (name, kind "cast" or "prop", data = the same fields as a cast/prop entry in a scene, e.g. {"avatar":"...","outfit":"..."} or {"glb":"...","color":"#f4c20d","stretch":[1,1,1.2]}) | edit (name, changes; a null value removes a field) | delete (name) | export (all as JSON) | import (pack). Use one in a scene with {"id":"x","asset":"name","at":[0,0]}.', { action: z.enum(['list', 'get', 'save', 'edit', 'delete', 'export', 'import']), name: z.string().optional(), kind: z.enum(['cast', 'prop']).optional(), data: J.optional(), changes: J.optional(), note: z.string().optional(), pack: J.optional() }, async ({ action, ...a }) => {
  const r = await ask('asset', { op: action, ...a }, 30000);
  if (action === 'edit' && JSON.stringify(scene).includes(`"asset":${JSON.stringify(a.name)}`)) { await adoptPageScript(); return text(`${JSON.stringify(r)}\nScene rebuilt with the change. ${summary(await build())}`); }
  return text(r);
});
tool('toonstudio_screenshot', 'Render the scene at one or more times (seconds) and return the pictures. Use this to check framing, wardrobe, props and timing. Default width 960.', { times: z.array(z.number()).min(1).max(6), width: z.number().optional() }, async ({ times, width }) => {
  const content = [];
  for (const t of times) { const r = await ask('shot', { t, width: width || 960 }, 60000); content.push({ type: 'text', text: `t = ${t}s` }, { type: 'image', data: r.data, mimeType: r.mime }); }
  return { content };
});
tool('toonstudio_review', 'WATCH AND LISTEN to a time range. Returns one contact sheet of evenly spaced frames (with times), motion numbers measured on the skeletons (foot sliding, sudden pose pops, overlaps) and an audio report (loudness over time, which spoken lines have no sound). Use it after building, before exporting. For fast action (a punch, a tackle) review a short range such as from 3 to 5 with 16 frames.', { from: z.number().min(0).optional(), to: z.number().min(0).optional(), frames: z.number().int().min(4).max(24).optional() }, async (a) => {
  const r = await ask('review', a, 90000);
  return { content: [{ type: 'text', text: r.report }, { type: 'image', data: r.data, mimeType: r.mime }] };
});
async function runValidate(scene, step) {
  const r = await ask('validate', { scene: scene === undefined ? 'current' : scene, step }, 120000);
  const lines = [`QC ${r.ok ? 'PASSED' : 'FAILED'}: ${r.errors} error(s), ${r.warnings} warning(s), ${r.info} note(s) across ${r.scenes} scene(s).`];
  for (const sev of ['error', 'warning', 'info']) for (const i of r.issues.filter((x) => x.severity === sev)) lines.push(`[${sev.toUpperCase()}] ${i.code} (${i.scene}${i.t !== undefined ? ' @' + i.t + 's' : ''}${i.object ? ', ' + i.object : ''}): ${i.message}${i.fix ? ' FIX: ' + i.fix : ''}`);
  if (!r.issues.length) lines.push('No problems found.');
  return lines.join('\n');
}
tool('toonstudio_validate', 'Production quality check (read-only). Inspects the built scene at sampled times and reports problems: missing models/avatars/audio, broken or NaN transforms, characters floating or sinking, characters overlapping, camera with no subject or inside an object, loud or late audio, build warnings. scene: "current" (default), "all", or a scene number. Run it after building a scene and before exporting; fix every error, then run it again.', { scene: z.union([z.literal('current'), z.literal('all'), z.number()]).optional(), step: z.number().min(0.1).max(5).optional() }, async ({ scene, step }) => text(await runValidate(scene, step)));

// ---- asset discovery: ranked search so Claude never guesses an id
const FIND_KINDS = ['any', 'person', 'prop', 'kit', 'sound', 'music', 'clip', 'command', 'world', 'style', 'mood'];
tool('toonstudio_find', 'FIND ASSETS AND CAPABILITIES by meaning instead of guessing ids. query: plain words ("red sports car", "door slam", "old man", "glass window break", "tunnel", "punching fight clip", "scary music"); typos are tolerated. kind narrows it: person (characters), prop (models), kit (built-in procedural: tunnel, bridge, water, editable shapes), sound, music, clip (mocap motions), command (what the script can do: hit, ragdoll, break, fall, ...), world, style, mood. category narrows by category text (e.g. "vehicles", "impacts", "doors"). limit 1-40 (default 12). inspect: an exact id for full detail, notes and similar assets. Call with NO arguments for an overview of everything available. Every result includes a ready-to-paste "use" snippet in the script format; ids you take from here are guaranteed to exist.', { query: z.string().optional(), kind: z.enum(FIND_KINDS).optional(), category: z.string().optional(), limit: z.number().int().min(1).max(40).optional(), inspect: z.string().optional() }, async (a) => {
  const r = await ask('find', a, 30000), warn = r.kitLoaded ? '' : 'NOTE: the asset kit is not loaded in ToonStudio, so only built-in procedural things are searchable. Ask the user to press "Load asset kit...".\n';
  if (r.overview) {
    const o = r.overview, L = [warn + `ToonStudio can use ${o.total} assets and capabilities. Search them with toonstudio_find { query, kind }.`];
    for (const [k, v] of Object.entries(o.kinds)) L.push(`- ${k}: ${v.count}  (${v.categories.slice(0, 10).join('; ')})`);
    L.push('Examples: {query:"door slam"}  {query:"police officer", kind:"person"}  {kind:"sound", category:"impacts"}  {inspect:"ferrari-458"}');
    return text(L.join('\n'));
  }
  if ('found' in r) {
    if (!r.found) return text(warn + `No asset with the exact id "${a.inspect}".` + (r.didYouMean && r.didYouMean.length ? ' Did you mean: ' + r.didYouMean.join(', ') + '?' : '') + ' Search with toonstudio_find { query }.');
    const x = r.asset, L = [warn + `${x.id}  [${x.kind}${x.category ? ' | ' + x.category : ''}]  ${x.name}`];
    if (x.description) L.push('about: ' + x.description);
    const d = Object.entries(x.details || {}).filter(([, v]) => v !== undefined && v !== '' && v !== null).map(([k, v]) => `${k}: ${v}`); if (d.length) L.push('details: ' + d.join(' | '));
    L.push('use: ' + x.use); if (x.related.length) L.push('similar: ' + x.related.join(', '));
    return text(L.join('\n'));
  }
  if (!r.count) return text(warn + `Nothing matched "${r.query}"${r.kind !== 'any' ? ' in kind ' + r.kind : ''}. Try fewer or different words, drop the kind, or call toonstudio_find with no arguments for an overview.`);
  const L = [warn + `${r.count} result(s) for "${r.query}"${r.kind !== 'any' ? ' (kind ' + r.kind + ')' : ''}:`];
  r.results.forEach((x, i) => { L.push(`${i + 1}. ${x.id}  [${x.kind}${x.category ? ' | ' + x.category : ''}]${x.info ? ' ' + x.info : ''}${x.fuzzy ? '  (closest spelling)' : ''}`); L.push('   use: ' + x.use); });
  return text(L.join('\n'));
});

// ---- projects: named snapshots of the whole film, kept in the user's browser
tool('toonstudio_project', 'PROJECTS. action: info (title, scenes, total length, every asset used and which do NOT exist with suggestions) | list (saved projects in this browser) | save (name) | load (name) | duplicate (name -> to) | delete (name) | validate (quality-check ALL scenes). Saved projects keep the whole film including manual edits and survive page reloads (they live in the browser that has ToonStudio open). Save before big changes; load restores the film exactly.', { action: z.enum(['info', 'list', 'save', 'load', 'duplicate', 'delete', 'validate']), name: z.string().optional(), to: z.string().optional() }, async (a) => {
  const need = (v, what) => { if (!v) throw new Error(`action ${a.action} needs "${what}".`); };
  if (a.action === 'validate') return text(await runValidate('all'));
  if (a.action === 'list') { const r = await ask('project_store', { op: 'list' }, 20000); return text(r.projects.length ? 'Saved projects in this browser (newest first):\n' + r.projects.map((p) => `- ${p.name}: ${p.scenes} scene(s), ${p.duration} s, ${p.kb} KB, saved ${p.saved}`).join('\n') : 'No saved projects in this browser yet. Use action save with a name.'); }
  if (a.action === 'save') { need(a.name, 'name'); const r = await ask('project_store', { op: 'save', name: a.name }, 30000); return text(`Saved "${r.saved.name}": ${r.saved.scenes} scene(s), ${r.saved.duration} s, ${r.saved.kb} KB.`); }
  if (a.action === 'load') { need(a.name, 'name'); const r = await ask('project_store', { op: 'load', name: a.name }, 90000); await adoptPageScript(); return text(`Loaded "${r.loaded.name}": ${r.loaded.scenes} scene(s), ${r.loaded.duration} s (film title "${r.loaded.title}"). Use toonstudio_screenshot to look at it.`); }
  if (a.action === 'duplicate') { need(a.name, 'name'); need(a.to, 'to'); const r = await ask('project_store', { op: 'duplicate', name: a.name, to: a.to }, 30000); return text(`Copied "${r.from}" to "${r.duplicated.name}".`); }
  if (a.action === 'delete') { need(a.name, 'name'); const r = await ask('project_store', { op: 'delete', name: a.name }, 20000); return text(`Deleted "${r.deleted}".`); }
  const st = await ask('state', {}, 15000), as = await ask('assets', {}, 20000), sc = st.scenes || [];
  const L = [`Project "${st.project}": ${sc.length} scene(s), ${sc.reduce((t, x) => t + x.duration, 0).toFixed(1)} s total, ${st.fps} fps, ${st.size[0]}x${st.size[1]}.`];
  sc.forEach((x) => L.push(`  ${x.index}${x.current ? '*' : ' '} "${x.name}" ${x.duration} s, ${x.objects} object(s)`));
  const n = (k) => as[k].length;
  L.push(`Assets used: ${n('people')} people, ${n('props')} props, ${n('sounds')} sounds, ${n('clips')} clips.`);
  L.push(as.missing.length ? 'MISSING (will not render): ' + as.missing.map((m) => `${m.kind} "${m.id}"${m.didYouMean.length ? ' (did you mean ' + m.didYouMean.join(', ') + '?)' : ''}`).join('; ') : 'Every asset exists.');
  L.push(`Build warnings: ${(st.warnings || []).length}${(st.warnings || []).length ? ' - ' + st.warnings.slice(0, 3).join(' | ') : ''}.`);
  return text(L.join('\n'));
});
tool('toonstudio_control', 'Playback in the page: action play | pause | seek (with t seconds).', { action: z.enum(['play', 'pause', 'seek']), t: z.number().optional() }, async (a) => text(await ask('control', a, 15000)));
const fmtJob = (j) => !j || j.state === 'none' ? 'No export has been started.' :
  j.state === 'running' ? `Export ${j.kind} (job ${j.id}) RUNNING: ${j.percent}% - ${j.message} (${j.seconds}s so far).${j.tabHidden ? ' The ToonStudio tab is hidden, which slows rendering: ask the user to keep it visible.' : ''} Call toonstudio_export with action "status" to check again; it does not need to be repeated or restarted.` :
  j.state === 'done' ? `Export ${j.kind} (job ${j.id}) DONE in ${j.seconds}s: ${j.message}. Tell the user to look in their computer's Downloads folder.` :
  j.state === 'cancelled' ? `Export (job ${j.id}) was CANCELLED: ${j.message}. Nothing cancels an export by itself; start it again if this was not intended.` : `Export (job ${j.id}) FAILED: ${j.message}`;
async function pollJob(maxSeconds, first) {
  let j = first, end = Date.now() + Math.min(50, Math.max(0, maxSeconds)) * 1000;
  while (j && j.state === 'running' && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 1500));
    if (lastJob && lastJob.id === j.id) j = lastJob;          // pushed by the page
    if (!app) break;
  }
  if (j && j.state === 'running' && app) { try { j = await ask('export_status', {}, 10000); } catch (e) { /* keep last known */ } }
  return j;
}
tool('toonstudio_export', 'Export the film in the ToonStudio page (a background job; it never blocks). action "start" (default; needs kind): mp4 (best: rendered frame by frame with sound, tab may stay in the background), webm (real-time recording, tab must stay visible), png (PNG sequence zip + wav), still (current frame); waits up to wait_seconds (default 40) and returns progress. action "status": progress of the current/last export. action "cancel": stop it. The finished file lands in the user\'s Downloads folder. Long films take minutes: poll with action "status" every ~30 s rather than starting again.', {
  kind: z.enum(['mp4', 'webm', 'png', 'still']).optional(), action: z.enum(['start', 'status', 'cancel']).optional(), wait_seconds: z.number().optional(),
}, async ({ kind, action, wait_seconds }) => {
  if (action === 'status') { const j = app ? await ask('export_status', {}, 15000) : lastJob; return text(fmtJob(await pollJob(wait_seconds || 0, j)) + (app ? '' : ' (page is not connected; this is the last known state)')); }
  if (action === 'cancel') { const r = await ask('export_cancel', {}, 25000); return text(r.cancelled ? 'Export cancelled.' : 'Nothing was running. ' + fmtJob(r)); }
  if (!kind) throw new Error('kind is required to start an export (mp4 is recommended)');
  const first = await ask('export_start', { kind }, 30000);
  lastJob = first;
  return text(fmtJob(await pollJob(wait_seconds ?? 40, first)));
});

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
  const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.css': 'text/css', '.wasm': 'application/wasm', '.mjs': 'text/javascript' };
  const body = (q) => new Promise((res, rej) => { let n = 0; const c = []; q.on('data', (d) => { n += d.length; if (n > 4e6) { rej(new Error('too big')); q.destroy(); } else c.push(d); }); q.on('end', () => { try { res(c.length ? JSON.parse(Buffer.concat(c).toString()) : undefined); } catch (e) { rej(e); } }); });
  const { EventEmitter } = await import('node:events'); const polls = new Map();
  const makePeer = (id) => { const e = new EventEmitter(); e.q = []; e.readyState = 1; e.lastPoll = Date.now(); e.closedCode = 0; e.waiter = null; e.isAlive = true;
    e.send = (t) => { e.q.push(String(t)); if (e.waiter) e.waiter(); };
    e.close = (code) => { if (e.readyState !== 1) return; e.readyState = 3; e.closedCode = code || 1000; if (e.waiter) e.waiter(); e.emit('close'); };
    return e; };
  setInterval(() => polls.forEach((p, id) => { if (Date.now() - p.lastPoll > 45000) { p.close(1001); polls.delete(id); } }), 10000);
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
      if (u.pathname.startsWith('/poll/')) {                                // HTTPS long-poll twin of /relay for networks that block WebSockets
        if (!same(u.searchParams.get('key') || '', SECRET)) { r.writeHead(403); r.end(); return; }
        const op = u.pathname.slice(6), sid = u.searchParams.get('sid') || '';
        const json = (o) => { r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify(o)); };
        if (op === 'open' && q.method === 'POST') { const id = Math.random().toString(36).slice(2) + Date.now().toString(36); const peer = makePeer(id); polls.set(id, peer); wss.emit('connection', peer, { url: q.url, headers: {} }); json({ sid: id }); return; }
        const peer = polls.get(sid); if (!peer) { r.writeHead(410); r.end(); return; }
        if (op === 'post' && q.method === 'POST') { peer.lastPoll = Date.now(); if (u.searchParams.get('bye')) { peer.close(1000); json({}); return; } const m = await body(q); peer.emit('message', Buffer.from(JSON.stringify(m || {}))); json({}); return; }
        if (op === 'get') { peer.lastPoll = Date.now(); if (peer.waiter) peer.waiter(); const out = await new Promise((res) => { const fin = () => { clearTimeout(t); peer.waiter = null; res(); }; const t = setTimeout(fin, 20000); peer.waiter = fin; if (peer.q.length || peer.closedCode) fin(); }); json({ msgs: peer.q.splice(0), closed: peer.closedCode || 0 }); if (peer.closedCode) polls.delete(sid); return; }
        r.writeHead(404); r.end(); return;
      }
      if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405); r.end(); return; }
      let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'ToonStudio.html'; if (p === '/') p = '/ToonStudio.html';
      const f = path.resolve(ROOT, '.' + p);
      if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404, { 'content-type': 'text/plain' }); r.end(fs.existsSync(ROOT) ? 'not found' : 'ToonStudio relay is running. (No site files here: put ToonStudio.html and the kit in the public folder, or host the site on GitHub Pages.)'); return; }
      const st = fs.statSync(f);
      r.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': /\.(wasm|mjs|glb)$/i.test(f) ? 'public, max-age=86400' : 'public, max-age=300' });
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

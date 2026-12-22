// End-to-end MCP: real server process + real headless ToonStudio page + real MCP client. No simulation.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import { check, summary } from '../lib.mjs';
const ROOT = path.resolve('../..'), PORT = 8790, SECRET = 'qa-test-secret-0001';
const sdk = (p) => import(pathToFileURL(path.join(ROOT, 'server/node_modules/@modelcontextprotocol/sdk/dist/esm', p)).href);
const { Client } = await sdk('client/index.js'); const { StreamableHTTPClientTransport } = await sdk('client/streamableHttp.js');
const srv = spawn('node', ['server/toonstudio-live.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), TOONSTUDIO_SECRET: SECRET, TOONSTUDIO_PUBLIC: path.join(ROOT, 'site') }, stdio: ['ignore', 'pipe', 'pipe'] });
srv.stdout.on('data', (d) => process.stdout.write('[srv] ' + d)); srv.stderr.on('data', (d) => process.stdout.write('[srv-err] ' + d));
await new Promise((r) => setTimeout(r, 2500));
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), headless: 'shell', args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], defaultViewport: { width: 1280, height: 900 } });
const page = await browser.newPage(); const perr = []; page.on('pageerror', (e) => perr.push(String(e).slice(0, 200)));
await page.evaluateOnNewDocument((s, port) => { localStorage.setItem('toon.liveCloud', 'localhost:' + port); localStorage.setItem('toon.liveToken', s); localStorage.setItem('toon.live', '1'); }, SECRET, PORT);
await page.goto(`http://localhost:${PORT}/ToonStudio.html`, { waitUntil: 'load', timeout: 60000 });
const client = new Client({ name: 'qa', version: '1' }); await client.connect(new StreamableHTTPClientTransport(new URL(`http://localhost:${PORT}/mcp/${SECRET}`)));
const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); return r; };
const txt = (r) => (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
console.log('mcp tools test (find + project)');
const tools = (await client.listTools()).tools.map((t) => t.name);
check('toonstudio_find is registered', tools.includes('toonstudio_find'));
check('toonstudio_project is registered', tools.includes('toonstudio_project'));
let st = ''; for (let i = 0; i < 40; i++) { st = txt(await call('toonstudio_status')); if (/connected/i.test(st) && !/not connected/i.test(st)) break; await new Promise((r) => setTimeout(r, 1500)); }
check('page connected to the MCP server', !/not connected/i.test(st), st.slice(0, 160));
// ---- find
const ov = txt(await call('toonstudio_find', {})); console.log('  overview:', ov.split('\n')[0]);
check('overview lists people, props, sounds and clips with counts', /person: 115/.test(ov) && /prop: \d+/.test(ov) && /sound: 413/.test(ov) && /clip: \d+/.test(ov) && /kit: \d+/.test(ov));
const f1 = txt(await call('toonstudio_find', { query: 'red sports car' })); console.log('  "red sports car" ->', f1.split('\n').slice(0, 3).join(' | ').slice(0, 200));
check('find returns the Ferrari first with a ready-to-paste snippet', /1\. ferrari-458/.test(f1) && /use: \{"id":"[^"]+","glb":"ferrari-458"/.test(f1));
const f2 = txt(await call('toonstudio_find', { query: 'door slam', kind: 'sound', limit: 3 })); check('kind and limit are respected', (f2.match(/^\d+\. /gm) || []).length === 3 && /door-slam/.test(f2) && !/\[prop/.test(f2));
const f3 = txt(await call('toonstudio_find', { inspect: 'ferrari-458' })); check('inspect gives details, a snippet and similar assets', /use: \{/.test(f3) && /similar: /.test(f3) && /drivable: true/.test(f3), f3.slice(0, 200));
const f4 = txt(await call('toonstudio_find', { inspect: 'ferari-458' })); check('inspect of a misspelt id says what it probably meant', /Did you mean: .*ferrari-458/.test(f4), f4.slice(0, 160));
const f5 = txt(await call('toonstudio_find', { query: 'zzqxv plork' })); check('a nonsense query says so and points to the overview', /Nothing matched/.test(f5) && /overview/.test(f5));
const f6 = txt(await call('toonstudio_find', { query: 'tunnel', kind: 'kit' })); check('built-in kits are searchable', /proc-tunnel/.test(f6));
const f7 = txt(await call('toonstudio_find', { query: 'knock down', kind: 'command' })); check('script commands are searchable (hit / ragdoll)', /cmd:hit/.test(f7));
// ---- project
const mk = (n, avatar, extra = {}) => ({ name: n, duration: 2, set: 'stage', cast: [{ id: 'p', avatar, at: [0, 0], face: 180 }], props: [], timeline: [{ do: 'cut', pos: [0, 1.6, 7], look: [0, 1.2, 0], t: 0, who: 'camera' }], ...extra });
const film2 = { fps: 24, width: 640, height: 360, scenes: [mk('Opening', 'male_adult_04'), mk('Chase', 'female_adult_12', { props: [{ id: 'x', glb: 'ferari-458', at: [5, 0] }, { id: 'ok', glb: 'dining-table', at: [-5, 0] }] })] };
await call('toonstudio_set_scene', { script: film2 });
const i1 = txt(await call('toonstudio_project', { action: 'info' })); console.log('  info:\n' + i1.split('\n').map((l) => '    ' + l.slice(0, 160)).join('\n'));
check('info lists both scenes with their lengths', /2 scene\(s\)/.test(i1) && /"Opening" 2 s/.test(i1) && /"Chase" 2 s/.test(i1));
check('info counts the assets used', /2 people, 2 props/.test(i1), i1.split('\n')[3]);
check('info flags the misspelt prop and says what it meant', /MISSING/.test(i1) && /ferari-458/.test(i1) && /did you mean ferrari-458/.test(i1));
check('info does not flag assets that exist', !/dining-table"/.test(i1.split('MISSING')[1] || ''));
const v = txt(await call('toonstudio_project', { action: 'validate' })); check('project validate checks every scene', /across 2 scene\(s\)/.test(v) && /MISSING_PROP/.test(v), v.split('\n')[0]);
const empty = txt(await call('toonstudio_project', { action: 'list' })); console.log('  list before:', empty.slice(0, 80));
const s1 = txt(await call('toonstudio_project', { action: 'save', name: 'qa one' })); check('save reports what it stored', /Saved "qa one": 2 scene\(s\), 4 s/.test(s1), s1);
await call('toonstudio_set_scene', { script: { fps: 24, width: 640, height: 360, scenes: [mk('Replacement', 'male_adult_04')] } });
check('the film really was replaced', /1 scene\(s\)/.test(txt(await call('toonstudio_project', { action: 'info' }))));
const l1 = txt(await call('toonstudio_project', { action: 'list' })); check('list shows the saved project', /qa one: 2 scene\(s\), 4 s/.test(l1), l1);
const ld = txt(await call('toonstudio_project', { action: 'load', name: 'qa one' })); check('load restores the saved film', /Loaded "qa one": 2 scene/.test(ld), ld);
const i2 = txt(await call('toonstudio_project', { action: 'info' })); check('after load the film is the saved one again', /"Opening"/.test(i2) && /"Chase"/.test(i2) && /2 scene\(s\)/.test(i2));
const gs = JSON.parse(txt(await call('toonstudio_get_scene'))); check('the server copy of the film matches the loaded one (patching works afterwards)', Array.isArray(gs.scenes) && gs.scenes.length === 2, JSON.stringify(gs).slice(0, 120));
const du = txt(await call('toonstudio_project', { action: 'duplicate', name: 'qa one', to: 'qa two' })); check('duplicate copies a project', /Copied "qa one" to "qa two"/.test(du), du);
const du2 = await call('toonstudio_project', { action: 'duplicate', name: 'qa one', to: 'qa two' }); check('duplicating onto an existing name is refused', du2.isError || /already exists/.test(txt(du2)), txt(du2).slice(0, 120));
check('loading an unknown project gives a helpful error', /No saved project named "nope"/.test(txt(await call('toonstudio_project', { action: 'load', name: 'nope' }))));
check('a bad name is refused', /letters, numbers/.test(txt(await call('toonstudio_project', { action: 'save', name: '../evil' }))));
check('save without a name says what is missing', /needs "name"/.test(txt(await call('toonstudio_project', { action: 'save' }))));
// persistence: reload the page; the saved projects must still be there
await page.reload({ waitUntil: 'load' }); await new Promise((r) => setTimeout(r, 4000));
let l2 = ''; for (let i = 0; i < 30; i++) { try { l2 = txt(await call('toonstudio_project', { action: 'list' })); if (/qa one/.test(l2)) break; } catch (e) { /* page still reconnecting */ } await new Promise((r) => setTimeout(r, 1500)); }
check('saved projects survive a page reload', /qa one/.test(l2) && /qa two/.test(l2), l2.slice(0, 200));
const dl = txt(await call('toonstudio_project', { action: 'delete', name: 'qa two' })); const l3 = txt(await call('toonstudio_project', { action: 'list' }));
check('delete removes a project', /Deleted "qa two"/.test(dl) && !/qa two/.test(l3) && /qa one/.test(l3));
await call('toonstudio_project', { action: 'delete', name: 'qa one' });
check('page had no runtime errors', perr.length === 0, perr.join('|'));
await client.close(); await browser.close(); srv.kill(); summary('mcp_tools');

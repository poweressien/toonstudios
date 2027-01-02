import { motionCheck } from './motioncheck.js';
import { SHAPES, isChild } from './shape.js';
import { Stage } from './stage.js';
import { Timeline } from './timeline.js';
import { newProject, addObject, removeObject, findObject, kindOf, resetCamera } from './model.js';
import { listAssets, getAsset, saveAsset, deleteAsset, exportAssets, importAssets } from './library.js';
import { SPECIES } from './rigs.js';
import { PROP_TYPES } from './props.js';
import { SETS } from './sets.js';
import { MOTIONS, PROP_MOTIONS, applyMotion } from './motions.js';
import { defsFor, evalPose, setKey, keyAt, removeAllKeysAt, moveKeysAt, writePoseKeys, EASE_NAMES, getKeys } from './anim.js';
import { runAny, runScript, SCRIPT_HELP } from './script.js';
import { DEMO } from './demo.js';
import { saveFilm, exportPNGSequence, exportWebM, exportMP4, mp4Supported, exportStill, saveProject, bestWebmType } from './exporter.js';
import { PRESETS, TEMPLATE_PARAMS } from './templates.js';
import { EXAMPLES, BRIEF, SCENE_BRIEF } from './brief.js';
import { kit } from './kit.js';
import { ACTOR_MOTIONS, ALIAS, clipInfo } from './amotions.js';
import { MOOD_NAMES } from './actor.js';
import { review } from './review.js';
import { clipCheck } from './clipcheck.js';
import { initMonitor } from './monitor.js';
import { startAudio, stopAudio, prepareAll, prepareSceneAudio, mixToWav, mixToBuffer, hasBrowserVoices, importAudioFile, loadKitAudio, browserVoices, KOKORO_VOICES, cache, userAudio, entryDur, audioCtx, pathOf, kokoroStatus } from './speech.js';
import { SKIN, HAIR, FABRIC_NAMES, ACCESSORIES, wardrobe } from './wardrobe.js';
import { validateScene, summarize, boundsOf } from './qc.js';
import { ragdollObstacles } from './ragdoll.js';
import { initLive } from './live.js';
import { solidsAt } from './collide.js';
import { importVideoFile, restoreVideos, syncPreview, videoList, missingVideo } from './video.js';
import { initFilm } from './film.js';
import { activeCaptions, applyLook, drawScreenFx, drawCaptions } from './overlay.js';
import { realBrief } from './realbrief.js';
import { actionTime, screenTime } from './timewarp.js';
import { saveBlob } from './exporter.js';

const STARTERS = {
  human: { name: 'Person', template: 'human', params: { skin: '#c68642', hair: '#1a1a1a', hairStyle: 'short', top: '#e94b4b', bottom: '#2b4c7e', shoes: '#f4f4f4', topStyle: 'tshirt', bottomStyle: 'pants', build: 'average', glasses: '', hat: '', beard: false } },
  animal: { name: 'Animal', template: 'animal', params: { fur: '#e8873a', belly: '#fcebd2', accent: '#f4a0b0', ears: 'pointy', snout: 'short', tail: 'long', whiskers: true } },
  robot: { name: 'Robot', template: 'robot', params: { color: '#9aa7b8', accent: '#ff9f1c', eyes: '#35e0a1', dark: '#4a5568' } },
  creature: { name: 'Creature', template: 'creature', params: { body: '#7b5cff', belly: '#d9ccff', accent: '#ffd23f', horns: true, teeth: false, tail: true } },
  blank: { name: 'New character', rig: { hipY: 0.9, legX: 0.25, shoulder: [0.55, 0.9], neck: [0, 1.0, 0.05], armLen: 0.7 }, face: { eyes: { x: 0.25, y: 0.6, z: 0.5, rx: 0.15, ry: 0.2, rz: 0.1 }, mouth: { pos: [0, 0.25, 0.5], w: 0.17 } }, parts: [
    { id: 'body', bone: 'torso', shape: 'ellipsoid', size: [0.55, 0.6, 0.5], pos: [0, 0.5, 0], color: '#4f9bff' },
    { id: 'head', bone: 'head', shape: 'ellipsoid', size: [0.65, 0.6, 0.58], pos: [0, 0.55, 0], color: '#ffd9a8' },
    { id: 'leg', bone: 'leg', shape: 'cylinder', size: [0.12, 0.12, 0.8], pos: [0, -0.45, 0], color: '#2b4c7e' },
    { id: 'arm', bone: 'arm', shape: 'cylinder', size: [0.1, 0.1, 0.7], pos: [0, -0.35, 0], color: '#ffd9a8' },
  ] },
};

const $ = (s) => document.querySelector(s);
const S = {
  project: newProject('kitchen'), t: 0, playing: false, loop: true, selected: null,
  pendingMotion: null, history: [], lastSnap: 0, exporting: false,
};
window.__toon = S; S.mixToWav = mixToWav;

const stage = new Stage($('#view'));
S.stage = stage;
const PREVIEW_MAX = 960;

function applySize(full = false) {
  const p = S.project;
  let w = p.width, h = p.height;
  if (!full && Math.max(w, h) > PREVIEW_MAX) { const k = PREVIEW_MAX / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
  stage.setSize(w, h);
  $('#view').style.aspectRatio = `${p.width} / ${p.height}`;
}

function toast(msg, ms = 2400) {
  const el = $('#toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => (el.hidden = true), ms);
}

// ---------------------------------------------------------------- history / autosave
function snap(force = false) {
  const now = performance.now();
  if (!force && now - S.lastSnap < 450) return;
  S.lastSnap = now;
  S.history.push(JSON.stringify(S.project));
  if (S.history.length > 80) S.history.shift();
}
function undo() {
  const j = S.history.pop();
  if (!j) return toast('Nothing to undo');
  S.project = JSON.parse(j);
  if (S.selected && S.selected !== 'camera' && !findObject(S.project, S.selected)) S.selected = null;
  afterProjectChange(true);
}
// The Scene Script the film was built from, plus a fingerprint so we can tell whether the user edited the film by hand since.
function fingerprint() {
  const str = JSON.stringify(S.film ? S.film.all() : [S.project], (k, v) => (k === 'warnings' ? undefined : v));
  let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
function setSource(script) {
  const sc = script ? (typeof script === 'string' ? JSON.parse(script) : script) : null;
  S.lastScript = sc; S.sourceMark = sc ? fingerprint() : null; markTouched(false);
}
const sourceEdited = () => !S.lastScript || (S.touched && S.sourceMark !== fingerprint());
function markTouched(v) { S.touched = v; try { localStorage.setItem('toonstudio.touched', v ? '1' : ''); } catch (e) { /* private mode */ } }
try { S.touched = localStorage.getItem('toonstudio.touched') === '1'; } catch (e) { S.touched = false; }
{ // only a person's own input counts as a hand edit; playback and loading never do
  let down = null;
  const real = (e) => { if (e.isTrusted && !S.touched) markTouched(true); };
  for (const ev of ['input', 'change', 'drop']) document.addEventListener(ev, real, true);
  document.addEventListener('pointerdown', (e) => { down = e.target.tagName === 'CANVAS' ? [e.clientX, e.clientY] : null; if (/delete|duplicate|add |key pose|motion/i.test(e.target.textContent?.slice(0, 40) || '')) real(e); }, true);
  document.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) real(e); down = null; }, true);
}
let saveTimer, saveFailed = false;
function writeSave() {
  clearTimeout(saveTimer); saveTimer = null;
  try {
    if (S.lastScript) { localStorage.setItem('toonstudio.script', JSON.stringify(S.lastScript)); localStorage.setItem('toonstudio.mark', String(S.sourceMark)); } else { localStorage.removeItem('toonstudio.script'); localStorage.removeItem('toonstudio.mark'); }
    localStorage.setItem('toonstudio.project', JSON.stringify(S.project));
    if (S.film && S.scenes.length > 1) localStorage.setItem('toonstudio.film', JSON.stringify({ scenes: S.film.all(), idx: S.sceneIdx })); else localStorage.removeItem('toonstudio.film');
    saveFailed = false;
  } catch (e) { if (!saveFailed) toast('Autosave failed (browser storage is full or blocked). Press Save to keep your work.', 8000); saveFailed = true; }
}
addEventListener('pagehide', () => { if (saveTimer) writeSave(); });
function autosave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeSave, 600);
}

// ---------------------------------------------------------------- core refresh
function afterProjectChange(rebuild = true) {
  const p = S.project;
  if (rebuild) { stage.rebuild(p); applySize(); }
  $('#projName').value = p.name;
  $('#fpsSel').value = String(p.fps);
  $('#durIn').value = p.duration;
  $('#sizeSel').value = `${p.width}x${p.height}`;
  $('#twosChk').checked = !!p.twos;
  $('#setSel').value = p.set;
  S.t = Math.min(S.t, p.duration);
  buildObjList(); buildInspector(); buildSoundList(); frame(); tl.draw(); autosave(); if (S.film) S.film.render();
}

// the playhead S.t is film (screen) time; keys, motions and sounds are stored in action time (they differ after slow motion)
const cursor = () => actionTime(S.project, S.t);
function frame() {
  stage.selected = S.selected;
  if (!S.exporting) syncPreview(S.project, S.t, S.playing);
  stage.render(S.project, S.t);
  { const cv = $('#capView'); if (cv) { const c = activeCaptions(S.project, S.t); cv.textContent = c.map((x) => x.text).join('  '); } }
  $('#timeRead').textContent = `${S.t.toFixed(2)}s  f${Math.round(S.t * S.project.fps)}`;
  refreshInspectorValues();
}

function seek(t, quiet) {
  S.t = Math.max(0, Math.min(S.project.duration, t));
  frame();
  if (S.playing) startAudio(S.project, S.t);
  if (!quiet) tl.draw(); else tl.draw();
}

function select(id) {
  S.selected = id;
  buildObjList(); buildInspector(); frame(); tl.draw();
}

// ---------------------------------------------------------------- left panel
function buildLeft() {
  const ss = $('#setSel');
  ss.innerHTML = Object.entries(SETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  ss.onchange = () => {
    snap(true);
    S.project.set = ss.value;
    resetCamera(S.project);
    afterProjectChange(true);
  };
  renderCharChips();
  initAssets();
  const ap = $('#addProps');
  ap.innerHTML = Object.entries(PROP_TYPES).map(([k, v]) => `<button data-pt="${k}">+ ${v.label}</button>`).join('');
  ap.onclick = (e) => {
    const pt = e.target.dataset.pt; if (!pt) return;
    snap(true);
    const n = S.project.objects.filter((o) => o.kind === 'prop').length;
    const o = addObject(S.project, { type: pt, at: [-2 + (n % 6) * 2, 1.5], text: pt === 'text' ? 'BONK!' : undefined });
    S.selected = o.id; afterProjectChange(true);
  };
}

// ---------------------------------------------------------------- my assets (saved, reusable people and props; see library.js)
const ASSET_FIELDS = ['avatar', 'skin', 'hair', 'outfit', 'lower', 'elder', 'acc', 'legs', 'mannequin', 'glb', 'design', 'color', 'tint', 'stretch', 'gscale', 'anim', 'animSpeed', 'parts', 'preset', 'compose', 'size', 'roof', 'radius', 'breakable', 'pieces', 'solid', 'r', 'phys', 'text'];
function renderAssets() {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const list = listAssets();
  $('#myAssets').innerHTML = list.length ? list.map((a) => `<button data-as="${esc(a.name)}" title="Click to add, right-click to delete">+ ${esc(a.name)}</button>`).join('') : '<span class="tip">Select a person or prop, then Save selected.</span>';
}
function initAssets() {
  $('#myAssets').onclick = (e) => {
    const name = e.target.closest('button')?.dataset.as; const a = name && getAsset(name); if (!a) return;
    snap(true);
    const o = addObject(S.project, { ...(a.kind === 'prop' && !a.data.glb && !a.data.design ? { type: 'crate' } : {}), ...a.data, kind: a.kind === 'cast' ? 'critter' : 'prop', at: [-2 + (S.project.objects.length % 5), 1.5] });
    S.selected = o.id; afterProjectChange(true);
  };
  $('#myAssets').oncontextmenu = (e) => { const name = e.target.closest('button')?.dataset.as; if (!name) return; e.preventDefault(); if (confirm(`Delete the asset "${name}"?`)) { deleteAsset(name); renderAssets(); } };
  $('#asSave').onclick = () => {
    const ob = S.selected && findObject(S.project, S.selected); if (!ob) return toast('Select a person or prop first');
    const name = prompt('Save as asset named:', ob.name); if (!name) return;
    const data = {}; for (const k of ASSET_FIELDS) if (ob[k] != null) data[k] = ob[k];
    if (ob.type && ob.type !== 'glb' && ob.type !== 'custom') data.type = ob.type;
    const keys = S.project.tracks[ob.id] || {}, size = (ob.kind === 'critter' ? keys.scale : keys.s)?.[0]?.v;
    if (size != null) data[ob.kind === 'critter' ? 'scale' : 's'] = size;
    try { const r = saveAsset(name, ob.kind === 'critter' ? 'cast' : 'prop', JSON.parse(JSON.stringify(data))); renderAssets(); toast(r.kept ? `Saved. In a script: "asset":"${name}"` : 'Saved for this visit only (browser storage is blocked)'); } catch (e) { toast(e.message, 5000); }
  };
  $('#asExport').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(exportAssets(), null, 1)], { type: 'application/json' })); a.download = 'toonstudio-assets.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  $('#asImport').onclick = () => $('#asFile').click();
  $('#asFile').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const r = importAssets(JSON.parse(await f.text())); renderAssets(); toast(`Imported ${r.imported} asset(s)`); } catch (err) { toast(err.message, 5000); } };
  window.addEventListener('toon-assets', renderAssets);        // Claude changed the library through the live link
  renderAssets();
}

// ---------------------------------------------------------------- characters: library, add, designer
function loadLib() { try { return JSON.parse(localStorage.getItem('toonstudio.chars') || '{}'); } catch (e) { return {}; } }
function saveLib(l) { try { localStorage.setItem('toonstudio.chars', JSON.stringify(l)); } catch (e) { toast('Could not save to this browser (storage blocked)'); } }

function renderCharChips() {
  const ac = $('#addCritters');
  const lib = loadLib();
  ac.innerHTML =
    Object.entries(PRESETS).map(([k, v]) => `<button data-pre="${k}">+ ${v.label}</button>`).join('') +
    Object.entries(SPECIES).map(([k, v]) => `<button data-sp="${k}">+ ${v.label}</button>`).join('') +
    Object.keys(lib).map((k) => `<button data-my="${k.replace(/"/g, '&quot;')}" title="My character">★ ${k.replace(/</g, '&lt;')}</button>`).join('') +
    '<button data-design="1" class="primary" style="width:100%;margin-top:4px">✦ Design a character…</button>';
  ac.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.pre) addCharacter({ preset: d.pre });
    else if (d.sp) addCharacter({ species: d.sp });
    else if (d.my) { const dz = loadLib()[d.my]; if (dz) addDesign(dz); }
    else if (d.design) openDesigner(null);
  };
}

function addCharacter(spec) {
  snap(true);
  const n = S.project.objects.filter((o) => o.kind === 'critter').length;
  const o = addObject(S.project, { ...spec, at: [-6 + (n % 6) * 3, 1.5 + Math.floor(n / 6) * 2], face: spec.avatar ? 0 : 90 });
  S.selected = o.id; afterProjectChange(true);
  return o;
}
function addDesign(design) {
  if (design.prop) {
    snap(true);
    const n = S.project.objects.filter((o) => o.kind === 'prop').length;
    const o = addObject(S.project, { kind: 'prop', design, at: [-2 + (n % 6) * 2, 1.5] });
    S.selected = o.id; afterProjectChange(true); return o;
  }
  return addCharacter({ design });
}

async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg); return; } catch (e) { /* fall through */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
  ta.remove();
  if (ok) toast(okMsg);
  else { modal(`<h2>Copy this text</h2><p>Your browser blocked automatic copying. Select all and copy:</p><textarea id="cpTa" style="height:340px"></textarea><div class="mrow"><button id="cpClose" class="primary">Close</button></div>`); $('#cpTa').value = text; $('#cpTa').select(); $('#cpClose').onclick = closeModal; }
}

let pv = null;
function getPreview() {
  if (!pv) { const c = document.createElement('canvas'); c.width = 320; c.height = 360; pv = { canvas: c, stage: new Stage(c) }; pv.stage.setSize(320, 360); }
  return pv;
}
function renderPreview(design, rot) {
  const st = getPreview().stage;
  const proj = newProject('stage');
  addObject(proj, design.prop ? { kind: 'prop', design, id: 'pv', at: [0, 0] } : { design, id: 'pv', at: [0, 0], face: rot });
  for (const [k, v] of Object.entries({ cx: 0, cy: 2.6, cz: 10.5, tx: 0, ty: 1.7, tz: 0, fov: 36 })) setKey(proj, 'camera', k, 0, v);
  if (design.prop) setKey(proj, 'pv', 'ry', 0, rot);
  st.rebuild(proj);
  st.selected = null;
  st.render(proj, 0, { gizmos: false });
  return st.warnings || [];
}

function openDesigner(editId) {
  const editing = editId ? findObject(S.project, editId) : null;
  const start = editing && editing.design ? JSON.parse(JSON.stringify(editing.design)) : JSON.parse(JSON.stringify(STARTERS.human));
  modal(`<h2>${editing ? 'Edit design – ' + editing.name : 'Character designer'}</h2>
  <p>Any character, built from shapes on a shared skeleton, so every animation works on it. Press <b>Copy instructions for Claude</b>, paste them into a Claude chat with your character idea, then paste the JSON Claude returns below. The preview updates as you type.</p>
  <div class="dz">
    <div>
      <div class="mrow" style="justify-content:flex-start;margin:0 0 8px">
        <select id="dzStart"><option value="">Start from…</option>
          ${Object.keys(STARTERS).map((k) => `<option value="s:${k}">${k === 'blank' ? 'Blank (from scratch)' : 'Template: ' + k}</option>`).join('')}
          ${Object.entries(EXAMPLES).map(([k, v]) => `<option value="e:${k}">${v.label}</option>`).join('')}
          ${Object.entries(PRESETS).map(([k, v]) => `<option value="p:${k}">Preset: ${v.label}</option>`).join('')}
        </select>
        <button id="dzCopy">Copy instructions for Claude</button>
      </div>
      <textarea id="dzTa" spellcheck="false"></textarea>
      <div id="dzMsg" class="dzmsg"></div>
    </div>
    <div>
      <div id="pvHold"></div>
      <label class="pvrot">Turn <input type="range" id="pvRot" min="-180" max="180" value="25"></label>
      <h3 style="margin-top:12px">My characters</h3>
      <div id="dzLib" class="dzlib"></div>
    </div>
  </div>
  <div class="mrow"><button id="dzClose">Close</button><button id="dzSave">★ Save to My characters</button><button id="dzAdd" class="primary">${editing ? 'Update character' : 'Add to scene'}</button></div>`, true);
  const ta = $('#dzTa'), msg = $('#dzMsg');
  $('#pvHold').appendChild(getPreview().canvas);
  ta.value = JSON.stringify(start, null, 1);
  let design = start;
  const parse = () => { try { const d = JSON.parse(ta.value); if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('must be a JSON object'); return d; } catch (e) { return { error: e.message }; } };
  const update = () => {
    const d = parse();
    if (d.error && !d.parts && !d.template && !d.rig) { msg.className = 'dzmsg err'; msg.textContent = 'Not valid JSON yet: ' + d.error; return; }
    design = d;
    let w = [];
    try { w = renderPreview(d, +$('#pvRot').value); } catch (e) { msg.className = 'dzmsg err'; msg.textContent = 'Could not build: ' + e.message; return; }
    msg.className = 'dzmsg' + (w.length ? ' warn' : ' ok');
    msg.textContent = w.length ? w.slice(0, 4).join(' • ') : 'Looks good ✓';
  };
  let tmr; ta.oninput = () => { clearTimeout(tmr); tmr = setTimeout(update, 350); };
  $('#pvRot').oninput = update;
  $('#dzStart').onchange = (e) => {
    const [t, k] = e.target.value.split(':'); if (!k) return;
    const src = t === 's' ? STARTERS[k] : t === 'e' ? EXAMPLES[k].design : PRESETS[k].design;
    ta.value = JSON.stringify(src, null, 1); update(); e.target.value = '';
  };
  $('#dzCopy').onclick = () => copyText(BRIEF, 'Instructions copied – paste them into a Claude chat, then add your character idea');
  $('#dzClose').onclick = closeModal;
  const lib = () => {
    const l = loadLib(), box = $('#dzLib');
    const names = Object.keys(l);
    box.innerHTML = names.length ? names.map((n) => `<div class="dzitem"><a data-n="${n.replace(/"/g, '&quot;')}">${n.replace(/</g, '&lt;')}</a><button data-x="${n.replace(/"/g, '&quot;')}" title="Delete">✕</button></div>`).join('') : '<div class="empty">Nothing saved yet.</div>';
    box.onclick = (e) => {
      if (e.target.dataset.n) { ta.value = JSON.stringify(loadLib()[e.target.dataset.n], null, 1); update(); }
      else if (e.target.dataset.x) { const l2 = loadLib(); delete l2[e.target.dataset.x]; saveLib(l2); lib(); renderCharChips(); }
    };
  };
  lib();
  $('#dzSave').onclick = () => {
    const d = parse(); if (d.error && !d.parts && !d.template) return toast('Fix the JSON first');
    const l = loadLib(); l[d.name || 'Character'] = d; saveLib(l); lib(); renderCharChips(); toast(`Saved "${d.name || 'Character'}" to My characters`);
  };
  $('#dzAdd').onclick = () => {
    const d = parse();
    if (d.error && !d.parts && !d.template && !d.rig) return toast('That JSON is not valid yet: ' + d.error, 4000);
    closeModal();
    if (editing && editing.design) {
      snap(true); editing.design = d; editing.name = d.name || editing.name;
      afterProjectChange(true);
      if (stage.warnings.length) toast(stage.warnings[0], 5000);
    } else {
      addDesign(d);
      if (stage.warnings.length) toast(stage.warnings[0], 5000);
    }
  };
  update();
}

function buildObjList() {
  const ul = $('#objList');
  const items = [{ id: 'camera', name: 'Camera', c: '#8ab4ff' }, ...S.project.objects.map((o) => ({ id: o.id, name: o.name, c: o.kind === 'critter' ? o.body : '#c9b8ff', del: true }))];
  ul.innerHTML = items.map((i) => `<li data-id="${i.id}" class="${S.selected === i.id ? 'sel' : ''}"><span class="ic" style="background:${i.c}"></span><span class="nm">${i.name}</span>${i.del ? '<button class="x" data-del="1" title="Delete">✕</button>' : ''}</li>`).join('');
  ul.onclick = (e) => {
    const li = e.target.closest('li'); if (!li) return;
    if (e.target.dataset.del) {
      snap(true); removeObject(S.project, li.dataset.id);
      if (S.selected === li.dataset.id) S.selected = null;
      afterProjectChange(true); return;
    }
    select(li.dataset.id);
  };
  // motion dropdown matches selection
  const ms = $('#motionSel');
  const kind = S.selected ? kindOf(S.project, S.selected) : null;
  const so = S.selected ? findObject(S.project, S.selected) : null;
  const reg = kind === 'critter' ? (so && so.avatar ? ACTOR_MOTIONS : MOTIONS) : kind === 'prop' ? PROP_MOTIONS : {};
  ms.innerHTML = Object.entries(reg).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('') || '<option>(select an object)</option>';
}

// ---------------------------------------------------------------- inspector
let rows = [];
function buildInspector() {
  const body = $('#inspBody'), title = $('#inspTitle');
  rows = [];
  const id = S.selected;
  if (!id) { title.textContent = 'Inspector'; body.innerHTML = '<div class="empty">Select a character, prop or the camera.<br><br>Click one in the view or in the list.</div>'; return; }
  const kind = kindOf(S.project, id);
  const obj = findObject(S.project, id);
  title.textContent = kind === 'camera' ? 'Camera' : obj.name;
  let html = '';
  if (obj) {
    html += `<div class="field"><label>Name</label><input type="text" id="fName" value="${obj.name.replace(/"/g, '&quot;')}"></div>`;
    if (kind === 'critter' && obj.design) {
      const opts = TEMPLATE_PARAMS[obj.design.template] || {};
      for (const [k, v] of Object.entries(obj.design.params || {})) {
        const esc = (s) => String(s).replace(/"/g, '&quot;');
        if (typeof v === 'boolean') html += `<div class="field"><label>${k}</label><input type="checkbox" data-param="${k}" ${v ? 'checked' : ''}></div>`;
        else if (opts[k]) html += `<div class="field"><label>${k}</label><select data-param="${k}">${opts[k].map((o) => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`;
        else if (/^#[0-9a-f]{6}$/i.test(v)) html += `<div class="field"><label>${k}</label><input type="color" data-param="${k}" value="${v}"></div>`;
        else html += `<div class="field"><label>${k}</label><input type="text" data-param="${k}" value="${esc(v)}" placeholder="#rrggbb or empty"></div>`;
      }
      html += `<div class="field"><label>Design</label><span style="display:flex;gap:6px"><button id="fEditDesign">✎ Edit…</button><button id="fSaveDesign" title="Save to My characters">★ Save</button></span></div>`;
    } else if (kind === 'critter' && obj.avatar) {
      html += `<div class="field"><label>Person</label><select id="fAvatar">${(kit.catalog ? kit.catalog.avatars : [{ id: obj.avatar, name: obj.avatar }]).map((a) => `<option value="${a.id}" ${a.id === obj.avatar ? 'selected' : ''}>${a.name}</option>`).join('')}</select></div>`;
      const inf = kit.avatarInfo(obj.avatar);
      const opt = (list, cur, none) => `<option value="">${none}</option>` + list.map((k) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${k}</option>`).join('');
      html += `<div class="field"><label>Skin tone</label><select data-wd="skin">${opt(Object.keys(SKIN), obj.skin, '(original)')}</select></div>
      <div class="field"><label>Hair colour</label><select data-wd="hair">${opt(Object.keys(HAIR), obj.hair, '(original)')}</select></div>
      <div class="field"><label>Top fabric</label><select data-wd="outfit">${opt(FABRIC_NAMES, obj.outfit, '(original)')}</select></div>
      <div class="field"><label>Trousers/skirt</label><select data-wd="lower">${opt(FABRIC_NAMES, obj.lower, '(original)')}</select></div>
      <div class="field"><label>Elder</label><input type="checkbox" data-wd="elder" ${obj.elder ? 'checked' : ''} title="Grey hair and beard"></div>
      <div class="field"><label>Accessories</label><span style="display:flex;flex-wrap:wrap;gap:6px;font-size:11.5px">${ACCESSORIES.map((a) => `<label><input type="checkbox" data-acc="${a}" ${(obj.acc || []).includes(a) ? 'checked' : ''}> ${a}</label>`).join('')}</span></div>`;
      if (inf) html += `<div class="empty" style="font-size:11.5px">${inf.appearance}<br>Motion: use <b>+ Motion</b> (Walk, Say, Wave, Play clip…). Moving the sliders below only moves the person.</div>`;
    } else if (kind === 'critter') html += `<div class="field"><label>Body</label><input type="color" id="fBody" value="${obj.body}"></div><div class="field"><label>Belly</label><input type="color" id="fBelly" value="${obj.belly}"></div><div class="field"><label>Accent</label><input type="color" id="fAccent" value="${obj.accent}"></div>`;
    if (obj.type === 'text') html += `<div class="field"><label>Text</label><input type="text" id="fText" value="${(obj.text || '').replace(/"/g, '&quot;')}"></div>`;
    if (obj.type === 'ball') html += `<div class="field"><label>Color</label><input type="color" id="fColor" value="#${(obj.color || 0xe94b4b).toString(16).padStart(6, '0')}"></div>`;
  }
  const groups = {};
  for (const d of defsFor(kind)) { if (obj && obj.avatar && d.g !== 'Move') continue; (groups[d.g] || (groups[d.g] = [])).push(d); }
  let first = true;
  for (const [g, list] of Object.entries(groups)) {
    html += `<details class="grp" ${first || g === 'Position' || g === 'Move' ? 'open' : ''}><summary>${g}</summary>`;
    for (const d of list) {
      html += `<div class="row" data-ch="${d.id}"><label title="${d.label}">${d.label}</label><input type="range" min="${d.min}" max="${d.max}" step="${d.step}" value="${d.def}"><input class="num" type="number" step="${d.step}" value="${d.def}"><span class="kd" title="Keyed at playhead"></span></div>`;
    }
    html += '</details>';
    first = false;
  }
  if (obj && obj.avatar && !isChild(obj.avatar)) html += '<details class="grp" open><summary>Body and face shape</summary>' + SHAPES.map(([k, n]) => `<div class="field"><label>${n}</label><input type="range" min="-1" max="1" step="0.05" data-shape="${k}" value="${(obj.body && obj.body[k]) || 0}"></div>`).join('') + '</details>';
  body.innerHTML = html;
  body.querySelectorAll('[data-shape]').forEach((el) => { el.onchange = () => { snap(true); obj.body = { ...obj.body, [el.dataset.shape]: +el.value }; stage.rebuild(S.project); frame(); autosave(); }; });
  body.querySelectorAll('.row').forEach((r) => {
    const ch = r.dataset.ch, rng = r.querySelector('input[type=range]'), num = r.querySelector('.num');
    rows.push({ ch, rng, num, kd: r.querySelector('.kd') });
    const set = (v) => {
      snap();
      v = Number(v); if (!isFinite(v)) return;
      setKey(S.project, id, ch, cursor(), v, 'ease');
      frame(); tl.draw(); autosave();
    };
    rng.oninput = () => { num.value = (+rng.value).toFixed(2); set(rng.value); };
    num.onchange = () => { rng.value = num.value; set(num.value); };
    r.querySelector('label').ondblclick = () => { if (keyAt(S.project, id, ch, cursor())) { snap(true); const k = getKeys(S.project, id, ch); const i = k.findIndex((x) => Math.abs(x.t - cursor()) < 0.0006); k.splice(i, 1); if (!k.length) delete S.project.tracks[id][ch]; frame(); tl.draw(); } };
  });
  const bind = (sel, fn) => { const el = body.querySelector(sel); if (el) el.oninput = () => { snap(); fn(el.value); }; };
  bind('#fName', (v) => { obj.name = v || obj.name; buildObjList(); tl.draw(); autosave(); });
  body.querySelectorAll('[data-param]').forEach((el) => {
    const k = el.dataset.param;
    const apply = () => {
      snap();
      const v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.type === 'text' && v !== '' && !/^#[0-9a-f]{6}$/i.test(v) && !/^[a-z]+$/i.test(v)) return;
      obj.design.params[k] = v;
      stage.rebuild(S.project); frame(); autosave();
    };
    el.oninput = el.type === 'text' ? null : apply;
    el.onchange = apply;
  });
  const bEd = body.querySelector('#fEditDesign'); if (bEd) bEd.onclick = () => openDesigner(obj.id);
  const bSv = body.querySelector('#fSaveDesign'); if (bSv) bSv.onclick = () => { const l = loadLib(); l[obj.design.name || obj.name] = obj.design; saveLib(l); renderCharChips(); toast(`Saved "${obj.design.name || obj.name}" to My characters`); };
  const hex = (v) => parseInt(v.slice(1), 16);
  const recolor = (k) => (v) => { obj[k] = v; stage.rebuild(S.project); frame(); autosave(); };
  body.querySelectorAll('[data-wd]').forEach((el) => { el.onchange = () => { snap(true); const k = el.dataset.wd; const v = el.type === 'checkbox' ? el.checked : el.value; if (v) obj[k] = v; else delete obj[k]; stage.rebuild(S.project); frame(); autosave(); }; });
  body.querySelectorAll('[data-acc]').forEach((el) => { el.onchange = () => { snap(true); const set = new Set(obj.acc || []); if (el.checked) set.add(el.dataset.acc); else set.delete(el.dataset.acc); obj.acc = [...set]; if (!obj.acc.length) delete obj.acc; stage.rebuild(S.project); frame(); autosave(); }; });
  const fav = body.querySelector('#fAvatar'); if (fav) fav.onchange = () => { snap(true); obj.avatar = fav.value; stage.rebuild(S.project); frame(); autosave(); buildInspector(); };
  bind('#fBody', recolor('body')); bind('#fBelly', recolor('belly')); bind('#fAccent', recolor('accent'));
  bind('#fText', (v) => { obj.text = v; stage.rebuild(S.project); frame(); autosave(); });
  bind('#fColor', (v) => { obj.color = hex(v); stage.rebuild(S.project); frame(); autosave(); });
}

function refreshInspectorValues() {
  const id = S.selected;
  if (!id || !rows.length) return;
  const kind = kindOf(S.project, id);
  if (!kind) return;
  const pose = evalPose(S.project, id, kind, cursor());
  for (const r of rows) {
    const v = pose[r.ch];
    if (document.activeElement !== r.rng) r.rng.value = v;
    if (document.activeElement !== r.num) r.num.value = (+v).toFixed(2);
    r.kd.classList.toggle('k', !!keyAt(S.project, id, r.ch, cursor()));
  }
}

// ---------------------------------------------------------------- viewport interaction
const view = $('#view');
function ndc(e) {
  const r = view.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)];
}
let vdrag = null;
view.addEventListener('pointerdown', (e) => {
  if (S.exporting) return;
  const [x, y] = ndc(e);
  if (S.pendingMotion) {
    const g = stage.groundPoint(x, y);
    if (g) runPending([+g[0].toFixed(2), +g[1].toFixed(2)]);
    return;
  }
  const hit = stage.pick(S.project, x, y);
  if (hit) {
    if (hit !== S.selected) select(hit);
    view.setPointerCapture(e.pointerId);
    vdrag = { id: hit, moved: false };
  } else { select(null); }
});
view.addEventListener('pointermove', (e) => {
  if (!vdrag) return;
  const [x, y] = ndc(e), g = stage.groundPoint(x, y);
  if (!g) return;
  if (!vdrag.moved) { snap(true); vdrag.moved = true; }
  setKey(S.project, vdrag.id, 'px', cursor(), +g[0].toFixed(2), 'ease');
  setKey(S.project, vdrag.id, 'pz', cursor(), +g[1].toFixed(2), 'ease');
  frame(); tl.draw(); autosave();
});
view.addEventListener('pointerup', () => { vdrag = null; });

function setHint(msg) { const h = $('#hint'); h.textContent = msg || ''; h.style.display = msg ? 'block' : 'none'; }
function defaultHint() { setHint('Click a character to select • drag it to move • Space = play'); }

function runPending(to) {
  const pm = S.pendingMotion; S.pendingMotion = null; defaultHint();
  snap(true);
  const end = applyMotion(S.project, pm.id, pm.kind, pm.name, cursor(), { to });
  extendTo(end);
  S.t = Math.min(screenTime(S.project, end), S.project.duration);
  frame(); tl.draw(); autosave();
}

// ---------------------------------------------------------------- buttons
$('#bKey').onclick = () => {
  if (!S.selected) return toast('Select something first');
  snap(true);
  const kind = kindOf(S.project, S.selected);
  writePoseKeys(S.project, S.selected, kind, cursor(), evalPose(S.project, S.selected, kind, cursor()), 'ease');
  frame(); tl.draw(); autosave();
};
$('#bDelKey').onclick = () => {
  if (!S.selected) return;
  snap(true); removeAllKeysAt(S.project, S.selected, cursor());
  frame(); tl.draw(); autosave();
};
$('#bMotion').onclick = () => {
  if (!S.selected || S.selected === 'camera') return toast('Select a character or prop first');
  const kind = kindOf(S.project, S.selected);
  const name = $('#motionSel').value;
  const ob = findObject(S.project, S.selected);
  const reg = kind === 'critter' ? (ob && ob.avatar ? ACTOR_MOTIONS : MOTIONS) : PROP_MOTIONS;
  if (!reg[name]) return;
  if (name === 'say' && ob && ob.avatar) return openSay(ob);
  if (name === 'play' && ob && ob.avatar) return openClip(ob);
  if (reg[name].target) {
    S.pendingMotion = { id: S.selected, kind, name };
    setHint(`${reg[name].label.replace('…', '')}: click on the floor to choose where`);
    return;
  }
  snap(true);
  const end = applyMotion(S.project, S.selected, kind, name, cursor(), {});
  extendTo(end);
  S.t = Math.min(screenTime(S.project, end), S.project.duration);
  frame(); tl.draw(); autosave();
};
$('#bPlay').onclick = togglePlay;
$('#bStart').onclick = () => seek(0);
$('#bPrev').onclick = () => seek(S.t - 1 / S.project.fps);
$('#bNext').onclick = () => seek(S.t + 1 / S.project.fps);
$('#bLoop').onclick = () => { S.loop = !S.loop; $('#bLoop').classList.toggle('on', S.loop); };
$('#bLoop').classList.add('on');
$('#projName').oninput = (e) => { S.project.name = e.target.value; autosave(); };
$('#fpsSel').onchange = (e) => { S.project.fps = +e.target.value; tl.draw(); autosave(); };
$('#durIn').onchange = (e) => { S.project.duration = Math.max(1, Math.min(120, +e.target.value || 8)); tl.draw(); autosave(); };
$('#sizeSel').onchange = (e) => { const [w, h] = e.target.value.split('x').map(Number); S.project.width = w; S.project.height = h; applySize(); frame(); autosave(); };
$('#twosChk').onchange = (e) => { S.project.twos = e.target.checked; autosave(); };
$('#btnNew').onclick = () => { if (!confirm('Start a new empty project? Unsaved changes are lost.')) return; snap(true); S.project = newProject('kitchen'); S.selected = null; S.t = 0; S.film.reset(S.project); setSource(null); afterProjectChange(true); };
$('#btnDemo').onclick = () => loadScript(DEMO);
$('#btnSave').onclick = () => (S.scenes.length > 1 ? saveFilm(S.film.all(), S.sceneIdx, sourceEdited() ? null : S.lastScript) : saveProject(S.project));
$('#btnOpen').onclick = () => $('#fileOpen').click();
// open a parsed project or film file (the Open button, and the MCP project tool); returns { scenes, name }
function openProjectData(p, label) {
  if (p.format === 'toonfilm' && Array.isArray(p.scenes) && p.scenes.length) {
    S.scenes = p.scenes; S.sceneIdx = Math.min(p.idx || 0, p.scenes.length - 1); S.project = S.scenes[S.sceneIdx]; S.selected = null; S.t = 0; S.history.length = 0;
    setSource(p.source); afterProjectChange(true); toast('Opened film ' + label + ' (' + p.scenes.length + ' scenes)'); prepareVoices(false);
    return { scenes: p.scenes.length, name: S.scenes[0].name };
  }
  if (!p.objects || !p.tracks) throw new Error('Not a ToonStudio project');
  snap(true); S.project = p; S.film.reset(p); setSource(null); S.selected = null; S.t = 0; afterProjectChange(true); toast('Opened ' + label); prepareVoices(false);
  return { scenes: 1, name: p.name };
}
// the whole film as one saveable object (keeps manual edits; carries the source script only while it is still accurate)
function snapshotFilm() {
  const clean = S.film.all().map((p) => { const c = { ...p }; delete c.warnings; return c; });
  return { format: 'toonfilm', idx: S.sceneIdx, scenes: clean, ...(!sourceEdited() && S.lastScript ? { source: S.lastScript } : {}) };
}
$('#fileOpen').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { const text = await f.text(); await monitor.activity.during('Building the scenes from ' + f.name + '…', () => openProjectData(JSON.parse(text), f.name)); } catch (err) { toast('Could not open: ' + err.message, 4000); }
  e.target.value = '';
};

function loadScript(script) {
  try {
    snap(true);
    const { projects, warnings } = runAny(script);
    S.scenes = projects; S.sceneIdx = 0; S.project = projects[0]; S.selected = null; S.t = 0;
    setSource(script); afterProjectChange(true);
    prepareFilmVoices();
    const all = [...warnings, ...(stage.warnings || [])];
    toast(all.length ? `Loaded with ${all.length} warning(s): ${all[0]}` : `Loaded "${S.project.name}"${S.scenes.length > 1 ? ' (' + S.scenes.length + ' scenes)' : ''}`, all.length ? 6000 : 2200);
    return true;
  } catch (e) { toast('Script error: ' + e.message, 5000); return false; }
}

// ---------------------------------------------------------------- modals
function modal(html, wide) { $('#modalBox').className = wide ? 'wide' : ''; $('#modalBox').innerHTML = html; $('#modalBox').onclick = null; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; $('#modalBox').innerHTML = ''; }
$('#modal').addEventListener('pointerdown', (e) => { if (e.target.id === 'modal' && !S.exporting) closeModal(); });

// one switch for the whole film: the lively cartoon pass (lively.js)
const livelyBtn = document.createElement('button');
const livelyLabel = () => { livelyBtn.textContent = 'Lively: ' + (S.project && S.project.lively === false ? 'off' : 'on'); };
livelyBtn.title = 'Cartoon look and living characters, for every scene'; livelyBtn.textContent = 'Lively: on';
livelyBtn.onclick = () => { const on = S.project.lively === false; for (const p of S.scenes && S.scenes.length ? S.scenes : [S.project]) p.lively = on; livelyLabel(); stage.rebuild(S.project); frame(); autosave(); };
$('#btnScript').before(livelyBtn);
$('#btnScript').addEventListener('pointerenter', livelyLabel); livelyBtn.addEventListener('pointerenter', livelyLabel);

$('#btnScript').onclick = () => {
  const motions = Object.keys(MOTIONS).join(', '), pm = Object.keys(PROP_MOTIONS).join(', ');
  modal(`<h2>Scene Script</h2>
  <p>A scene is plain JSON, so Claude can write one for you from a story idea. Paste it here and press Build. Cast members can be a <code>"preset"</code>, a <code>"template"</code> + <code>"params"</code>, or a full custom <code>"design"</code> (see the Character designer).<br>
  <b>Character motions:</b> ${motions}<br><b>Prop motions:</b> ${pm}<br>
  <b>Sets:</b> ${Object.keys(SETS).join(', ')} &nbsp; <b>Species:</b> ${Object.keys(SPECIES).join(', ')} &nbsp; <b>Props:</b> ${Object.keys(PROP_TYPES).join(', ')}<br>
  Positions are [x, z] on the floor (x = left/right, z = toward camera). Facing: 90 = right, -90 = left, 0 = toward camera.<br>
  Extras: <code>{"do":"set","ch":{"mouth":1},"dur":0.3}</code> sets raw channels; camera commands use <code>"who":"camera"</code> with <code>"do":"cut"|"move"|"shake"</code>.</p>
  <textarea id="scriptTa" spellcheck="false"></textarea>
  <div class="mrow"><button id="scCopy" style="margin-right:auto">Copy instructions for Claude</button><button id="scCancel">Cancel</button><button id="scBuild" class="primary">Build scene</button></div>`);
  $('#scriptTa').value = JSON.stringify(S.lastScript || JSON.parse(SCRIPT_HELP), null, 1);
  $('#scCancel').onclick = closeModal;
  $('#scCopy').onclick = () => copyText(SCENE_BRIEF, 'Instructions copied – paste into a Claude chat and add your story');
  $('#scBuild').onclick = () => {
    let sc;
    try { sc = JSON.parse($('#scriptTa').value); } catch (e) { return toast('That is not valid JSON: ' + e.message, 5000); }
    monitor.activity.during('Building the scenes…', () => { if (loadScript(sc)) closeModal(); });   // stays open if the script is wrong
  };
};

$('#btnExport').onclick = () => {
  const p = S.project, frames = Math.round(p.duration * p.fps), webm = bestWebmType();
  modal(`<h2>Export</h2><p>${p.width}×${p.height} • ${p.fps} fps • ${p.duration}s • ${frames} frames${p.twos ? ' • on twos' : ''}</p>
  <div class="opt" data-x="mp4"><div><b>Video (MP4) – recommended${S.scenes && S.scenes.length > 1 ? ' – whole film, ' + S.scenes.length + ' scenes' : ''}</b><span>${mp4Supported() ? 'Rendered frame by frame on your device with sound (H.264 + AAC). Exact timing, plays everywhere, upload-ready for Facebook and YouTube. The tab may stay in the background. Browser voices are not included; use Kokoro or voice files.' : 'Needs a recent Chrome or Edge (WebCodecs). Use WebM or PNG here.'}</span></div></div>
  <div class="opt" data-x="webm"><div><b>Video (WebM)</b><span>${webm ? 'Records in real time in your browser. Keep this tab visible while it runs. Plays in any browser/VLC; convert to MP4 with ffmpeg or any converter.' : 'Not supported by this browser. Use the PNG sequence.'}</span></div></div>
  <div class="opt" data-x="png"><div><b>PNG sequence (.zip) – best quality</b><span>Every frame as a lossless image, plus a ready-made ffmpeg command for MP4. Best for editing in CapCut/Premiere/DaVinci.</span></div></div>
  <div class="opt" data-x="still"><div><b>Current frame (PNG)</b><span>One still image at the playhead.</span></div></div>
  <div class="mrow"><button id="exCancel">Close</button></div>`);
  $('#exCancel').onclick = closeModal;
  $('#modalBox').onclick = (e) => { const o = e.target.closest('.opt'); if (o) doExport(o.dataset.x).catch(() => {}); };
};

// hooks (all optional): { progress(frac, msg), ac: AbortController }. Used by the Export dialog and by Claude's export jobs.
async function doExport(kind, hooks = {}) {
  if (S.exporting) throw new Error('An export is already running. Cancel it first.');
  if (kind === 'still') { await exportStill(stage, S.project, S.t); frame(); closeModal(); return { file: 'still' }; }
  if (kind === 'webm' && !bestWebmType()) { toast('WebM recording is not supported here. Use PNG sequence.', 4000); throw new Error('WebM recording is not supported in this browser'); }
  if (kind === 'mp4' && !mp4Supported()) { toast('MP4 export needs a recent Chrome or Edge. Use WebM or PNG.', 4500); throw new Error('MP4 export needs a recent Chrome or Edge (WebCodecs)'); }
  const ac = hooks.ac || new AbortController();
  // whatever is awaited inside an export can be abandoned the moment Cancel is pressed (even a stuck download)
  const gone = new Promise((_, rej) => { const f = () => rej(new Error('cancelled')); if (ac.signal.aborted) f(); else ac.signal.addEventListener('abort', f, { once: true }); });
  gone.catch(() => {});
  const guard = (pr) => Promise.race([pr, gone]);
  const faults = motionCheck(S.project);                     // re-checked here so hand edits are covered too
  if (faults.length) { toast(`${faults.length} motion problem(s): ${faults[0]}`, 8000); console.warn(faults.join('\n')); }
  S.exporting = true; S.playing = false; S.exportAC = ac;
  // Browser voices cannot be rendered to a file, so for WebM we record the tab's own sound while the video records.
  let tabStream = null, browserVoiceNote = '', failure = null, mp4r = null;
  if (kind === 'webm' && hasBrowserVoices(S.project) && navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
    try {
      toast('Next: choose THIS tab and tick "Share tab audio" so the browser voices are recorded', 5000);
      tabStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true, preferCurrentTab: true, selfBrowserSurface: 'include', systemAudio: 'exclude' });
      tabStream.getVideoTracks().forEach((t) => t.stop());
      if (!tabStream.getAudioTracks().length) { tabStream = null; browserVoiceNote = ' Browser voices were NOT recorded (tab audio was not shared) - use Kokoro or a voice file for exported audio.'; }
    } catch (e) { tabStream = null; browserVoiceNote = ' Browser voices were NOT recorded (tab audio capture was declined).'; }
  }
  modal(`<h2>${kind === 'webm' ? 'Recording video' : kind === 'mp4' ? 'Rendering MP4' : 'Rendering frames'}</h2><p id="exMsg">Starting…</p><div class="bar"><i id="exBar"></i></div><div class="mrow"><button id="exStop">Cancel</button></div>`);
  $('#exStop').onclick = () => { $('#exStop').textContent = 'Cancelling…'; ac.byUser = true; ac.abort(); };
  const prog = (f, m) => { const b = $('#exBar'), t = $('#exMsg'); if (b) b.style.width = (Math.max(0, Math.min(1, f)) * 100).toFixed(1) + '%'; if (t) t.textContent = m; if (hooks.progress) hooks.progress(f, m); };
  applySize(true);
  try {
    if (kind === 'mp4') await guard(prepareFilmVoices((m) => prog(0, m), ac.signal));      // every scene, then re-time to the real speech lengths
    else await guard(prepareAll(S.project, (m) => prog(0, m), ac.signal));
    await guard(stage.ensurePhysics(S.project));
    if (kind === 'mp4') {
      mp4r = await guard(S.film.exportMp4(prog, ac.signal));
    } else if (kind === 'webm') {
      const au = tabStream ? { tabStream, live: () => startAudio(S.project, 0) } : { buffer: await mixToBuffer(S.project) };
      try { await exportWebM(stage, S.project, prog, ac.signal, au); } finally { if (tabStream) stopAudio(); }
    } else await exportPNGSequence(stage, S.project, prog, ac.signal);
    const wav = (kind === 'webm' || kind === 'mp4') ? null : await mixToWav(S.project);
    if (wav) { saveBlob(wav, `${S.project.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'cartoon'}_audio.wav`); toast('Export finished – video and audio (.wav) downloaded. Join them in CapCut/DaVinci, or: ffmpeg -i video.webm -i audio.wav -c:v copy -c:a aac out.mp4', 9000); }
    else if (kind === 'mp4') toast('MP4 saved to your downloads' + (mp4r && mp4r.silent ? ' (this browser could not encode audio, so it is silent)' : ' with its sound inside.') + (hasBrowserVoices(S.project) ? ' Browser voices are not in MP4 files: use Kokoro or voice files.' : ''), 7000);
    else toast(kind === 'webm' ? 'Export finished – the .webm has its sound inside.' + browserVoiceNote : 'Export finished – check your downloads', browserVoiceNote ? 9000 : 4000);
  } catch (e) { failure = e; toast(e.message === 'cancelled' ? 'Export cancelled' : 'Export failed: ' + e.message, 4500); }
  S.exporting = false; S.exportAC = null;
  applySize(false); frame(); closeModal();
  if (failure) throw failure;
  return { file: kind, silent: !!(mp4r && mp4r.silent), voices: S.voice };
}

// ---------------------------------------------------------------- playback + keys
let last = 0;
function togglePlay() {
  S.playing = !S.playing;
  $('#bPlay').textContent = S.playing ? '⏸' : '▶';
  if (S.playing) { if (S.t >= S.project.duration - 0.01) S.t = 0; last = performance.now(); startAudio(S.project, S.t); requestAnimationFrame(loop); }
  else stopAudio();
}
// next scene: hold the last picture while it is built, then carry straight on (no stop, no blank frame)
async function playOn() {
  const cv = stage.renderer.domElement, hold = document.createElement('img'), r = cv.getBoundingClientRect();
  stage.render(S.project, S.project.duration, { gizmos: false });
  hold.src = cv.toDataURL('image/jpeg', 0.92);
  hold.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:40;pointer-events:none;transition:opacity .35s`;
  document.body.appendChild(hold);
  try {
    await S.film.go((S.sceneIdx + 1) % S.scenes.length);
    await prepareAll(S.project, () => {});
    await Promise.allSettled([...kit.gltf.values()]);
    if (!S.playing) { S.playing = true; $('#bPlay').textContent = '⏸'; }
    S.t = 0; stage.render(S.project, 0); startAudio(S.project, 0); last = performance.now(); requestAnimationFrame(loop);
  } finally { hold.style.opacity = '0'; setTimeout(() => hold.remove(), 400); }
}
function loop(now) {
  if (!S.playing) { $('#bPlay').textContent = '▶'; stopAudio(); return; }
  S.t += (now - last) / 1000; last = now;
  if (S.t >= S.project.duration && S.film && S.scenes.length > 1 && (S.loop || S.sceneIdx < S.scenes.length - 1)) { playOn(); return; }
  if (S.t >= S.project.duration) {
    if (S.loop) { S.t = 0; startAudio(S.project, 0); } else { S.t = S.project.duration; S.playing = false; $('#bPlay').textContent = '▶'; stopAudio(); }
  }
  const tp = S.project.twos ? Math.floor(S.t * S.project.fps / 2) * 2 / S.project.fps : S.t;
  stage.selected = S.selected;
  stage.render(S.project, tp);
  $('#timeRead').textContent = `${S.t.toFixed(2)}s  f${Math.round(S.t * S.project.fps)}`;
  tl.draw();
  requestAnimationFrame(loop);
}

addEventListener('keydown', (e) => {
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range') return;
  if (!$('#modal').hidden) { if (e.key === 'Escape' && !S.exporting) closeModal(); return; }
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'Home') seek(0);
  else if (e.key === ',') seek(S.t - 1 / S.project.fps);
  else if (e.key === '.') seek(S.t + 1 / S.project.fps);
  else if (e.key === 'k' || e.key === 'K') $('#bKey').click();
  else if (e.key === 'Delete' || e.key === 'Backspace') $('#bDelKey').click();
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  else if (e.key === 'Escape' && S.pendingMotion) { S.pendingMotion = null; defaultHint(); }
});

// ---------------------------------------------------------------- timeline
const tl = new Timeline($('#tl'), {
  getState: () => S,
  seek: (t, quiet) => seek(t, quiet),
  select: (id) => { if (id !== S.selected) select(id); },
  moveKeys: (id, a, b) => { snap(true); moveKeysAt(S.project, id, a, b); seek(screenTime(S.project, b)); autosave(); },
});
new ResizeObserver(() => tl.resize()).observe($('#tl'));

// ---------------------------------------------------------------- realistic mode: asset kit, voices, sound
// Re-time the whole script once real speech lengths are known. Keeps every scene of a film and the scene being viewed.
// (The old code re-ran a film script as if it were ONE scene, which replaced the film with an empty kitchen.)
function retimeFromScript() {
  if (!S.lastScript || S.exporting) return false;
  if (sourceEdited()) return false;                                            // the film was edited by hand since: leave it alone
  const keep = S.sceneIdx || 0;
  const { projects } = runAny(S.lastScript);
  S.scenes = projects; S.sceneIdx = Math.min(keep, projects.length - 1); S.project = projects[S.sceneIdx];
  S.sourceMark = fingerprint();
  afterProjectChange(true);
  return true;
}
const hasSpeech = (p) => Object.values(p.speech || {}).some((l) => l.some((e) => e.voice === 'kokoro' || e.file)) || (p.audio || []).length;
S.voice = { state: 'idle', msg: '' };
let voiceRun = 0;
// Prepare the voices and sounds of EVERY scene (not only the one on screen), then re-time the script. Never throws.
function prepareFilmVoices(onMsg, signal) {
  const me = ++voiceRun, mine = (v) => { if (me === voiceRun) S.voice = v; };       // only the newest run reports status
  return (async () => {
    if (S.film) S.film.commit();
    const scenes = S.scenes.slice();
    if (!scenes.some(hasSpeech)) { mine({ state: 'ready', msg: 'no voices needed' }); return []; }
    mine({ state: 'preparing', msg: 'starting' });
    const say = (m) => { if (me === voiceRun) S.voice.msg = m; onMsg ? onMsg(m) : toast(m, 20000); };
    const before = cache.size; const errs = [];
    try {
      for (const p of scenes) { errs.push(...await prepareAll(p, say, signal)); await prepareSceneAudio(p); }
      if (cache.size !== before) retimeFromScript();
      mine(errs.length ? { state: 'failed', msg: errs[0] } : { state: 'ready', msg: 'voices ready' });
      if (!onMsg) toast(errs.length ? 'Voice problem: ' + errs[0] : 'Voices ready', errs.length ? 7000 : 1500);
    } catch (e) { mine({ state: e.message === 'cancelled' ? 'idle' : 'failed', msg: e.message }); if (!onMsg && e.message !== 'cancelled') toast('Voice problem: ' + e.message, 7000); }
    return errs;
  })();
}
async function prepareVoices(rerun) {
  const has = hasSpeech(S.project);
  if (!has) return;
  const before = cache.size;
  try {
    const errs = await prepareAll(S.project, (m) => toast(m, 20000));
    await prepareSceneAudio(S.project);
    if (rerun && cache.size !== before) retimeFromScript();
    if (errs.length) toast('Voice problem: ' + errs[0], 7000); else toast('Voices ready', 1500);
  } catch (e) { toast('Voice problem: ' + e.message, 7000); }
}

function renderKit() {
  $('#kitStatus').textContent = kit.status + (kit.catalog ? '' : '. Realistic people need the AssetKit folder.');
  $('#addPeople').innerHTML = kit.catalog ? kit.catalog.avatars.map((a) => `<button data-av="${a.id}" title="${a.appearance.replace(/"/g, '')}">+ ${a.name}</button>`).join('') : '';
  $('#addKitProps').innerHTML = kit.catalog ? kit.catalog.props.map((a) => `<button data-gp="${a.id}" title="${a.name}">${a.name}</button>`).join('') : '';
}
let kitRebuild = null;
wardrobe.onDone = () => frame();
kit.onChange = () => { clearTimeout(kitRebuild); kitRebuild = setTimeout(() => { stage.rebuild(S.project); frame(); }, 120); };
$('#btnKit').onclick = () => $('#kitDir').click();
$('#kitDir').onchange = async (e) => {
  const ok = await kit.loadFolder(e.target.files); e.target.value = '';
  renderKit();
  if (ok) { stage.rebuild(S.project); frame(); toast(kit.status); prepareVoices(false); } else toast(kit.status, 6000);
};
$('#addPeople').onclick = (e) => { const b = e.target.closest('button'); if (b && b.dataset.av) addCharacter({ avatar: b.dataset.av }); };
$('#addKitProps').onclick = (e) => {
  const b = e.target.closest('button'); if (!b || !b.dataset.gp) return;
  snap(true);
  const n = S.project.objects.filter((o) => o.kind === 'prop').length;
  const o = addObject(S.project, { glb: b.dataset.gp, at: [-4 + (n % 5) * 2.5, -1 - Math.floor(n / 5) * 2], gscale: 2 });
  S.selected = o.id; afterProjectChange(true);
};
$('#btnRealBrief').onclick = () => copyText(realBrief(), 'Realistic-mode instructions copied – paste into a Claude chat and add your story');

function buildSoundList() {
  const ul = $('#soundList'); if (!ul) return;
  const items = [];
  (S.project.audio || []).forEach((a, i) => items.push({ k: 'a', i, txt: `♪ ${a.t.toFixed(1)}s ${a.id || (a.path || '').split('/').pop()}${a.loop ? ' (loop)' : ''}` }));
  for (const [id, l] of Object.entries(S.project.speech || {})) l.forEach((e, i) => { if (e.text || e.file) items.push({ k: 's', id, i, txt: `💬 ${e.t.toFixed(1)}s ${(findObject(S.project, id) || {}).name || id}: ${e.text || e.file}` }); });
  ul.innerHTML = items.map((x) => `<li data-k="${x.k}" data-id="${x.id || ''}" data-i="${x.i}"><span class="nm" title="${x.txt.replace(/"/g, '')}">${x.txt.replace(/</g, '&lt;')}</span><button class="x" title="Remove">✕</button></li>`).join('');
  ul.onclick = (e) => {
    const li = e.target.closest('li'); if (!li || !e.target.classList.contains('x')) return;
    snap(true);
    if (li.dataset.k === 'a') S.project.audio.splice(+li.dataset.i, 1); else S.project.speech[li.dataset.id].splice(+li.dataset.i, 1);
    buildSoundList(); autosave(); if (S.playing) startAudio(S.project, S.t);
  };
}

$('#btnVoiceFile').onclick = () => $('#audioFile').click();
$('#audioFile').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const d = await importAudioFile(f); toast(`Imported ${f.name} (${d.toFixed(1)}s). Use it with Say… > Audio file, or in a script: "file":"${f.name}"`, 7000); }
  catch (err) { toast('Could not read that audio file: ' + err.message, 5000); }
};

$('#btnVideoFile').onclick = () => $('#videoFile').click();
$('#videoFile').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  toast('Reading ' + f.name + '…', 20000);
  try { const v = await importVideoFile(f); toast(`Imported ${f.name} (${v.dur.toFixed(1)}s${v.audio ? ', with sound' : ', no sound track'}). In a script: "backdrop":{"video":"${f.name}"} or a cut-in scene "clip":{"video":"${f.name}","from":0,"to":5}`, 9000); frame(); }
  catch (err) { toast('Could not import that video: ' + err.message, 6000); }
};
function extendTo(actionEnd) { const end = screenTime(S.project, actionEnd); if (end > S.project.duration) { S.project.duration = Math.ceil(end * 2) / 2; $('#durIn').value = S.project.duration; } }

function openSay(ob) {
  const bv = browserVoices();
  modal(`<h2>Say something – ${ob.name}</h2>
  <p>Lip-sync, a matching talking gesture and the face expression are added at the playhead (${S.t.toFixed(1)}s).</p>
  <div class="fld"><label>Words</label><textarea id="sayText" class="sm" placeholder="Good morning everyone, welcome to the show."></textarea></div>
  <div class="fld"><label>Voice</label><select id="sayVoice">
    <option value="browser">Browser voice (this device – preview only, not in exported audio)</option>
    <option value="kokoro">Neural voice (Kokoro – downloads once, can be exported)</option>
    <option value="elevenlabs">ElevenLabs (your account, can be exported)</option>
    <option value="file">Audio file (recorded or generated, e.g. Nigerian-accent voice)</option></select></div>
  <div class="fld" id="rowElevenV" hidden><label>Voice name or id</label><input type="text" id="sayEleven" placeholder="the voice's name in ElevenLabs"></div>
  <div class="fld" id="rowElevenK" hidden><label>API key</label><input type="password" id="sayElevenKey" placeholder="kept in this browser only"></div>
  <div class="fld" id="rowBrowser"><label>Browser voice</label><select id="sayBrowser"><option value="">Default</option>${bv.map((v) => `<option value="${v.name.replace(/"/g, '')}">${v.name} (${v.lang})</option>`).join('')}</select></div>
  <div class="fld" id="rowKokoro" hidden><label>Neural voice</label><select id="sayKokoro">${KOKORO_VOICES.map((v) => `<option value="${v[0]}">${v[1]}</option>`).join('')}</select></div>
  <div class="fld" id="rowFile" hidden><label>File name</label><input type="text" id="sayFile" placeholder="line1.wav (import it first, or put it in the kit's dialogue folder)"></div>
  <div class="fld"><label>Mood</label><select id="sayMood"><option value="">Neutral</option>${MOOD_NAMES.map((m) => `<option>${m}</option>`).join('')}</select></div>
  <div class="mrow"><button id="syCancel">Cancel</button><button id="syAdd" class="primary">Add line</button></div>`);
  const sync = () => { const v = $('#sayVoice').value; $('#rowBrowser').hidden = v !== 'browser'; $('#rowKokoro').hidden = v !== 'kokoro'; $('#rowFile').hidden = v !== 'file'; $('#rowElevenV').hidden = $('#rowElevenK').hidden = v !== 'elevenlabs'; };
  try { $('#sayElevenKey').value = localStorage.getItem('toon.elevenKey') || ''; } catch (e) { /* storage blocked */ }
  $('#sayVoice').onchange = sync; sync();
  $('#syCancel').onclick = closeModal;
  $('#syAdd').onclick = () => {
    const v = $('#sayVoice').value, text = $('#sayText').value.trim();
    if (v !== 'file' && !text) return toast('Type the words first');
    if (v === 'file' && !$('#sayFile').value.trim()) return toast('Type the audio file name');
    snap(true);
    const o = { text, mood: $('#sayMood').value || undefined };
    if (v === 'elevenlabs') {
      if (!$('#sayEleven').value.trim()) return toast('Type the ElevenLabs voice name');
      try { localStorage.setItem('toon.elevenKey', $('#sayElevenKey').value.trim()); } catch (e) { /* storage blocked */ }
    }
    if (v === 'file') o.file = $('#sayFile').value.trim(); else if (v === 'elevenlabs') { o.voice = v; o.voiceName = $('#sayEleven').value.trim(); } else { o.voice = v; o.voiceName = v === 'kokoro' ? $('#sayKokoro').value : $('#sayBrowser').value; }
    try {
      const end = applyMotion(S.project, ob.id, 'critter', 'say', cursor(), o);
      extendTo(end); closeModal(); S.t = Math.min(S.t, S.project.duration);
      afterProjectChange(false); tl.draw(); prepareVoices(false);
    } catch (err) { toast(err.message, 5000); }
  };
}

function openClip(ob) {
  const names = kit.catalog ? kit.clipNames(kit.avatarInfo(ob.avatar)?.anims || 'm') : [];
  if (!names.length) return toast('Load the asset kit first to see the motion clips', 4000);
  modal(`<h2>Play a motion clip – ${ob.name}</h2>
  <p>Real motion-capture clips. Long ones (talking, idles, dances) loop for as long as you set.</p>
  <div class="fld"><label>Clip</label><select id="clSel">${names.map((n) => { const i = clipInfo(n, kit.avatarInfo(ob.avatar)?.anims || 'm'); return `<option value="${n}">${n} (${i ? i.dur.toFixed(1) : '?'}s)</option>`; }).join('')}</select></div>
  <div class="fld"><label>Seconds</label><input type="number" id="clDur" value="4" min="0.5" max="60" step="0.5"></div>
  <div class="fld"><label>Loop</label><input type="checkbox" id="clLoop" checked></div>
  <div class="mrow"><button id="clCancel">Cancel</button><button id="clAdd" class="primary">Add at playhead</button></div>`);
  $('#clCancel').onclick = closeModal;
  $('#clAdd').onclick = () => {
    snap(true);
    const end = applyMotion(S.project, ob.id, 'critter', 'play', cursor(), { clip: $('#clSel').value, dur: +$('#clDur').value || 4, loop: $('#clLoop').checked });
    extendTo(end); closeModal(); afterProjectChange(false); tl.draw();
  };
}

function openSound(kind) {
  if (!kit.catalog) return toast('Load the asset kit first', 3500);
  const list = kit.catalog.audio.filter((a) => a.kind === kind);
  modal(`<h2>${kind === 'music' ? 'Add music' : 'Add a sound effect'}</h2>
  <p>Click a sound to select it, ▶ to hear it. It starts at the playhead (${S.t.toFixed(1)}s).${kind === 'music' ? ' Music is credited in the kit\'s CREDITS file; put the credit line in your video description.' : ''}</p>
  <div class="snd" id="sndList">${list.map((a, i) => `<div data-i="${i}"><button data-pv="${i}" title="Preview">▶</button><span>${a.name}</span><small>${a.mood || a.tag || ''} ${a.dur ? a.dur.toFixed(0) + 's' : ''}</small></div>`).join('')}</div>
  <div class="fld"><label>Volume</label><input type="number" id="sndVol" value="${kind === 'music' ? 0.3 : 0.8}" min="0.05" max="1" step="0.05"></div>
  <div class="fld"><label>Loop</label><input type="checkbox" id="sndLoop" ${kind === 'music' ? 'checked' : ''}></div>
  <div class="mrow"><button id="sdCancel">Cancel</button><button id="sdAdd" class="primary">Add</button></div>`);
  let sel = -1, pv = null;
  $('#sndList').onclick = async (e) => {
    const b = e.target.closest('button[data-pv]');
    const row = e.target.closest('[data-i]'); if (!row) return;
    sel = +row.dataset.i; $('#sndList').querySelectorAll('div').forEach((d) => d.classList.toggle('sel', d === row));
    if (b) {
      try {
        if (pv) { try { pv.stop(); } catch (er) { /* ignore */ } }
        const buf = await loadKitAudio(list[sel].file), c = audioCtx(); pv = c.createBufferSource(); pv.buffer = buf; pv.connect(c.destination); pv.start();
        setTimeout(() => { try { pv.stop(); } catch (er) { /* ignore */ } }, 8000);
      } catch (er) { toast('Could not play: ' + er.message, 4000); }
    }
  };
  $('#sdCancel').onclick = () => { if (pv) { try { pv.stop(); } catch (er) { /* ignore */ } } closeModal(); };
  $('#sdAdd').onclick = () => {
    if (sel < 0) return toast('Pick a sound first');
    snap(true);
    (S.project.audio || (S.project.audio = [])).push({ t: +cursor().toFixed(2), id: list[sel].id, vol: +$('#sndVol').value, loop: $('#sndLoop').checked });
    if (pv) { try { pv.stop(); } catch (er) { /* ignore */ } }
    closeModal(); buildSoundList(); autosave(); prepareVoices(false);
  };
}
$('#btnMusic').onclick = () => openSound('music');
$('#btnSfx').onclick = () => openSound('sfx');
if ('speechSynthesis' in window) speechSynthesis.getVoices();

// ---------------------------------------------------------------- boot
buildLeft();
let booted = false;
try {
  const saved = localStorage.getItem('toonstudio.project');
  if (saved) { const p = JSON.parse(saved); if (p && p.objects && p.tracks) { S.project = p; booted = true; } }
  const sc = localStorage.getItem('toonstudio.script'); if (sc) { S.lastScript = JSON.parse(sc); }
  const fl = localStorage.getItem('toonstudio.film');
  if (fl && booted) { const f = JSON.parse(fl); if (f && Array.isArray(f.scenes) && f.scenes.length > 1) { S.savedFilm = f; } }
} catch (e) { /* ignore */ }

// ---------------------------------------------------------------- live link (Claude <-> this page)
async function liveLoad(script, budgetMs = 45000) {
  snap(true);
  const { projects, warnings } = runAny(script);      // throws a readable error that goes back to Claude
  S.scenes = projects; S.sceneIdx = 0; S.project = projects[0]; S.selected = null; S.t = 0; S.playing = false; stopAudio();
  setSource(script); afterProjectChange(true);
  // Voices can take minutes the first time (model download). Wait only a little: the scene is already built and Claude can look at it.
  const job = prepareFilmVoices();
  await Promise.race([job, new Promise((r) => setTimeout(r, budgetMs))]);
  return { warnings, voices: S.voice };
}
if (S.savedFilm) { S.scenes = S.savedFilm.scenes; S.sceneIdx = Math.min(S.savedFilm.idx || 0, S.scenes.length - 1); S.project = S.scenes[S.sceneIdx]; }
if (S.lastScript) { const m = Number(localStorage.getItem('toonstudio.mark')); S.sourceMark = m || null; }   // unknown mark = treated as hand-edited, so a restored film is never overwritten
stage.onPhysics = () => frame();
try { window.__toon = { S, stage, solidsAt, get tl() { return tl; } }; } catch (e) { /* debug hook only */ }
restoreVideos().then(() => { if (S.project && S.project.backdrop) frame(); });
S.film = initFilm({ S, stage, afterProjectChange, prepareVoices, prepareAll, mixToBuffer, stopAudio });
const monitor = initMonitor({ S, stage, seek, frame });
initLive({ S, videoList, missingVideo, setSource, sourceEdited, stage, seek, frame, togglePlay, doExport, liveLoad, realBrief, toast, openProjectData, snapshotFilm });
S.test = { monitor, liveLoad, seek, frame, mp4: () => exportMP4(stage, S.project, () => {}, null, {}), clips: (o) => clipCheck({ S, stage, seek }, o), review: (o) => review({ S, stage, seek }, o),
  // ---- hooks used by tools/render-test/tests (QC, ragdoll, destruction, env kits)
  afterSelect: () => { buildObjList(); buildInspector(); frame(); },
  async cocShot(t) { stage.dofDebug = true; seek(t, true); frame(); const d = stage.renderer.domElement.toDataURL('image/png').split(',')[1]; stage.dofDebug = false; return d; },
  fxSprites: () => { const out = []; stage.scene.traverseVisible((n) => { if (n.isSprite) out.push(n.getWorldPosition(stage.camera.position.clone()).toArray()); }); return out; },
  rayThrough: (x, y) => { stage.camera.updateMatrixWorld(); return stage.camera.position.clone().set(x, y, 0.5).unproject(stage.camera).sub(stage.camera.position).normalize().toArray(); },
  camState: () => ({ pos: stage.camera.position.toArray(), look: stage.lookAt, fov: stage.camera.fov, focus: stage.focus }),
  ndc: (p) => { stage.camera.updateMatrixWorld(); return stage.camera.position.clone().fromArray(p).project(stage.camera).toArray(); },
  actionTime: (t) => actionTime(S.project, t),
  speechWindows: () => Object.values(S.project.speech || {}).flat().map((e) => ({ t: e.t, dur: entryDur(e) })),
  mixRms: async (slice = 0.25) => { const b = await mixToBuffer(S.project); if (!b) return []; const d = b.getChannelData(0), n = Math.round(slice * b.sampleRate), out = []; for (let i = 0; i + n <= d.length; i += n) { let s = 0; for (let k = i; k < i + n; k++) s += d[k] * d[k]; out.push(Math.sqrt(s / n)); } return out; },
  validate: (o) => summarize(validateScene({ S, stage, kit, seek }, o)), ragObstacles: (id) => ragdollObstacles(S.project, id), frags: () => { const fr = stage.frags || [], vis = fr.filter((f) => f.mesh.visible); return { total: fr.length, visible: vis.length, pos: vis.map((f) => [f.mesh.position.x, f.mesh.position.y, f.mesh.position.z]), byProp: fr.reduce((a, f) => { a[f.brk] = (a[f.brk] || 0) + 1; return a; }, {}), types: [...new Set(fr.map((f) => f.type))], glassTransparent: fr.filter((f) => f.type === 'glass').every((f) => f.mesh.material.transparent) }; }, fragsOf: (id) => { const fr = (stage.frags || []).filter((f) => f.brk === id && f.mesh.visible); return fr.map((f) => [f.mesh.position.x, f.mesh.position.y, f.mesh.position.z]); }, propVisible: (id) => { const r = stage.rigs.get(id); return r ? r.root.visible : null; }, autoAudio: () => (S.project.autoAudio || []).map((a) => ({ t: a.t, id: a.id })), bone: (id, re) => { const r = stage.rigs.get(id); let out = null; const rx = new RegExp(re, 'i'); r && r.root.traverse((n) => { if (!out && n.isBone && rx.test(n.name)) { n.updateWorldMatrix(true, false); const e = n.matrixWorld.elements; out = [e[12], e[13], e[14]]; } }); return out; }, rootPos: (id) => { const r = stage.rigs.get(id); return r ? r.root.position.toArray() : null; }, bounds: (id) => { const r = stage.rigs.get(id); return r ? boundsOf(r) : null; }, waterSample: (id) => { const r = stage.rigs.get(id); let a = null; r && r.root.traverse((n) => { if (n.isMesh && n.geometry.attributes.position.count > 5000) a = n.geometry.attributes.position; }); return a ? Array.from({ length: 40 }, (_, i) => +a.array[(i * 211 % a.count) * 3 + 1].toFixed(4)) : null; },
  // composited frame (3D + colour grade + screen FX + captions): what the MCP screenshot and the MP4 export show
  async shot(t, width = 540) {
    seek(t, true); frame(); await new Promise((r) => setTimeout(r, 80)); seek(t, true); frame();
    const src = stage.renderer.domElement, w = Math.min(width, src.width), h = Math.round((src.height * w) / src.width);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const cx = c.getContext('2d'); cx.drawImage(src, 0, 0, w, h);
    applyLook(cx, w, h, S.project); drawScreenFx(cx, w, h, S.project, t); drawCaptions(cx, w, h, S.project, t);
    return c.toDataURL('image/png').split(',')[1];
  } };       // used by automated render tests (headless browser); harmless in normal use
if (!booted) { const r = runScript(DEMO); S.project = r.project; }
defaultHint();
afterProjectChange(true);
tl.resize();
renderKit();
kit.tryServer().then((ok) => { if (ok) { renderKit(); stage.rebuild(S.project); frame(); prepareVoices(false); } });

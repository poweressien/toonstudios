// ElevenLabs text-to-speech (used by the page with your own key, and by the live server with ELEVENLABS_API_KEY).
const API = 'https://api.elevenlabs.io/v1';
async function call(key, path, init) {
  const r = await fetch(API + path, { ...init, headers: { 'xi-api-key': key, 'Content-Type': 'application/json' } });
  if (!r.ok) { let m = ''; try { const j = await r.json(); m = j.detail?.message || j.detail?.status || JSON.stringify(j.detail || j); } catch (e) { /* not json */ } throw new Error(`ElevenLabs ${r.status}: ${m || r.statusText}`); }
  return r.json();
}
export async function listVoices(key) {
  return ((await call(key, '/voices')).voices || []).map((v) => ({ id: v.voice_id, name: v.name, category: v.category, labels: v.labels }));
}
const idCache = new Map();
export async function voiceId(key, voice) {
  if (!voice) throw new Error('ElevenLabs line needs "voiceName" (a voice name or voice id from your ElevenLabs account)');
  if (/^[A-Za-z0-9]{20}$/.test(voice)) return voice;
  const k = voice.toLowerCase();
  if (!idCache.has(k)) {
    const all = await listVoices(key);
    const hit = all.find((v) => v.name.toLowerCase() === k) || all.find((v) => v.name.toLowerCase().startsWith(k));
    if (!hit) throw new Error(`No ElevenLabs voice called "${voice}". You have: ${all.map((v) => v.name).join(', ')}`);
    idCache.set(k, hit.id);
  }
  return idCache.get(k);
}
// -> { audio: base64 mp3, alignment: { characters, character_start_times_seconds, character_end_times_seconds } }
export async function synth(key, { voice, text, model, speed }) {
  const id = await voiceId(key, voice);
  const body = { text, model_id: model || 'eleven_multilingual_v2' };
  if (speed) body.voice_settings = { speed: Math.max(0.7, Math.min(1.2, speed)) };
  const j = await call(key, `/text-to-speech/${id}/with-timestamps?output_format=mp3_44100_128`, { method: 'POST', body: JSON.stringify(body) });
  return { audio: j.audio_base64, alignment: j.alignment || j.normalized_alignment || null };
}

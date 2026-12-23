// test double for api.elevenlabs.io (preloaded into the server process): a 2 s tone with per-character timing
const real = globalThis.fetch;
const WAV = () => { const sr = 8000, n = sr * 2, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 3) * 9000), 44 + i * 2); return b; };
let calls = 0;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith('https://api.elevenlabs.io/')) return real(url, init);
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  if (init.headers['xi-api-key'] !== 'test-key') return json({ detail: { message: 'bad key' } }, 401);
  if (String(url).endsWith('/voices')) return json({ voices: [{ voice_id: 'abcdefghij0123456789', name: 'Ada Test' }] });
  const { text } = JSON.parse(init.body), c = [...text];
  console.log('mock-synth ' + ++calls);
  return json({ audio_base64: WAV().toString('base64'), alignment: { characters: c, character_start_times_seconds: c.map((_, i) => (i * 2) / c.length), character_end_times_seconds: c.map((_, i) => ((i + 1) * 2) / c.length) } });
};

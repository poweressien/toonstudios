"""Original mellow Afrobeats instrumental for "The Last Seat" (synthesised here, so it is free to use).
usage: python3 tools/make_afrobeat.py  ->  site/audio/music/naija-road-trip.ogg + catalog entry"""
import numpy as np, subprocess, json, os, tempfile, wave
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SR = 44100; BPM = 104; BEAT = 60 / BPM; STEP = BEAT / 4; BAR = BEAT * 4
DUR = 182.0; N = int(DUR * SR); rng = np.random.default_rng(4)
mixL = np.zeros(N); mixR = np.zeros(N)
def add(sig, t, g=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N: return
    s = sig[:N - i] * g; mixL[i:i + len(s)] += s * np.sqrt((1 - pan) / 2); mixR[i:i + len(s)] += s * np.sqrt((1 + pan) / 2)
def tt(d): return np.arange(int(d * SR)) / SR
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def kick():
    t = tt(.3); f = 48 + 70 * np.exp(-t * 35); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 14)
def noise(d, k, hp):
    n = rng.standard_normal(int(d * SR))
    for _ in range(hp): n = np.diff(n, prepend=0)
    return n * np.exp(-tt(d) * k) / (np.abs(n).max() + 1e-9)
def rim():
    t = tt(.07); return (np.sin(2 * np.pi * 1700 * t) * .6 + noise(.07, 90, 1) * .6) * np.exp(-t * 70)
def conga(f):
    t = tt(.22); return np.sin(2 * np.pi * np.cumsum(f * (1 + .18 * np.exp(-t * 40))) / SR) * np.exp(-t * 17) + noise(.22, 80, 1) * .12
def bass(m, d):
    t = tt(d); f = hz(m); env = np.minimum(1, t / .012) * np.exp(-t * 2.2) * np.minimum(1, (d - t) / .04)
    return (np.sin(2 * np.pi * f * t) + .25 * np.sin(4 * np.pi * f * t) + .08 * np.sin(6 * np.pi * f * t)) * env
def pluck(m, d=.9):                                      # nylon-guitar string (Karplus-Strong)
    f = hz(m); p = int(SR / f); n = int(d * SR); out = np.zeros(n); buf = rng.uniform(-1, 1, p)
    buf = np.convolve(buf, np.ones(5) / 5, 'same')
    for i in range(n):
        out[i] = buf[i % p]; buf[i % p] = .4985 * (buf[i % p] + buf[(i + 1) % p])
    return out * np.minimum(1, (d - tt(d)) / .08)
def keys(notes, d):                                      # soft electric piano chord
    t = tt(d); env = np.minimum(1, t / .03) * np.exp(-t * 1.1) * np.minimum(1, (d - t) / .12); s = 0
    for m in notes:
        f = hz(m); s = s + np.sin(2 * np.pi * f * t + 1.1 * np.exp(-t * 3) * np.sin(2 * np.pi * f * t)) * env
    return s / len(notes)
K, R, SH = kick(), rim(), noise(.09, 55, 3); OS = noise(.16, 24, 3); CL, CH = conga(196), conga(262)
CHORDS = [([57, 60, 64, 67], 45), ([53, 57, 60, 64], 41), ([52, 55, 60, 64], 36), ([55, 59, 62, 64], 43)]     # Am7 Fmaj7 Cmaj7 G6
HOOK_A = [(0, 76), (3, 79), (6, 81), (10, 79), (12, 76), (16, 72), (19, 76), (22, 77), (26, 76), (32, 72), (35, 76), (38, 79), (42, 76), (44, 74), (48, 74), (51, 76), (54, 74), (58, 71), (60, 72)]
HOOK_B = [(0, 69), (4, 72), (6, 76), (11, 74), (16, 69), (20, 72), (22, 72), (27, 69), (32, 67), (36, 72), (38, 76), (43, 72), (48, 71), (52, 74), (54, 79), (59, 76)]
cache = {}
def P(m): 
    if m not in cache: cache[m] = pluck(m)
    return cache[m]
bars = int(DUR / BAR)
for b in range(bars):
    t0 = b * BAR; chord, root = CHORDS[b % 4]
    intro = b < 4; soft = 28 <= b < 32 or 56 <= b < 58; outro = b >= bars - 4
    for k, m in enumerate(chord): add(keys([m], BAR * .98), t0, .075, (k - 1.5) * .25)
    for s in (6, 14): add(keys([m + 12 for m in chord], BEAT * .6), t0 + s * STEP, .06, .15)
    for s in range(16):
        sw = STEP * .12 if s % 2 else 0
        add(SH, t0 + s * STEP + sw, (.055 if s % 4 == 2 else .028) * (.6 if intro else 1), .35)
    if not intro:
        for s in (0, 7, 8) if not outro else (0, 8): add(K, t0 + s * STEP, .42 if not soft else .25)
        for s in (3, 6, 10, 12): add(R, t0 + s * STEP, .11, -.2)
        for s, c, g in ((2, CL, .13), (5, CH, .09), (11, CL, .12), (13, CH, .1), (14, CH, .08)): add(c, t0 + s * STEP, g, -.45 if c is CL else .45)
        add(OS, t0 + 10 * STEP, .035, .25)
        for s, n, d in ((0, 0, 1.4), (6, 0, .8), (8, 7, 1.0), (11, 0, .7), (14, 10 if b % 4 == 0 else 7, .6)): add(bass(root + n, d * BEAT * .8), t0 + s * STEP, .24)
    else:
        add(bass(root, BAR * .9), t0, .14)
    if b % 4 == 0:
        sec = (b // 8) % 3; hook = HOOK_B if sec == 1 else HOOK_A
        if not (soft and b % 8):
            for s, m in hook: add(P(m if sec != 2 else m - 12), t0 + s * STEP + rng.uniform(0, .006), .16 if not intro else .12, .12)
mix = np.stack([mixL, mixR], 1)
d = int(BEAT * .75 * SR); mix[d:, 0] += mix[:-d, 1] * .14; mix[d:, 1] += mix[:-d, 0] * .14       # gentle echo
fade = np.minimum(1, np.arange(N) / (SR * 1.5)) * np.minimum(1, (N - np.arange(N)) / (SR * 4))
mix *= fade[:, None]; mix = np.tanh(mix / np.percentile(np.abs(mix), 99.7) * .9) * .8
wav = tempfile.mktemp('.wav')
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32000).astype('<i2').tobytes())
out = os.path.join(ROOT, 'site', 'audio', 'music', 'naija-road-trip.ogg')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '3', out], check=True)
p = os.path.join(ROOT, 'site', 'catalog.json'); c = json.load(open(p))
c['audio'] = [a for a in c['audio'] if a['id'] != 'naija-road-trip'] + [dict(id='naija-road-trip', name='Naija Road Trip', file='audio/music/naija-road-trip.ogg', kind='music', dur=DUR, mood='mellow Afrobeats, road trip', license='CC0 (synthesised by tools/make_afrobeat.py)', source='tools/make_afrobeat.py')]
json.dump(c, open(p, 'w'), indent=1); print(os.path.getsize(out) // 1024, 'KB')

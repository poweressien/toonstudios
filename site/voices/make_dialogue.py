"""Turn every "say" line of a ToonStudio script into a real voice file, then patch the script to use the files.

Accents (set "accent" on a say line, or "defaultAccent" at the top of the script):
  nigerian  -> YarnGPT2 (Nigerian-accented English; also "yoruba" / "igbo" / "hausa" via "lang")
  american  -> Kokoro (US voices)
  british   -> Kokoro (UK voices)
Optional per line: "speaker" (exact voice name, e.g. "jude" for YarnGPT or "am_adam" for Kokoro).
If no speaker is given, one is picked from the person's gender and kept the same for that person every time.

Usage:   python make_dialogue.py my_scene.json          -> writes ../dialogue/*.wav and my_scene.voiced.json
Setup:   see yarngpt_generate.py (YarnGPT) and `pip install kokoro soundfile` (Kokoro; needs espeak-ng installed).
UNTESTED in the kit build environment: model downloads were blocked there. The mapping and file handling are simple;
if a model call fails, the error names the line so you can fix it.
"""
import json, os, sys, hashlib
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'dialogue'); os.makedirs(OUT, exist_ok=True)
CAT = {a['id']: a for a in json.load(open(os.path.join(HERE, '..', 'catalog.json')))['avatars']}
YARN = {'f': ['idera', 'chinenye', 'joke', 'zainab', 'remi'], 'm': ['jude', 'umar', 'osagie', 'tayo', 'emma'],
        'yoruba': {'f': ['yoruba_female2'], 'm': ['yoruba_male2']}, 'igbo': {'f': ['igbo_female2'], 'm': ['igbo_male2']},
        'hausa': {'f': ['hausa_female2'], 'm': ['hausa_male2']}}
KOK = {('american', 'f'): ['af_heart', 'af_bella', 'af_nicole', 'af_sarah', 'af_nova', 'af_jessica', 'af_sky'],
       ('american', 'm'): ['am_adam', 'am_michael', 'am_eric', 'am_liam', 'am_onyx', 'am_echo', 'am_puck'],
       ('british', 'f'): ['bf_emma', 'bf_isabella', 'bf_alice', 'bf_lily'], ('british', 'm'): ['bm_george', 'bm_daniel', 'bm_lewis', 'bm_fable']}
def gender(avatar_id):
    a = CAT.get(avatar_id, {}); g = a.get('gender', 'male'); return 'f' if g in ('female', 'girl') else 'm'
def pick(options, who):  # same person -> same voice
    return options[int(hashlib.md5(who.encode()).hexdigest(), 16) % len(options)]
script = json.load(open(sys.argv[1], encoding='utf-8'))
scenes = script.get('scenes') or [script]; default = script.get('defaultAccent', 'nigerian')
people = {}
for sc in scenes:
    for p in sc.get('cast', []): people[p.get('id')] = p.get('avatar', '')
jobs = []
for si, sc in enumerate(scenes):
    for ei, ev in enumerate(sc.get('timeline', [])):
        if ev.get('do') != 'say' or ev.get('voice') == 'file': continue
        g = gender(people.get(ev.get('who'), '')); acc = ev.get('accent', default); lang = ev.get('lang', 'english')
        if acc == 'nigerian':
            spk = ev.get('speaker') or pick((YARN[lang][g] if lang in YARN else YARN[g]), ev.get('who', ''))
        else:
            spk = ev.get('speaker') or pick(KOK[(acc, g)], ev.get('who', ''))
        fn = f"{hashlib.md5((spk + ev['text']).encode()).hexdigest()[:10]}_{spk}.wav"
        jobs.append((ev, acc, lang, spk, fn))
print(len(jobs), 'lines to voice')
todo = [j for j in jobs if not os.path.exists(os.path.join(OUT, j[4]))]
if any(j[1] == 'nigerian' for j in todo):
    sys.path.insert(0, HERE)
    import torch, torchaudio
    from transformers import AutoModelForCausalLM
    from outetts.wav_tokenizer.decoder import WavTokenizer  # noqa
    from yarngpt.audiotokenizer import AudioTokenizerV2
    tok = AudioTokenizerV2('saheedniyi/YarnGPT2', 'wavtokenizer_large_speech_320_24k.ckpt', 'wavtokenizer_mediumdata_frame75_3s_nq1_code4096_dim512_kmeans200_attn.yaml')
    ymodel = AutoModelForCausalLM.from_pretrained('saheedniyi/YarnGPT2', torch_dtype='auto').to(tok.device)
if any(j[1] != 'nigerian' for j in todo):
    import soundfile as sf
    from kokoro import KPipeline
    kp = {}
for ev, acc, lang, spk, fn in todo:
    path = os.path.join(OUT, fn)
    try:
        if acc == 'nigerian':
            ids = tok.tokenize_prompt(tok.create_prompt(ev['text'], lang=lang, speaker_name=spk))
            codes = tok.get_codes(ymodel.generate(input_ids=ids, temperature=0.1, repetition_penalty=1.1, max_length=4000))
            torchaudio.save(path, tok.get_audio(codes), sample_rate=24000)
        else:
            code = 'a' if acc == 'american' else 'b'; kp.setdefault(code, KPipeline(lang_code=code))
            import numpy as np
            audio = np.concatenate([a for _, _, a in kp[code](ev['text'], voice=spk)]); sf.write(path, audio, 24000)
        print('wrote', fn)
    except Exception as e:
        sys.exit(f"FAILED on line {ev['text'][:40]!r} ({acc}/{spk}): {e}")
for ev, acc, lang, spk, fn in jobs:
    for k in ('voiceName', 'accent', 'lang', 'speaker'): ev.pop(k, None)
    ev['voice'] = 'file'; ev['file'] = fn
out = sys.argv[1].rsplit('.', 1)[0] + '.voiced.json'; json.dump(script, open(out, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print('now load', out, 'in ToonStudio (Scene Script) with the kit folder loaded')

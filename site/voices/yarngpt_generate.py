"""Generate Nigerian-accent speech WAV files with YarnGPT2, ready for ToonStudio (put them in ../dialogue/).

UNTESTED in the kit build environment - written from the model card at https://huggingface.co/saheedniyi/YarnGPT2
Setup (once):
    git clone https://github.com/saheedniyi02/yarngpt.git
    pip install outetts uroman torch torchaudio transformers gdown
    # WavTokenizer files (see the model card for the current links):
    wget https://huggingface.co/novateur/WavTokenizer-medium-speech-75token/resolve/main/wavtokenizer_mediumdata_frame75_3s_nq1_code4096_dim512_kmeans200_attn.yaml
    gdown 1-ASeEkrn4HY49yZWHTASgfGFNXdVnLTt -O wavtokenizer_large_speech_320_24k.ckpt
Use:
    python yarngpt_generate.py lines.json
lines.json:  [ {"file":"ada1.wav","text":"Good morning, how was your night?","lang":"english","speaker":"idera"},
               {"file":"emeka1.wav","text":"Fine, thank God.","lang":"english","speaker":"jude"} ]
"""
import json, sys, os, torch, torchaudio
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'yarngpt'))      # the cloned repo
from transformers import AutoModelForCausalLM
from outetts.wav_tokenizer.decoder import WavTokenizer
from yarngpt.audiotokenizer import AudioTokenizerV2

CFG = 'wavtokenizer_mediumdata_frame75_3s_nq1_code4096_dim512_kmeans200_attn.yaml'
CKPT = 'wavtokenizer_large_speech_320_24k.ckpt'
tok = AudioTokenizerV2('saheedniyi/YarnGPT2', CKPT, CFG)
model = AutoModelForCausalLM.from_pretrained('saheedniyi/YarnGPT2', torch_dtype='auto').to(tok.device)
out_dir = os.path.join(os.path.dirname(__file__), '..', 'dialogue'); os.makedirs(out_dir, exist_ok=True)
for ln in json.load(open(sys.argv[1], encoding='utf-8')):
    prompt = tok.create_prompt(ln['text'], lang=ln.get('lang', 'english'), speaker_name=ln.get('speaker', 'idera'))
    ids = tok.tokenize_prompt(prompt)
    out = model.generate(input_ids=ids, temperature=0.1, repetition_penalty=1.1, max_length=4000)
    codes = tok.get_codes(out)
    audio = tok.get_audio(codes)
    torchaudio.save(os.path.join(out_dir, ln['file']), audio, sample_rate=24000)
    print('wrote', ln['file'])

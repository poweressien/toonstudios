# Voices for ToonStudio realistic people

ToonStudio lip-syncs any person to any of these. Use **Say...** (select a person, + Motion > Say) or `"do":"say"` in a Scene Script.

| Option | Voices / accents | Runs where | Appears in exported audio? | License / commercial use |
|---|---|---|---|---|
| **Browser voice** (`"voice":"browser"`) | Whatever your device has. **Microsoft Edge** on Windows/Android often lists *English (Nigeria)* "Natural" voices (Ezinne, Abeo); Chrome on Android may too. | Your browser | No (live preview only) | Governed by your OS/browser vendor. Fine to preview; do not rely on it for the published video. |
| **Neural voice, Kokoro** (`"voice":"kokoro"`) | 13 English voices: US women/men, UK women/men (see Say dialog). No Nigerian accent. | Your browser (downloads ~90 MB once, needs internet the first time; WebGPU or WASM) | Yes | Kokoro model: Apache-2.0. Output audio may be used commercially. |
| **Audio file** (`"voice":"file","file":"line1.wav"`) | Anything: your own recordings, or Nigerian-accent voices generated with the tools below. | Any | Yes | Depends on how the file was made. |

Put generated files in this kit's `dialogue/` folder (or use **Import voice file...**), then reference them by file name.

## Nigerian-accent voices (and Yoruba / Igbo / Hausa)

There is no Nigerian-accent voice small enough to run inside the browser tab, so these produce **audio files** that ToonStudio then lip-syncs.

1. **YarnGPT2** (recommended) - Nigerian-accented English plus Yoruba, Igbo and Hausa. 0.4B parameters.
   - English voices: idera, chinenye, jude, emma, umar, joke, zainab, osagie, remi, tayo.
   - Yoruba: yoruba_male2, yoruba_female2, yoruba_feamle1. Igbo: igbo_female2, igbo_male2, igbo_female1. Hausa: hausa_female2, hausa_male2, hausa_male1, hausa_feamle1. (The model card spells two of them "feamle"; use them exactly as written.)
   - License: Apache-2.0 on the model card (commercial use allowed). The model card does not say what recordings it was trained on; if that matters for your channel, read the card yourself: https://huggingface.co/saheedniyi/YarnGPT2
   - Run it with `yarngpt_generate.py` (needs Python, ideally a GPU, or Google Colab's free GPU). **I could not run this model in my build environment, so the script follows the model card but is untested.**
2. **9jaLingo-TTS** (Spark-TTS based; Apache-2.0 per its card) - English, Yoruba, Igbo, Hausa and Nigerian Pidgin: https://huggingface.co/9jaLingo/9jaLingo-TTS-African-ckpt-25k . Not scripted here.
3. **Cloud voices** (paid, commercial use allowed under the provider's terms): Azure Neural TTS `en-NG-AbeoNeural` and `en-NG-EzinneNeural`; Google Cloud TTS has Nigerian English voices too. Generate a WAV there and drop it into `dialogue/`.
4. **Record yourself or friends.** Always the most natural and the safest licence-wise.

**Avoid for monetized videos:** Meta MMS-TTS models (CC-BY-NC, non-commercial) and any voice-cloning of a real person without their written permission.

## Lip-sync notes
- With an audio file or Kokoro, the mouth follows the real loudness of the audio, with shapes taken from the words in the "text" field. Give the file entry a `"text"` that matches what is said for best results (without text the mouth opens and closes with the sound).
- With a browser voice there is no audio to listen to, so the mouth is timed from the text length. Good enough to preview, not for the final render.

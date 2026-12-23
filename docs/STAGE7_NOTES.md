# Stage 7: shots, foot lock, faces, ElevenLabs, reusable assets

## Install
1. Copy these files over your repository (keep the folders). Nothing is deleted. The large asset folders in site/ are unchanged and not included.
2. Commit and push; Render redeploys.
3. For ElevenLabs through Claude: Render > your service > Environment > add ELEVENLABS_API_KEY. Never commit the key.
4. Reload the ToonStudio tab and press Live link. Reconnect the connector in Claude if the new tools do not show.

## New
- Camera shots: {"who":"camera","do":"shot","type":"closeup","target":"ada","move":"push_in","t":0,"dur":3}
  types: wide full medium closeup extreme_closeup hero high side front behind over_shoulder
  moves: push_in pull_out orbit crane_up crane_down drift static
- Walks and runs follow the distance covered, so planted feet stay put. "run" now uses a real captured run, looped cleanly.
- Fights: {"who":"a","do":"punch","target":"b","t":2} and {"do":"tackle"}; both people react together and get up through a crouch.
- Living street: "world":{"type":"avenue","seed":3,"crowd":10,"cars":3} (built in code: shops, lights, cars, walkers).
- New leather handbag ("glb":"handbag", takes "color").
- Review tool toonstudio_review: frame sheet, foot-slide and pose-pop measurements, audio report.
- Voices: the browser voice engine now ships with the site (site/vendor/kokoro); its voice model still downloads from huggingface.co.
- Live link: survives short drops, a frozen or busy tab is no longer treated as disconnected, a cancelled export says why.
- People talking while walking keep walking; loud overlapping impacts no longer clip.
- Moods smile, happy, grin (and a stronger laugh); soft face light in close-ups. "look":{"faceFill":false} turns it off.
- ElevenLabs: {"do":"say","voice":"elevenlabs","voiceName":"<name or id>","text":"..."}; tool toonstudio_voice.
  Without the server key: in the app, Say > ElevenLabs, and paste your key (kept in that browser only).
- Assets: tool toonstudio_asset, or "My assets" in the app. Use with "asset":"name"; fields beside it override.
  Assets live in that browser: use Export to back them up.
- Props also take "tint" and "stretch":[w,h,d].
- People can reshape, recolour and combine existing models; this does not sculpt new 3D meshes.

## Limits
- Punch and tackle are built from existing capture plus aiming and ragdoll physics, not new two-actor motion capture.
- The street is stylised-realistic, not photoreal. Trees are still low-poly.
- ElevenLabs has only been tested against a simulation; this work could not reach the real service.
- The review tool measures motion and loudness; it does not judge how good something looks or sounds.

## Checks
- node tools/render-test/tests/features.test.mjs (ElevenLabs is simulated; not run against the real service)
- node tests/run.mjs: two films report earlier warnings (a 1.2 s shot in first_lesson, a person overlapping a car in seat2)

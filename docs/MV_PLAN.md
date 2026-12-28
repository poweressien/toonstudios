# "We Own It" music video: build plan

## The script, mapped to the kit
| Script asks for | Use | State |
|---|---|---|
| 1. Song as uninterrupted soundtrack (67.8 s, about 86 BPM, bar = 2.79 s) | import the MP3, cut on bars | to do |
| 2. Two distinct characters, streetwear, sunglasses, chains, sneakers | `mv-driver`, `mv-passenger` | BUILT |
| 2. Head nods, shoulders, gestures, mouthing | dancing/sit clips, visemes | to do |
| 3. One sports car, interior, steering wheel, wheels, lights | `mv-sportscar` | BUILT |
| 3. Exhaust and tyre smoke | `tyresmoke` FX | exists |
| 4A. City highway | `mv-tower-a/b`, `mv-streetlight`, city road props | BUILT + exists |
| 4B. Suspension bridge | `proc-bridge`, `proc-water` | exists |
| 4C. Forest road, sun rays | `mv-tree`, forest world | tree BUILT, rays to do |
| 5. Drifts, slow motion, speed ramps | `drive`, `slowmo` | drift yaw motion to do |
| 5. Camera angles | follow, orbit, whip, low shots, ramps | exists |
| 6. Giant 3D words | `mv-word-we/own/it`, `mv-title-weownit` | BUILT, animation to do |
| 6. Other lyric lines | not included: lyrics are not transcribed | open |
| 7. Flashbacks: dreaming, hard times, work, celebration | `mv-set-rooftop`, `mv-set-desk`, `mv-set-stage`, confetti/money FX | sets BUILT; hard-times scene to do |
| 8. Look | `style: badguys` or `night`, `quality: cinema` | to do |

## Shot list (bars of 2.79 s)
- 0-6 city night, title slam at bar 2
- 6-7 flashback: rooftop dream
- 7-11 bridge, drift, title at bar 8
- 11-12 flashback: late-night work
- 12-18 bridge then forest, title at bar 15
- 18-19 flashback: celebration
- 19-end city then bridge finale

## Rebuild the assets
Needs Node, Python 3.11 and `pip install bpy==4.5.*`; npm: `@gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp`.
From `tools/mv`: `node dec.mjs`, `mkdir out`, run `car.py`, `hero.py`, `env.py`, then `node pack.mjs`, copy `out/*.glb` into `site/`, and run `python3 tools/mv/register.py` from the repo root.

## Known limits
- Characters keep realistic faces and bodies with bigger heads and hands. This is not a sculpted Bad Guys / Killer Bean style.
- Only the driving test scene has been checked in the engine (`site/examples/film-mv-asset-test.json`). Towers, sets and words were not all viewed there.

# ToonStudio status and limits (merge of v6 + "toonstudios-update")

Base: GitHub `main` 8ba1f94 (v5: collisions, arm IK, video import, local voice, scene looks).

## What main had (errors / limits)
- Legs: knees stayed bent while walking, feet sank into ground, no pelvis handling.
- No carry/pickup, no seated driving, no openable car doors, no physics impacts.
- Mannequin / no-hair figures not supported; no render quality levels.
- Car props: no wheel spin, glass opaque on some models, one catalog entry style only.
- Kokoro voices need cdn.jsdelivr.net; fail when blocked (falls back to local engine).

## Merged in (nothing dropped from either side)
From the attached update: toon `style` render (badguys/night/storybook), proc-car with 4 doors and seats,
`attach/detach/seat/unseat/door/travel/follow/style`, catalog `vehicle` data (ferrari-458, kv-* cars with
spinning wheels), 167 new GLB props, chase camera, bank-drive examples, CI workflow, tools/render-test.
From v6: leg IK, POSES, CARRY, mannequin, `pickup/put_down/give/enter_car/exit_car/drive`,
`quality` (draft/standard/cinema: shadows, supersampling, motion blur), impact audio/fx, bone-snapshot fix.

## How the two overlap
- Proc-car, ferrari-458, kv-*: use `seat/unseat/door/travel`.
- Any other car (e.g. sedan-car): use `enter_car/drive/exit_car`.
- v6 data keys are `vseats/vdoors` so they never clash with theirs.
- With `style` set, the toon pass owns shadows, tone and grain; supersampling and motion blur still apply.

## Known limits
- Do not drive one actor with both seat systems at once.
- No ragdoll, crowds or heist interiors yet (see docs/ASSET_ROADMAP_BAD_GUYS.md).
- Kokoro voices untested in the sandbox (network blocked).

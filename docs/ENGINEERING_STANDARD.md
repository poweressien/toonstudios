# ToonStudio engineering standard (v6)

Why the tool felt limited, what was changed, and what is still open. Every item below was measured or rendered before being called fixed.

## Root causes found
| Symptom | Cause | Fix (v6) |
|---|---|---|
| Legs look bent when walking | The mocap clips themselves bend the knee (stance knee averaged 161 deg, worst 147 deg) and feet sink up to 6 cm | Leg IK + pelvis lift + foot ground contact (`rigfx.js`). Stance knee now 171 deg avg / 168 worst |
| IK "sticks" on some bones | three.js skips writing a bone whose clip value did not change, so last frame's IK stayed on it (arms and legs) | Clean clip pose restored before every frame (`actor.js`) |
| Cannot carry things | No attachment system | `carry/pickup/put_down/give`: prop follows the hand bone, arms solved to hold it (`attach.js`, `rigfx.js`) |
| Cannot drive / open car door | No seats, doors or driving | `enter_car / drive / exit_car`: door panel swings, seat attach, wheel spin + steering, engine and door sounds (`vehicle.js`) |
| No physics feedback | Rapier ran but nothing reacted to contacts | Impacts detected from velocity change: automatic thud + dust |
| No mannequin | n/a | `"mannequin":true` clay dummy; all clips/poses work |
| Flat render | No shadows, no tone mapping | `quality: draft / standard / cinema` |

## Render levels
- draft: flat, blob shadows (fast editing)
- standard (default): real sun shadow map (2048), sun/sky rebalanced for contrast
- cinema: 4096 shadows, neutral filmic tone mapping, 2x supersampling, 4-sub-frame motion blur (180 deg shutter), grain, soft glow. Final render only.

## Known limits (honest list)
1. Car models have no door geometry. The door is a generated panel in the car's paint colour that swings over the baked door. Real door nodes in a car GLB would look better: see roadmap.
2. Toy `kn-car-*` models have opaque windows, so the driver is hidden. Use `sedan-car` / `pickup-truck` (glass is made see-through automatically).
3. Poses are IK-built, not mocap. They look right for hands-up, aim, guard, cower, crouch; fine acting still needs clips.
4. Carry has no weight/sway; the prop is rigid in the hand.
5. Seated clip is a chair clip tuned by a fixed seat height; very small/large cars may need `seatY`.
6. No bloom threshold, depth of field or ambient occlusion yet.
7. Physics: props only. People are not ragdolls.

## Roadmap, in priority order
1. Real vehicle assets with named door/wheel nodes (Blender: split doors, pivot at hinge) + interiors.
2. Stand-to-sit, pick-up-from-floor, open-door and climb clips (Mixamo) to replace the IK stand-ins.
3. Ragdoll for hits/falls (Rapier joints on the rig).
4. Depth of field and SSAO as export-only post passes.
5. Crowd extras (instanced, phantom collisions), camera follow/dolly-zoom helpers.
6. Heist props and interiors (see ASSET_ROADMAP_BAD_GUYS.md).

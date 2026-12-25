# Stage 8: seated acting, joins and close-ups

Includes the "5 upgrades" package (scene "continue": true, crossfade, fog control, acting drivers, calmer road, patch safety)
plus fixes found while making the "Friday cruise" car film.

| Problem seen in the film | Fix |
|---|---|
| Driver stood up when dancing | Hips and legs always come from the sitting clip; other clips drive the upper body |
| Standing in the road on the first frame | `seat` with `door:false` at t=0 starts seated |
| Head turned away on `look` | Look-at measures each rig's forward from its bind pose; drivers keep eyes near the road |
| No seated dance | New `groove` command |
| Selfie looked like a wave | New `selfie` command; the camera becomes the phone |
| Sat behind the Ferrari seat back, hazy windscreen | Ferrari seat and glass values in catalog.json |
| Dark faces at sunset | Face light reaches follow shots; `look.faceFill` |
| Framing shots wrong on drivers | They use the person's facing at that moment |
| Music restarted at each scene | Loops carry across `continue` joins |
| Preview stopped between scenes | Play runs on into the next scene |
| False "camera inside bridge" warning | QC ignores bridges and tunnels |

Still limited: faces have few expression shapes; dancing has no footwork while seated; hair and cloth do not move;
only one road/bridge environment style; preview holds the last frame briefly while the next scene loads (the MP4 export has no gap).

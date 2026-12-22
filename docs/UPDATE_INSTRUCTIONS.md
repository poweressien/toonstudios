# ToonStudios: stages 1-6 update (built on top of your v7.5)

This update is built on your latest `main` (commit 457e095, "v7.5"), so none of your v7.1 to v7.5 work is lost. Your work and mine were merged and tested together. It is cumulative: one update contains stages 1 to 6.

## Which file do I use?
- `toonstudios-stage6-changes-only.zip` (small): only the 42 files that differ from your v7.5. Copy over your repo folder.
- `toonstudios-stage6-full.zip` (large): the whole project, ready to run on its own.

## Updating your GitHub repo (changes-only)
1. In your local clone of `poweressien/toonstudios`: `git checkout main && git pull`. It must be at v7.5 (457e095) or later, with no local edits to the files listed below.
2. Unzip `toonstudios-stage6-changes-only.zip` over the repo folder (same folder structure; allow overwrite). Delete the stray `UPDATE_INSTRUCTIONS.md` at the zip root if you do not want it in the repo (the same text is in `docs/`).
3. `git status` should show 42 files (17 modified, 25 new). Then:
   `git add -A && git commit -m "Stages 1-6: QC, env kits, ragdoll, destruction, asset search, projects, ducking, tests" && git push`
4. Render redeploys from `main` by itself (render.yaml has nothing to build; it runs `node server/toonstudio-live.mjs`). Your TOONSTUDIO_SECRET and connector address do not change.
5. After it deploys, reload the site and press Live link again. In Claude, the tool list must include `toonstudio_find`, `toonstudio_project` and `toonstudio_validate`, and `toonstudio_brief` must mention "FINDING ASSETS", "ENVIRONMENT KITS", "RAGDOLL", "DESTRUCTION" and "AUDIO DUCKING". If it does not, the old build is still being served.

## Files changed vs v7.5 (git diff --name-status)
Modified (17): README.md, docs/PROGRESS.md, server/server.src.mjs, server/toonstudio-live.mjs, site/ToonStudio.html, site/index.html, source/ToonStudio.html, source/src/{actor,live,main,model,physics,procprops,realbrief,script,speech,stage}.js
Added (25): docs/UPGRADE_LEDGER.md, docs/UPDATE_INSTRUCTIONS.md, server/package-lock.json, site/examples/film-env-kits.json, site/examples/film-env-kits-survey.json, source/src/{destroy,discover,duck,envkit,qc,ragdoll}.js, tools/render-test/{lib.mjs,run-all.sh}, tools/render-test/tests/{paint,qc,env,ragdoll,ragdoll_collide,destroy,merge,discover,snippets,duck,mcp,mcp_tools}.test.mjs

## What is new
Stages 1-5: `toonstudio_validate` quality check; `proc-tunnel` / `proc-bridge` / `proc-water`; `hit` / `ragdoll` physics knock-downs that collide with props and cars; `break` / `breakable` physics destruction for any prop (`destroy` and `shatter` keep their v7 behaviour on editable shapes); `patch_scene` edits the selected scene.
Stage 6:
- `toonstudio_find`: ranked search over about 1,500 assets and capabilities (people, props, built-in kits, sounds, music, mocap clips, script commands, worlds, styles, moods). Understands synonyms and typos, filters by kind and category, `inspect` for detail, and with no arguments gives an overview. Every result has a ready-to-paste snippet. The quality check now says "Did you mean ..." for wrong ids.
- `toonstudio_project`: `info` (scenes, assets used, missing assets with suggestions), `list`, `save`, `load`, `duplicate`, `delete`, `validate` (all scenes). Saved projects live in the browser that has ToonStudio open and survive reloads. They keep manual edits.
- Audio ducking: scene option `"duck": true` (or `{amount, attack, release, targets, windows}`) lowers music under dialogue. Off by default, so existing films sound the same.
- Fixed: `validate` with `scene:"all"` used the total duration as the scene count.

## Run it yourself
- Rebuild (optional, built files are included): `cd source && npm install && node build.mjs`, then copy `source/ToonStudio.html` to `site/ToonStudio.html` and `site/index.html`.
- Server bundle (only if `server/server.src.mjs` changes): see `docs/UPGRADE_LEDGER.md`.
- Tests: `cd tools/render-test && npm install && ./run-all.sh` (12 suites, about 12 minutes). Your own 16-film suite needs `CHROME=<path to a Chrome>` when there is no system Chrome (see the ledger).
- Local server: `node server/toonstudio-live.mjs` (set TOONSTUDIO_SECRET to 12+ characters for cloud mode).

## Honest status
This is stage 6 of the directive, not the finished studio. About half of the directive sections are partial and several are still open: camera depth of field and slow motion, lighting and material presets, audio automation and spatial pan, animal rigs and character presets, film-level continuity and templates, vehicle collisions, and the eight scenario tests (A to H). `docs/UPGRADE_LEDGER.md` lists every item with its status and limits.

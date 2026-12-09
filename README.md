# ToonStudio (live)

Realistic 3D animation studio you drive with Claude. The site loads its own asset kit (45 people, ~160 motion clips, wardrobe, props, sounds), and Claude controls it live through a remote MCP server.

```
site/      the website: ToonStudio.html + the whole asset kit (loads itself, no folder picking)
server/    toonstudio-live.mjs: remote MCP server + relay + static host (one Node file, no install)
render.yaml, .github/workflows/pages.yml   one-click deploy files
source/, tools/   build sources and the Python scripts that made the kit
```

## New in v3
MP4 export, multi-scene films, physics props, explosions/smoke/muzzle, captions, look-at and reach, automatic footsteps. See site/README.md. Example: site/examples/film-compound-physics.json

## Deploy (about 10 minutes)

1. **GitHub:** create a repo, push this folder. (Repo is ~125 MB; every file is under GitHub's 100 MB limit.)
2. **Render** (free plan works): New + > Blueprint > pick the repo. It reads `render.yaml` and serves BOTH the site and the Claude connection from one address, e.g. `https://toonstudio-xxxx.onrender.com`.
   Open the service > Environment > copy **TOONSTUDIO_SECRET**.
3. **Open the site** at your Render address. The kit loads by itself ("45 people").
4. Press **Live link**, type your Render address (or leave blank when you are on it), paste the secret. Button turns green: *Live: connected*.
5. **Connect Claude** (claude.ai > Settings > Connectors > Add custom connector):
   `https://toonstudio-xxxx.onrender.com/mcp/<YOUR SECRET>`
   Claude Desktop/Code on the same computer can also use the local mode (see `site/` README in the kit zip).
6. In Claude: "Use ToonStudio: make a 20 s scene of Baba in agbada in the compound... check frames, then export."

Optional: GitHub Pages also hosts `site/` (Settings > Pages > Source: GitHub Actions). Then add `https://YOURNAME.github.io` to `TOONSTUDIO_ALLOWED_ORIGINS` on Render, and in the Live link box enter the Render address. Pages is slower for the big kit than Render, so Render alone is simplest.

## Notes and limits
- The secret is part of the connector address: treat the address like a password. Change TOONSTUDIO_SECRET to rotate it.
- Free Render sleeps after ~15 min idle; first request wakes it (about 30-60 s) and the Live link reconnects by itself.
- The scene is built in YOUR browser tab, so keep it open and visible. Video export is also made in that tab and lands in your downloads.
- Custom connectors on claude.ai may not be available on every plan; if yours is not, use the paste workflow with `site/CLAUDE_BRIEF.md`.
- Licences: see CREDITS.txt (Rocketbox MIT, Kenney CC0, music CC BY 4.0 needs credit).
# toonstudios
# toonstudios

# preview-src: the source of the newest preview (14) next to the untouched live game

The root of `main` is the LIVE game (v65, deployed to Cloudflare) and is not changed by anything in this folder. `preview12/` (and 8–11) are built copies of the
experimental game (GitHub Pages only). This folder adds what a built copy does not contain:

* `tests/` — the full test suite for the preview code (preview 14: 230 tests, incl. `perf13.test.mjs` and `feel14.test.mjs`; modules are imported as `?v=79`; the live game's own suite is in `/tests`).
* `run-tests.sh` — runs that suite against `preview14/` (or `PREVIEW=previewN`) in a temporary copy of the repo: `preview-src/run-tests.sh` (or `preview-src/run-tests.sh tests/features.test.mjs`).
* `blender/` — the Blender (`bpy`) scripts that made the simplified tree/grass models (`bl4.py` = the owner's four trees → light tl_* / full th_*; `bl2f.py`, `bl3.py` =
  Quaternius trees / grass), and two small measuring probes (`fps.mjs`, `cnt4.mjs`: triangle counts and software-GL frame time).

`preview14/*.js`, `index.html`, `assets/` ARE the source (there is no build step). See `/HANDOFF.md` for the full state of the project.
This folder is listed in `.assetsignore`, so it is never part of a Cloudflare deploy.

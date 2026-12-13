# Sculta Racer — project notes (what we did)

Browser 3D racing game (three.js). Live: https://sculta-racer.temp66081.workers.dev · Pages: https://raaghav99.github.io/wordCloud/
Repo `raaghav99/wordCloud`, dev branch `ccr-74ce5af6-qrvx8i`, release branch `main`.

## Workflow (every round)
update tests → `npm test` (≈1–2 min, Playwright) → commit → `npm run deploy` → check live → push `main` (+ dev branch).
Cache-busting: bump `?v=N` in `index.html`, `game.js`, and the tests (currently `v=42`).

## Done so far
- **Multiplayer:** bugs MP-01..18 and N1..N6 fixed (server prediction, anti-cheat, reconnect…). Details in `BUG.md` (not served publicly).
- **Gameplay:** AI cars finish and stop; earned speed (FLOW) with no cap; nitro uncapped and fades back; rail damage; ghost car removed; race music; liveries and accent colours.
- **Tracks:** only Green Valley enabled (`TRACKS_ON=[0]`).
- **UI:** phone landscape panels, menus fit without scrolling, installable PWA manifest, garage with live 3D car + Front/¾/Side/Rear buttons and drag-to-turn.
- **Scenery (Green Valley):** code-drawn sky gradient, cloud/mountain/hill rings, grass/asphalt/gravel textures, menu/lobby/win art, 8 Kenney Nature Kit CC0 low-poly trees (`assets/valley/trees/`).
- **Car 1 (Racer):** AI-made striped body, decimated to ~28k tris, re-baked texture, procedural wheels (`assets/car.glb`, 1.1 MB).
- **Car 2 (Muscle GT)** *(latest)*: `assets/car-muscle.glb` (1.2 MB). Garage **Car** selector, saved in `build.car`; AI drivers mix both cars; car id travels online in the `look` number (`car*64 + livery*16 + accent`, server mask `&255`); per-car paint calibration in the `CARS` list (`cal.ref/sill/blue`) so dark paint recolours properly.
- **Eifel Ring** *(new track, idx 3)*: ~3.4 km Nurburgring-style circuit (pit straight, esses, hairpin, long back section), `THEMES[3]` in `world.js`; `TRACKS_ON=[0,3]` in `game.js` and `server/room.js` (+ `SPACING[3]=4.9`). Key `4` or ☰ menu picks it; Enter after a race goes to the next track.
- **Stands and people** (`spectators.js`, no downloads): grandstands with ~500 seated fans each on the straightest stretches, a pit building with a control tower, fans with flags behind the fences, tyre stacks, marshal posts, a footbridge. Both tracks have them; trees keep out of them.
- **Car 3 (Italia GT)** *(new)*: open-top supercar, `assets/car-ferrari.glb` (0.6 MB, 32k tris), made from the free three.js example model `ferrari.glb` (a real Ferrari 458 Spider: **real brand; the licence is NOT verified, treat it as personal / test use only** - check it before the game is shared publicly). It has no paint texture, so `tools/make-car-parts.py` builds it from its single-colour parts (paint mesh = `body`, tinted by the garage colour; no stripes/liveries on it). `CARS[2].cal.flat = 1`.
- **Hosting:** Cloudflare Worker + Durable Objects, whole site bundled (`server/build-static.mjs`). Limit is 64 MiB uncompressed (old "3 MB compressed" limit is gone); bundle ≈ 6 MiB.

## Adding another car
1. Make the GLB (Gemini → hitem3d); nose +Z, Y up, textures embedded, CC0/CC-BY or your own.
2. Add `tools/cars/<name>.json` (wheel positions/size); run `tools/prepare-body.py` then `tools/make-car.py` (see `tools/README.md`) → `assets/car-<name>.glb`.
3. Add a line to `CARS` in `game.js` (file, name, `cal`). Max 4 cars online for now (2 bits).
4. Brighter base paint recolours best. Tests: `tests/assets.test.mjs` loops over car files.

(Spec for AI-made models, to paste into a Colab script: `tools/MODEL-SPEC.md`.)

## Next
- Crowd animation (bounce, flags flutter) is a vertex-shader effect in `spectators.js`; clouds drift in slow waves (`world.js update`).
- Optional: more props, a real Nordschleife-length track.
- More cars (1–2 more promised), optional props (tyre stacks, cones, flags), lighter AI-car LOD if phones are slow, "look at car" race camera.

## Rules we follow
- No secrets in chat (Cloudflare creds are proxy-injected). Only CC0/CC-BY assets; flag real-brand lookalike cars before a wide public release.
- Downloaded archives are untrusted (own folder, `python3 -I`).

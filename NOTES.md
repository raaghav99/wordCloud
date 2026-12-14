# Sculta Racer — project notes (what we did)

## READ ME FIRST (उठकर सबसे पहले यह पढ़ें)
**Live game** (https://sculta-racer.temp66081.workers.dev) = सिर्फ़ bug fixes (अभी v57): Italia कार हटी, multiplayer के bugs (आख़िरी खिलाड़ी का reconnect, room timer, देर से start), invite-link settings, "Room is full" संदेश, iOS आवाज़, GPU leak, touch बटन, उलटे billboards, garage में hint का दिखना, results पर "next race" टेक्स्ट.
**Hidden previews** (किसी जगह से linked नहीं, search में नहीं आते):
- `/preview5/` = सबसे ज़्यादा graphics (Ultra) हर जगह — laptop के लिए.
- `/preview6/` = **release candidate**: ठीक वही जो live जाएगा अगर merge करें (phone = Medium, computer = High).
**Merge कैसे करें:** `git checkout main && git merge release-candidate && npm run deploy` (पहले /preview6/ phone पर आज़माइए). Details: `MERGE-PLAN.md`.
**Loop:** हर घंटे अपने-आप चलता है (brainstorm → implement → test → bug fix → tests → फिर से). रोकना हो तो "stop" / "रुको" लिखिए.
**Rule:** प्रयोग कभी live में नहीं; live में सिर्फ़ bug fix + उसके tests.


Browser 3D racing game (three.js). Live: https://sculta-racer.temp66081.workers.dev · Pages: https://raaghav99.github.io/wordCloud/
Repo `raaghav99/wordCloud`, dev branch `ccr-74ce5af6-qrvx8i`, release branch `main`.

## Branches and the hidden preview (rule from the owner)
- **Experiments (new render, new look, anything risky) never go to the real game.** They live on the dev branch `ccr-74ce5af6-qrvx8i`.
- `main` = the real game in its root. Experiments are published as a hidden copy in `main/preview/` : https://sculta-racer.temp66081.workers.dev/preview/ (also `/wordCloud/preview/` on GitHub Pages). It has a red PREVIEW BUILD badge, `noindex`, and is not linked anywhere.
- To publish a preview: `git worktree add <dir> main`, run `tools/make-preview.sh <dir>`, commit only `preview/` (+ `robots.txt`) on `main`, deploy from that worktree (`npm run deploy`), push `main`. The root files of `main` stay as they were.
- When the owner approves a preview, its changes are merged into the real game (root) in a normal round.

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
- **Preview (not in the real game yet):** post-processing (soft glow, ambient occlusion, colour grade, neutral tone curve), clear-coat car paint, puffier smoke, worn road (rubber lines, patches, dusty edges), dirt verge, sharper phone rendering, closer camera, Graphics setting (Auto/Low/Medium/High, `?gfx=` overrides). Libraries: three.js examples (MIT) vendored in `vendor/postprocessing`, `vendor/shaders`, `vendor/math`.
- Optional: more props, a real Nordschleife-length track.
- More cars (1–2 more promised), optional props (tyre stacks, cones, flags), lighter AI-car LOD if phones are slow, "look at car" race camera.

## Rules we follow
- No secrets in chat (Cloudflare creds are proxy-injected). Only CC0/CC-BY assets; flag real-brand lookalike cars before a wide public release.
- Downloaded archives are untrusted (own folder, `python3 -I`).

## Ideas (brainstorm list; the loop adds to it)
- Graphics: rain + wet road with reflections; a dusk / sunset variant of Green Valley; lens flare; real HDR sky from Poly Haven (CC0); 2K PBR textures from ambientCG (CC0); screen-space reflections on the road (desktop only).
- Gameplay: rubber-banding AI that is gentle; rewind (Forza style) and a post-race replay with cinematic cameras; boost pads / nitro pickups on the road; sector times with green/red delta vs your best; a podium scene.
- Audio: layered engine loops (RPM crossfade), tyre screech tied to slip, wind that grows with speed, crowd roar when passing the grandstand.
- UI: speedometer as a full gauge with RPM arc; floating popups (+drift, overtake); a results screen with a podium; larger touch targets; safe-area padding for curved phone screens.
- Robustness (from the code audit): dispose post-processing passes when the Graphics level changes; try/catch + fall back to Low if the effects fail to compile; handle `webglcontextlost`; cache the Graphics level; rate-limit server messages; a finish that happens during a reconnect must be sent after resume.

## Loop log (newest last)
- 2026-12-13 22:34 UTC: loop created (hourly, fires into this session). State: Italia GT removed from the real game; live-game bug fixes written in the main worktree (server: last racer can resume, timer re-armed after eviction; client: late-start after track rebuild, invite-link settings, "Room is full" message, iOS audio resume, bad-URL 400); preview (v1) is live; Ultra graphics + HUD v2 + slipstream + finish camera + new crash sound are on the dev branch, not published yet (one failing test: Settings panel on a 740x250 phone).
- 2026-12-13 23:50 UTC (cycle 1): REAL GAME: bug fixes deployed (v49): last racer can resume after a drop, room tick re-armed after eviction, countdown follows the room clock after a track rebuild, invite-link joiners get saved settings, "Room is full" message kept, iOS audio resume, bad-URL 400; Italia GT removed. PREVIEW: /preview/ (v47 balanced) and /preview2/ (v50 max graphics: Ultra level, HUD v2 with timing tower + speed ring, slipstream, finish-line camera orbit, wind streaks, closer chase camera with side swing, 1400 darker skid marks, layered crash sound, effect-pass disposal + fallback + context-lost handling). Dev tests 177/177. Next: brainstorm -> preview3 candidates (results/podium screen, menu polish, audio layers, rain + wet road), keep bundle under ~24 MiB (each preview copy adds ~6 MB).
- 2026-12-14 00:25 UTC (cycle 2): REAL GAME (v52): + garage hint no longer shows through, phone results text says "next race". PREVIEWS: /preview/ (v47), /preview2/ (v50), /preview3/ (v53: weather Clear/Sunset/Rain via the ☰ list or ?weather=, folding garage explanations, camera side swing, darker skid marks, effect disposal + safe fallback). Previews now share the real game's assets and three.js (bundle 29.6 -> 8.7 MiB): tools/make-preview.sh <main-worktree> <name>. Dev tests 179/179 (one flaky countdown test seen once; passes alone). Next ideas: audio layers (engine RPM crossfade, tyre screech, wind), podium scene, rubber-band AI (gentle), brake-light bloom, 2K asphalt/grass PBR from ambientCG (CC0), HDR sky, speed-line polish, replay camera.
- 2026-12-14 01:05 UTC (cycle 3): PREVIEW /preview4/ (v54): real CC0 photo textures (ambientCG Asphalt031, Grass004, Ground037, Gravel043) for road, grass, verge and gravel; 4 previews now live (/preview, 2, 3, 4; all hidden, noindex). Dev: headlights on in rain/sunset, rain spray behind the wheels. Real game still v52. Next: audio layers, podium/replay camera, rubber-band AI, brake-light bloom, HDR sky; consider pruning /preview/ (v47) to keep the bundle small.
- 2026-12-14 02:20 UTC (cycle 4): REAL GAME (v55, bug fixes only): GPU geometry leak on every track rebuild fixed (sky dome disposed); touch buttons survive a vanished finger (try/catch) and clear on lost capture; tests: console errors now accumulate over a whole session (`g.allErrors`), countdown test no longer flaky (sampled in one page call), track-switch leak test. PREVIEW: /preview2/ (v50), /preview4/ (v54, PBR textures), /preview5/ (v56, latest); /preview/ and /preview3/ pruned (superseded). Dev tests 185/185. INFRA LESSON: Cloudflare refuses a deploy when the (gzipped) source map is over 15 MiB: wrangler.deploy.jsonc now has "upload_source_maps": false; keep the bundle small anyway (previews share assets/three.js when identical; a preview with NEW assets costs ~7 MB).
- (approx. 00:45 UTC, 2026-12-14) cycle 5: branch `release-candidate` created (real game v55 + all improvements, safe Auto graphics, 185/185 tests) and published as hidden /preview6/ (exactly what goes live if merged); /preview5/ = same code with Auto = Ultra; /preview2 and /preview4 removed. HUD and buttons now keep clear of curved phone screen edges (safe margins). MERGE-PLAN.md explains the merge. Note: older log lines above used wrong clock times (they were guesses); this one is from the machine clock.
- (machine clock ~02:15 UTC, 2026-12-14) cycle 6: REAL GAME v57: every second billboard faced away from the track (mirrored text) FIXED + test. DEV/RC: denser forest near the Eifel Ring, safe margins for curved phone screens, tools/update-rc.sh (refresh the release candidate from dev). `release-candidate` branch refreshed (contains main, 186/186 tests) and /preview6/ rebuilt from it. Next: more designer-eye checks (car close-up, menu, lobby), audio layers, replay/podium.
- (machine clock ~03:50 UTC, 2026-12-14) cycle 7: measured scene cost (Valley phone/Medium ~206 calls, 356k tris; Ring phone/Medium ~126 calls, 254k tris; Ring computer/High ~247 calls, 737k tris). Release candidate: trees cast shadows only on computers (tools/update-rc.sh does it), 186/186; /preview6/ refreshed. A worker restart paused the loop ~1 h (the hourly trigger queued two ticks). Next: more designer checks (car close-up, menu), audio layers, replay/podium.

## 2026-12-14 — Laptop lag investigation (Ultra / High)
Measured with software rendering (no real GPU here, so numbers are only *relative*), 960x540, Green Valley:
| level | ms/frame | note |
|---|---|---|
| Low | 330 | scene alone: ~232k triangles, 156 draw calls; ~192k of those also go into the shadow pass |
| Medium | 376 | |
| High | 576 | + ambient occlusion (GTAO) |
| Ultra | 768 | AO is ~38 % of the whole frame (re-draws the scene for normals); god rays, bloom, motion blur are cheap; 4096 shadow map vs 2048 ≈ 14 ms |
JS heap ~38 MB at every level: memory is not the problem. User's laptop: Chrome ~1.8 GB total with two windows (normal for 3D).
Findings / bugs:
- The resolution governor made Medium/High look pixelated while driving (it dropped pixel ratio to 0.6 under load and raised it again when stopped). Fixed: medium+ never goes below native pixels.
- On computers Ultra used 8x MSAA and pixel ratio up to 3 (phones were capped at 4x / 2). Now both are capped like phones.
- Governor now sheds in order: ambient occlusion → god rays + motion blur → resolution (test in tests/fixes.test.mjs).
- Four car bodies are ~28k triangles each and were drawn twice (main pass + shadow pass). Cars more than 80 m from the camera now skip the shadow pass (`shadowLOD()` in game.js).
- Ideas not done: lower-poly LOD cars, half-resolution AO, per-GPU benchmark at start (pick the level from measured frame time).
- 2026-12-14 07:36 UTC — tick: LIVE is now v65 = the "Low-look" release (preview7 design, Low graphics only, Graphics row says "Coming soon") + multiplayer fixes (seat takeover of a half-open socket, speed clamp, finish kept while offline, smooth catch-up instead of a 32 m jump after a dead patch) + the three earlier real-game fixes. 194/194 tests (incl. the real wrangler two-browser tests). Lesson: tools/update-rc.sh copies dev's index.html, which resets the cache version (?v=) — always re-bump after it. Next: wait for the owner's phone/multiplayer verdict; later remove the dead Medium/High/Ultra code from the live files.
- 2026-12-14 08:36 UTC — tick: health check only (owner still away): live v65 and previews 5/6/7 all answer 200; main in sync with origin. No code changes. Next: owner's phone/multiplayer verdict; then dead-code cleanup of Medium/High/Ultra in live.
- 2026-12-14 09:36 UTC — tick: health check only (owner still away): live v65 answers 200. No code changes; waiting for the owner's verdict.
- 2026-12-14 10:36 UTC — tick: health check only (owner still away): live v65 answers 200. No code changes.
- 2026-12-14 11:36 UTC — tick: health check only. Owner is awake and said not to change anything until the full change list is agreed (AI levels, room code + QR, collisions, exhaust smoke, nitro, drift, engine 0%, bystanders, engine sound). No code changes.
- 2026-12-14 12:20 UTC — owner asked to make the agreed list while busy. Built on local branch `next-features` (worktree nextwt, full suite 203/203) and deployed ONLY as hidden /preview8/ (live root unchanged, still v65): engine 0% = car crawls + "ENGINE DEAD"; AI Easy/Medium/Hard (Settings); speed lines in every graphics level; exhaust wisp; nitro flame with blue core; custom room code + QR (qrcode-generator MIT); crowd = Kenney Blocky Characters (CC0), 60 tris, arms wave. Also /preview-sounds/ (listen page for the muted.io CC0 engine pack, waiting for the owner to name the files). Not done yet: collision animation, drift feel, engine sound loops (needs the owner's labels).
- 2026-12-14 12:30 UTC — OWNER RULE: new previews go to GitHub Pages only (push main; Pages serves every folder in main). Cloudflare (npm run deploy) only for the real game and for multiplayer tests. Cloudflare currently serves root + /preview8/ + /preview-sounds/; previews 5-8 live on https://raaghav99.github.io/wordCloud/previewN/ (multiplayer does not work there).
- 2026-12-14 12:47 UTC — tick: health check only (owner is awake and driving the work). Live v65 ok. preview8 on GitHub Pages updated to v67 (particle textures, sun rays, HDRI, smoother drift, exhaust smoke). Next, awaiting owner: OK for hero trees + grass tufts (Quaternius CC0, downloaded in scratchpad/parts), engine-sound labels from /preview-sounds/, drift feedback.
- 2026-12-14 13:20 UTC — owner leaves the loop running. Done on local branch `next-features` (worktree nextwt, suite 210/210, v69), published ONLY to GitHub Pages: /preview8/ (no new trees) and /preview9/ (same + 2 natural Quaternius trees ×14-30 near the start, 91 KB each, made with bpy). Included: crash sparks glow+gravity, exhaust smoke REMOVED (owner), sun rays OFF by default (settings.sunfx), HDRI sky light dialed to 0.15 so brightness matches live (mean luma 137 vs 132; was 176 at 0.9), particle textures (Kenney CC0), smooth drift blend, dead engine at 0%, AI Easy/Medium/Hard, speed lines, nitro core flame, room code + QR, Kenney people crowd. TODO next: grass tufts (Quaternius Grass_Common_*), engine sound loops (owner must label /preview-sounds/ numbers; muted.io page has no per-file info), collision animation, more drift tuning on owner feedback. Source of `next-features` is NOT pushed (only preview folders in main) - push needs owner OK.
- 2026-12-14 13:55 UTC — loop cycle: kerb rumble (camera buzz + phone tap), suite 213/213 (v71). Built /preview10/ = preview9 + kerb rumble (GitHub Pages only). preview9 = trees + grass + air lines + body lean (v70). Ideas next: roadside poles/signs near the road, collision animation, engine sound loops (needs owner labels at /preview-sounds/), replay/podium. Owner asked: previews GitHub-only; preview 10 reserved for new stuff.
- 2026-12-14 14:48 UTC — tick: health check only (live: 200 game.js?v=65 pages9=200 pages10=200). Waiting for the owner's answer on tree/grass reduction for preview9 (offered: grass only near start, no tall tufts, ~30% fewer trees). preview9 = all-natural trees v72.
- 2026-12-14 16:05 UTC — loop cycle: grass + hero trees hidden when the camera is >110 m from them (perf), suite 214/214 (v73) -> /preview10/ (GitHub only). Waiting for owner's tree/grass reduction choice for preview9.
- 2026-12-14 16:50 UTC — owner (with a Gemini speedometer image + a screenshot circling a bare lawn): speedometer exactly like the image, grass livelier. Built /preview11/ (v74, suite 216/216): canvas rev-counter dial (0-7 x1000 rpm, ticks, numbers, blue->red arc, glowing needle, speed + km/h + gear text), grass tufts over the WHOLE lap in 160 m cells (1700 desktop / 700 phone, drawn only near the camera), strong wind sway for tufts, rolling light waves on the lawn. GitHub Pages only. Not done: reduce trees (owner has not answered), engine sound labels, collision animation.
- 2026-12-14 17:35 UTC — owner: speedometer 'not updating properly' + speed stuck at 151 after nitro. Measured: top speed identical to live v65 (211 km/h with nitro on a straight), so no physics regression; real findings: my dial used canvas shadowBlur every frame (1.27 ms/draw even on this PC, much worse on phones) -> rewritten (static layer cached, no blur, <=30 updates/s, 0.20 ms); phone triangles were 243k vs 131k live -> lighter phone build (fewer trees/grass/people) = 175k. preview11 v75. Open: ask owner what exactly they see at 151 (overheat limits top to ~88%, nitro tank empty, kerb/grass limits).
- 2026-12-14 17:43 UTC — tick: health check only (live: 200 game.js?v=65 pages11=200). Waiting for the owner: speed-limit options (a: no overheat speed penalty + longer nitro, b: higher normal top ~250 and nitro top ~378 km/h = server MAX_U 105 u/s, c: faster flow) for a preview12, plus what the screen showed at 151 km/h; tree reduction; engine sound labels.
- 2026-12-14 18:20 UTC — owner: better tree quality, 'max' to compare, different designs. Built /preview12/ (v76, suite 219/219): 8 Quaternius designs (5 common + 3 twisted/autumn-red), each light (tl_, ~60 KB) + full (th_, 220-460 KB, every leaf card + real trunk/branches) with LOD: trees within 75 m (45 m phone) of the camera swap to full, max 40 (8 phone); ?trees=max = every tree full (2.9M triangles, software GL frame 2.7x live; default 1.45x live). GitHub Pages only.

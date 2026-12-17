# Sculta Racer — end-to-end hand-off note (for an independent review)

Written 2026-12-14. Audience: another AI / reviewer with NO prior context. Please do not assume anything that is not written here; verify claims in the code and
by running the tests. Owner writes Hindi/Hinglish (speech-to-text, often garbled). Answers to the owner should be simple Hindi. This note is in English.

## 1. What the project is
A browser 3D racing game ("Sculta Racer"), three.js r187, plain ES modules, **no bundler**. Single player vs 3 AI cars, and online multiplayer (up to 8) through a
Cloudflare Worker + Durable Object (one `RaceRoom` per room code). Phone (Android Chrome, landscape, touch buttons) and desktop (keyboard).

Files: `index.html` (UI + CSS), `game.js` (game loop, physics, AI, HUD, effects, menus), `world.js` (tracks, sky, trees, grass, weather, LOD), `spectators.js`
(grandstands + crowd), `audio.js` (procedural engine sound, no audio files), `mp.js` (multiplayer client), `server/room.js` + `server/worker.js` (server),
`assets/` (cars, textures, trees, people, particles, HDRI), `tests/` (Playwright + node:test), `tools/make-preview.sh` (builds a preview folder).
Read `README.md`, `DEPLOY.md`, `NOTES.md` (long log, partly Hindi), `tests/README.md` first.

## 2. How to run / verify
* Tests: `npm test` (node:test, Playwright chromium, fake clock; ~3 min; includes two-browser `wrangler dev` multiplayer tests — "skipped 0" means they ran).
  Last full run on the preview code: **215 / 215 pass, 0 skipped** (live game code: 194/194). Never edit files while the suite runs.
* There is no GPU in the sandbox: frame-rate numbers below are from a *software* renderer and only good for relative comparison.

## 3. Where things live (important, easy to get wrong)
* **LIVE game** = root of branch `main`, deployed to Cloudflare (`https://sculta-racer.temp66081.workers.dev`). Currently **v65** (`game.js?v=65`). Deploy:
  `npm run deploy` from a checkout of `main` (credentials are injected by a proxy; see DEPLOY.md). Live has: Low graphics only, Graphics setting shows a disabled
  "Coming soon", all multiplayer fixes, the "preview 7" look.
* **Previews** = folders `/preview5 … /preview12` inside `main` (each a full copy of the game built by `tools/make-preview.sh`). Owner rule: **previews are served from
  GitHub Pages only** (`https://raaghav99.github.io/wordCloud/previewN/`, Pages serves branch `main` root; multiplayer does not work there — the Online button goes to
  Cloudflare). `.assetsignore` keeps preview5…12 out of the Cloudflare bundle (Worker limit 64 MiB uncompressed; bundle is ~24 MiB without previews, ~50 MiB with
  four previews — **do not remove those .assetsignore lines before a Cloudflare deploy**). `/preview-sounds/` (engine-sound listening page) is still bundled/served.
* **Source of the previews' code**: the built copies in `previewN/` ARE the source (no build step); `preview-src/` (in `main`) adds the tests, the Blender scripts and a
  runner. The branch `next-features` (full commit history of every preview step, head = preview 12 code, tests included at /tests) IS now pushed to origin. The
  branches `ccr-74ce5af6-qrvx8i` (old dev), `release-candidate`, `live-low` are older and out of sync. A reviewer should diff `preview12/*.js` against root `*.js`.
* Owner rules: experiments never change the root game of `main`; real game only gets bug fixes with passing tests and the owner's explicit OK. Licences allowed:
  CC0 / CC-BY / MIT (owner said licence is no problem for personal use, but the previews are public on GitHub Pages). Downloads are untrusted data.

## 3b. The previews at a glance (all on GitHub Pages: https://raaghav99.github.io/wordCloud/previewN/ ; multiplayer does not work there)
| Preview | What it is | Version |
|---|---|---|
| 5, 6, 7 | older experiments (5: Ultra-by-default; 6: all graphics levels; 7: Low-only design that became the live game) | old |
| **8** | the owner's favourite base: dead engine, AI levels, speed lines, textured nitro/smoke/sparks, QR + custom room code, new crowd, HDRI reflections; old low-poly trees | v69 |
| **9** | 8 + air streaks around the car, body lean, kerb rumble (this folder was later rebuilt: it also has all-natural trees + grass) | v72 |
| **10** | 9 + grass/hero trees drawn only near the camera (performance) | v73 |
| **11** | 10 + new speedometer dial + grass over the whole lap with wind (v75: cheaper dial, lighter phone build) | v75 |
| **12** | 11 + the owner's four tree files as the whole forest, with level of detail; `?trees=max` shows every tree full detail | v77 |
| **13** | 12 + frame-rate work, same picture: forest + grass cells are frustum-culled (Green Valley PC 337k → 216k triangles, phone 147k → 112k), idle particle pools skipped, minimap outline cached, speed lines from one pre-drawn streak, sky HDRI 512×256 (375 KB, was 1.4 MB) read once per visit, LOD slots go to the nearest trees | v78 |
| **14** | 13 + race feel (HTML overlay only, no GPU cost): F1-style 5 start lights, lap banner (lap time, green/red split vs your best, NEW BEST LAP), position pop-up (▲/▼, after the place holds 0.4 s), garage warning when a short Final drive caps top speed (the "stuck at ~150 km/h" case), Settings → Vibration on/off | v79 |
| **15** | 14 + light car body for rivals > 65 m from the camera (back to full under 55 m): vertex-coloured, ~4k instead of ~28k triangles, same paint/livery shader on the vertex colours; dents, repairs and clean-up always switch back to the car's own body first (the light one is shared). Example view with two far rivals: 312k → 265k triangles. Tools in `preview-src/tools/` | v80 |
| **16** | 15 + podium on the results card (2nd-1st-3rd steps, rises once per race, confetti when you win; hidden on screens under 300 px tall) and braking boards (150/100/50 m) before every real corner, outside the rail, facing the driver (13 boards on Green Valley; 4 instanced meshes). NOTE: a ghost car was tried for 16 and dropped: the game had one and it was removed on purpose (commit 3127dd6) | v81 |
| **17** | (v82): 16 + camera choice: Chase / Far (higher, further back) / Bumper (low on the nose; your own car is not drawn). Cycle it with the C key or the ☰ button; the choice is saved. Fix: difficulty and vibration were not saved across visits (saveSettings listed only 5 fields). Tests: `cam17` (6). |
| **18** | (v83): 17 + higher default speed (owner: "at least 160"): MAX_SPEED 56 → 62, so the default car cruises at ~172 km/h by itself (was ~159) before FLOW adds more; AI base pace 49 → 54 to keep the race balance. |
| **19** | (v84): 18 + laptop frame rate (owner: smooth on phone, laggy on an i5-1145G7 laptop = Intel Iris Xe built-in graphics). Built-in GPUs (Intel Iris/UHD, AMD "Radeon Graphics" APUs; read from WEBGL_debug_renderer_info) get the phone's scene budget (grass, trees, fans, 1024 shadow map, fewer shadow casters) with the desktop UI, and render at most 1.25x pixels; `?lite=1` / `?lite=0` force it. Green Valley start view: 365k → 248k triangles, 192 → 163 draw calls. Resolution governor: raising back needs ~6 s of good frames and locks after a failed raise (no flip-flop resizes = no periodic hitches). Diagnostics panel: F3 or the ` key while playing, or `?diag` / `?fps`: fps, frame times (median, worst 1%), hitches, CPU split physics/world/render, CPU- or GPU-bound, render scale, scene budget, triangles, draw calls, GPU name, with a 📋 Copy button. Tests: `lite19` (5). |
| **20** | (v85): 19 + drift look (owner: "drift is looking too bad"): skid marks are one continuous soft-edged strip per tyre (they were 0.55×1.3 m boxes laid SIDEWAYS once per frame = the black bricks); the chase camera follows the travel direction (part-way from the nose), so a drift shows the car sideways, with no swing/tilt flip on counter-steer; body lean from the slide angle, max ~7° (was up to ~10°, flipping with the steering sign); front wheels counter-steer along the travel direction; tyre smoke per second (not per frame) and left behind along the slide; tyre-rubber crumbs (owner's idea) that bounce on the road. Air lines (owner: "close to the body"): curved streaks that start at the nose, follow the body's measured shape over the roof and along the flanks a few cm off the paint, and trail off behind (bright head, fading tail). Rev needle: CVT idled at 3.7k standing still → idle; the dial reads ~0.8k at idle. Physics unchanged. Tests: `drift20` (8). |
| **21** | (v86): 20 + wing-tip vortex trails (owner: a trail behind the car, made for daytime): from ~110 km/h two thin white wisps spiral off the rear wing tips over the last ~1 s of their path, camera-facing ribbons that widen and fade with age; normal blending so they show on the road in daylight; stronger in the rain; cleared on a new race or a respawn. Tests: `vortex21` (4). |
| 22 | (v89): owner: "only 2 small white lines from the spoiler tips, like tail lights, the air being cut": the wing-tip trails are thin (~4 cm) soft-white air lines, very short (~0.12 s of path, a few metres), no spiral, tapering; opacity grows straight in proportion to speed, capped at half (0.5 at ~300 km/h). (v87 was red/white and longer: a browser still showing red has the old cached build.) The screen speed streaks and the air lines over the body are OFF (`EXTRA_LINES = false` in game.js brings both back). Tests updated (features, drift20, vortex21 +1). |
| 23 | (v90): built on 22. Owner: the 1st-place finish showed the trophy picture (`assets/win-bg.jpg`, there since preview 5 and in the live game) over the whole screen, hiding the camera that circles your car after the finish. The picture is gone in 23: only a light shade on the right behind the results card, so the finish orbit around the car and the light podium stay visible. Everything else as 22. |
| 24 | (v91): built on 23. Owner: "after the finish keep the camera circling the car; 1st/2nd/3rd a different crown each, everyone else only the orbit". A 3D crown pops up and floats, turning, over your car: 1st gold (5 points, balls, coloured gems, warm halo) + ~14 firework bursts in the sky around the car; 2nd silver (4 points, blue gems); 3rd bronze (low band, 6 small points). 4th and below: only the orbit. The results card sits on the right for the top three. Online: same by your place in the room. Cleared on the next race. Tests: crown24 (5). |
| 25 | (v92): built on 24. Owner: "instead of arrows use toggles: a left-right slider to steer, up-down for accelerate / decelerate". Phone controls: the ◀ ▶ buttons are a wide steering slider (`#steerpad`) and the ■ ▲ buttons a tall gas/brake slider (`#thrpad`); the knob follows the finger, how far = how much (analog steering, analog throttle and brake in the physics), springs back to the middle on release. Sliding up from the middle twice quickly = nitro burst (like the old double-tap). Speedometer moved to the bottom middle on phones, Tilt / Auto above the steering slider. Keyboard unchanged. Tests: pads25 (4), ui/race updated. |
| 26 | (v93): built on 25. Owner: "make the sliders look good, the UI feels weird". Restyled sliders only (same behaviour): frosted-glass track, thin groove with a centre mark, a coloured fill from the centre to the knob, a soft 3D knob with grip lines that springs back with a small bounce, glow while held (blue steering, green gas, red brake), slimmer arrows. Owner: "don't pollute the screen": on phones the controls are smaller (steer 176x50, gas 50x132, DRIFT/NOS 52 px), see-through and faded to 55% until touched, Tilt / Auto only in Settings, speedometer at 78%. |
| 27 | (v94): built on 26. Owner: sliders slim: a big round knob for the finger on one very thin 2 px line, no box around it (gas/brake the same; the knob tints green / red); NOS above DRIFT in one column next to the gas slider (less width); the speedometer sits under the map on the right (phones). |
| **88** | **newest preview** (v158, loop 32b): results show "Overtakes N" (places gained on the road, counted even while the place toast cools down; reset each race); the 📋 result button opens the phone share sheet when available (else copies). New list of 20 ideas (101–120) in IDEAS.md. Tests: `track88`; FULL suite 348/348 (also fixed a flaky FPS-button sync that the full suite exposed: track84 had only been run in sanity+menu before). Live game is still 28. |
| 87 |  (v157, manual play of 77–86 done, scripted Playwright + screenshots at 1280×720 and 640×300): FIXES: on a 640×300 phone the countdown help line ran under the Tilt/Auto pills (now hidden on short screens) and the grid tip overlapped the countdown number (tip moved higher); the idle start menu (60 s) now also wakes on resize/rotate (was blank until a touch). Not fixed: synthetic results card at 1280 looked off-centre/podium gap (screenshot used a faked result; not confirmed real). Tests: `track87`; sanity+look+menu 161/161. Next manual play after 96. Live game is still 28. |
| 86 | (v156, loop 31a): built on 85. F toggles fullscreen on desktop (ignored on phones, with Ctrl/Alt/Cmd, and while typing in a field); the start-menu key hint mentions it. Ideas 44, 80, 87 dropped with reasons (see IDEAS.md). Tests: `track86`; sanity+menu 94/94. Live game is still 28. |
| 85 | (v155, loop 30b): built on 84. First launch only: the start-menu hint also says "New here? In a race, ☰ then ❓ shows the controls" (gone after the first GO; the desktop key hint stays). Tests: `track85`; sanity+menu 94/94. Live game is still 28. |
| 84 | (v154, loop 30a): built on 83. A "📈 FPS" on/off option in ⚙ Options (same box as F3 on desktop), so phones can show frame rate too; not saved. A planned perf change (no per-car array in the AI step) was MEASURED first: ~5 µs per sim step both ways, no gain, so it was dropped (idea 88). Tests: `track84` (+ ui/track50/track73 counts); sanity+menu 94/94. Live game is still 28. |
| 83 | (v153, loop 29b): built on 82. A short arpeggio stinger on GO! (the 3-2-1 beeps stay plain) and at the single-player finish; follows mute and volume. FULL SUITE on this preview: 340/340. Tests: `track83`. Live game is still 28. |
| 82 | (v152, loop 29a): built on 81. The start menu stats line also lists your saved best lap per track ("Best laps: Green Valley 1:03.200 · Eifel Ring 1:41.500"). Looked at a 640x300 screenshot: it wraps to two lines and fits. Tests: `track82`; sanity+menu 94/94. Live game is still 28. |
| 81 | (v151, loop 28b): built on 80. The results show how far behind the winner you finished: "Race 2:30.000 (+2.50 s)". Tests: `track81`; sanity+look+menu 161/161. Live game is still 28. |
| 80 | (v150, loop 28a): built on 79. A "▲ 3rd place" / "▼ 4th place" toast when you gain or lose a place (2.5 s cooldown, never over another warning, also online). Tests: `track80`; sanity+mp+menu 133/133. Live game is still 28. |
| 79 | (v149, loop 27b): built on 78. The ☰ panel always opens scrolled to the top; the lap/position block pulses when it is rebuilt (new lap or place change), switched off by Calm cam. Tests: `track79`; sanity+look+menu 161/161. Live game is still 28. |
| 78 | (v148, loop 27a): built on 77. Results show wall hits ("Hits 3") or "✨ Perfect race" when there were no hits and no off-road time. FULL SUITE on this preview: 334/334. Tests: `track78`. Live game is still 28. |
| 77 | (v147, loop 26b): built on 76. A haptic tick on each countdown number and a double buzz on GO (Vibration setting respected). Tests: `track77`; sanity+menu+track30 95/95. Live game is still 28. |
| 76 | (v146, loop 26a): MANUAL REVIEW (scripted play with screenshots at 640x300, 740x360, 844x390: race, pause menu, ☰ options, results, countdown, lap banner). Found and fixed: on a short phone screen the grid tip ran under the left panel and the map; warnings now wrap inside the free space (test fails on the old CSS, passes on the new). Seen but NOT fixed: the "Hold ▲ to go" help line is partly hidden behind the Tilt/Auto pills during the countdown (not checked whether it is older than my changes). Pause menu, results card, ☰ panel, ▲▼ gap line and lap banner looked fine. Tests: `track76`; sanity+look+menu 161/161. Live game is still 28. |
| 75 | (v145, loop 25b): built on 74. Pause menu: shows your saved best lap, a 🏠 Menu button, and the hold-R hint; the card was made more compact (it overflowed at 640x300, caught by the track64 test). Tests: `track75`; sanity+menu 94/94. Live game is still 28. |
| 74 | (v144, loop 25a): built on 73. First run on a system set to "reduce motion" starts with Calm cam on (a saved choice wins); Esc closes the ☰ panel before it pauses; no wake-lock timer when the API is missing. New idea list 81-100 in IDEAS.md. Tests: `track74`; sanity+menu 94/94. Live game is still 28. |
| 73 | (v143, loop 24b): built on 72. Tooltips (title) on every ⚙ option button; no aria-label, so screen readers keep reading the live state text. FULL SUITE on this preview: 326/326. Tests: `track73`. Live game is still 28. |
| 72 | (v142, loop 24a): built on 71. If the game runs slowly (under ~20 fps for two 90-frame windows) in the rain, a one-time hint says "☰ → Clear weather helps". Tests: `track72`; sanity+look 109/109. Live game is still 28. |
| 71 | (v141, loop 23b): built on 70. "♻ Reset options" in the ⚙ Options list (two taps within 3 s) restores the seven comfort options to defaults. Tests: `track71` (+ ui/track50 counts); sanity+menu+track50 95/95. Live game is still 28. |
| 70 | (v140, loop 23a): built on 69. A 📋 button on the single-player results copies a one-line summary (track, place, time, best lap, difficulty). Tests: `track70`; sanity+look+menu 161/161. Live game is still 28. |
| 69 | (v139, loop 22b): built on 68. A soft click on menu/panel buttons (not on the driving buttons); follows mute and the volume setting. Tests: `track69`; sanity+menu+mp 133/133. Live game is still 28. |
| 68 | (v138, loop 22a): built on 67. The phone screen stays awake while racing (Screen Wake Lock; released in menu/pause/results/hidden tab). Tested with a mocked API. FULL SUITE on this preview: 320/320. Tests: `track68`. Live game is still 28. |
| 67 | (v137, loop 21b): built on 66. Gamepad polish: a "🎮 Controller connected" toast, and the controller rumbles with the same haptic events as the phone vibration (respects the Vibration setting). Tested with a mocked pad (no real pad here). Tests: `track67`; sanity+menu 94/94. Live game is still 28. |
| 66 | (v136, loop 21a): built on 65. Results card names the difficulty; leaving the page in the middle of a single-player race asks first (not online, not in the countdown). Tests: `track66`; sanity+menu+mp 133/133. Live game is still 28. |
| 65 | (v135, loop 20b): built on 64. If the browser blocks saving (private mode / storage full) the start menu says so. Tests: `track65`; sanity+menu 94/94. Live game is still 28. |
| 64 | (v134, loop 20a): built on 63. Pause menu names the track + difficulty and has a 🎵 Music on/off button (saved). Tests: `track64` (+ track56 regex); sanity+menu 94/94. Live game is still 28. |
| 63 | (v133, loop 19b): built on 62. A single-player race auto-pauses when you switch tab/app; the tab title shows live "P2 · Lap 2/3". FULL SUITE on this preview: 313/313. Tests: `track63`. Live game is still 28. |
| 62 | (v132, loop 19a): built on 61. Perf/battery: after 60 s with no input on the start menu the 3D backdrop stops drawing; any touch/key/mouse/gamepad wakes it; races never skip. Tests: `track62`; sanity+menu+mp+look 200/200. Live game is still 28. |
| 61 | (v131, loop 18b): built on 60. Desktop start menu shows a key hint line (P pause · T back on track · M mute · hold R restart). Tests: `track61`; sanity+menu+look 161/161. Live game is still 28. |
| 60 | (v130, loop 18a): built on 59. Perf: updateCamera reuses one Vector3 instead of allocating one every frame (less garbage; same look). Tests: `track60`; sanity+look+menu 161/161. Live game is still 28. |
| 59 | (v129, loop 17b): built on 58. The results lap list marks the fastest lap with ⭐ (2+ laps). Tests: `track59` (+ track32 relaxed for the star); sanity+menu+track32 95/95. Live game is still 28. |
| 58 | (v128, loop 17a): built on 57. A new personal-best lap buzzes longer; restart clears the corner-alert cooldown. FULL SUITE on this preview: 306/306. Tests: `track58`. Live game is still 28. |
| 57 | (v127, loop 16b): built on 56. Touch buttons have screen-reader labels (aria-label) and a yellow keyboard focus ring on buttons/selects. Tests: `track57`; sanity+menu 94/94. Live game is still 28. |
| 56 | (v126, loop 16a): built on 55. The pause menu shows "Lap 2/3 · P2 · 1:23.456". Tests: `track56`; sanity+menu 94/94. Live game is still 28. |
| 55 | (v125, loop 15b): built on 54. Calm cam now also removes the camera shake (nitro / kerb / off-track / hit) — for motion-sensitive players. Tests: `track55`; sanity+drive+menu 196/196. Live game is still 28. |
| 54 | (v124, loop 15a): built on 53. Optional 🔔 Corner alert (☰ panel, off by default): a soft tick + "⚠ Corner ahead" when you are fast (≥36), not braking and a bend ≥0.7 rad is coming; 3 s cooldown. Tests: `track54`; sanity+drive+menu 195/195. Live game is still 28. |
| 53 | (v123, loop 14b): built on 52. Colour-blind friendly minimap: the three rivals are a square / triangle / diamond (online: by paint), you are the round red dot. Tests: `track53`. Live game is still 28. |
| **52** | preview (v122, loop 14a): built on 51. 🔊 Volume full / medium / low (master gain x1 / 0.55 / 0.3) in the ⚙ Options row; saved; applied when the audio starts. Tests: `track52`. Live game is still 28. |
| **51** | (v121, loop 13b): built on 50. GAMEPAD support (Gamepad API): left stick / d-pad steer, RT gas, LT brake, A drift, RB / B nitro, Start = pause (edge, also resumes); only polled when a pad is connected; also listed on the How-to-play card. Tests: `track51` (mocked pad). Live game is still 28. |
| **50** | preview (v120, loop 13a): built on 49. The five comfort options (calm cam, speed unit, HUD full/minimal, steering, HUD size) now sit behind one "⚙ Options ▾" row in the ☰ panel, so the panel is short by default. Tests: `track50` (+ the option tests open the row first). Live game is still 28. |
| **49** | (v119, loop 12b): built on 48. 🔠 HUD size normal / large in the ☰ panel (left panel, speedometer and map x1.25); saved. ☰ panel 16 buttons. Tests: `track49`. Live game is still 28. |
| **48** | preview (v118, loop 12a, CODE REVIEW of 44–47): the How-to-play card said "Z / X gears"; the real keys are Q / E (and A D / W S also work): fixed + regression test that the card names only real keys. FULL SUITE on this preview: 295/295. Live game is still 28. |
| **47** | (v117, loop 11b): built on 46. 🎯 Steering response Soft / Normal / Sharp in the ☰ panel (wheel speed x0.6 / x1 / x1.45; measured 0.148 / 0.240 / 0.337 after 2 frames); saved. ☰ panel 15 buttons. Tests: `track47`. Live game is still 28. |
| **46** | preview (v116, loop 11a): built on 45. The running lap time in the left panel turns green when you are ahead of your best lap's pace at this point of the lap, red when behind (none before a best exists). Tests: `track46`. Live game is still 28. |
| **45** | (v115, loop 10b): built on 44. Profile stats line on the start menu (Races · Wins · Podiums, local races only, each race counted once; saved). ☰ panel now 14 buttons. Tests: `track45`. Live game is still 28. |
| **44** | preview (v114, loop 10a): built on 43. 🧹 HUD full / minimal in the ☰ panel: minimal hides the timing tower (position, lap, times, gap, speed stay); saved. Tests: `track44`. Live game is still 28. |
| **43** | (v113, loop 9b): built on 42. ❓ How to play card (phone + keyboard controls, tips) from the ☰ panel; a tap or key closes it (the key is not passed to the game). Calm camera and speed unit buttons moved from the Settings page (which no longer fit a 740×250 phone: fixes test caught it) into the ☰ panel; the ☰ panel scrolls inside on short screens (checked). FULL SUITE on this preview: 290/290 (run just before the last CSS-only tweak, then track43 re-run). Tests: `track42`, `track43`. Live game is still 28. |
| **42** | (v112, loop 9a): built on 41. ☰ panel: 🌿 Calm camera (no speed zoom, no sideways swing, no slide tilt: motion comfort) and 📏 Speed unit (km/h / mph, speedometer + results); both saved. Tests: `track42`. Live game is still 28. |
| **41** | (v111, loop 8b): built on 40. "🏁 FINAL LAP" line on the banner when the last lap starts; "Stuck? press T / tap ↺ Reset" hint when the car has barely moved for 4 s while racing. Tests: `track41`. Live game is still 28. |
| **40** | (v110, loop 8a, PERFORMANCE): built on 39. The left panel HTML (incl. timing tower) is rebuilt only when lap/order/drift total/best/damage change (key compare first); the minimap dots redraw at most every 30 ms. Measured in `perf40` (headless software GL): updateHud 0.029 → 0.024 ms per call (small, honest); same panel HTML with and without the cache. Live game is still 28. |
| **39** | (v109, loop 7b): built on 38. Rain on the roof: a soft filtered-noise hiss while it rains during countdown/race/finish; silent when paused (garage or pause menu) and in clear weather. Tests: `track39`. Live game is still 28. |
| **38** | (v108, loop 7a): built on 37. Restart during a race: hold R for 0.8 s (single player; a tap only shows "Hold R to restart…"; online nothing). FULL SUITE on this preview: 284/284 pass. Tests: `track38`. Live game is still 28. |
| **37** | (v107, loop 6): built on 36. PAUSE MENU: P / Esc or ☰ → ⏸ Pause (single player, countdown or racing): the world stands still, engine/music hushed; Resume (P / Esc / Enter) or ↻ Restart (R); a new race closes it; refused online (the room cannot wait) and after the finish. Garage pause is separate and unchanged. ui test: ☰ panel has 10 buttons. Tests: `track37`. Live game is still 28. |
| **36** | (v106, code review of 29–35 with phone screenshots): the build badge said PREVIEW29 in 30–35 (fixed + test: badge number = title number); the ↺ pill wrapped on two lines on a phone and sat on the badge (now "↺ Reset", no wrap). Gap line, CLEAN LAP banner, grid tip and results card checked on a 640×300 phone: fine. Tests: `track36`. Live game is still 28. |
| **35** | (v105, loop 5): built on 34. Gap to the car just ahead (▲) and behind (▼) in seconds in the left info panel, local and online (distance along the track at your speed, min 15 u/s). Tests: `track35`. Live game is still 28. |
| **34** | (v104, loop 4, PERFORMANCE): built on 33. The HUD built and sorted the race order 3 times per frame (rank twice + the timing tower); now one shared list per frame (3.00 → 1.00 builds/frame, measured in `perf34`). Looks and plays the same; the results card still sorts fresh. Online untouched (rank online unchanged). Live game is still 28. |
| **33** | (v103, loop 3b): built on 32. One short tip on the grid while the lights count down (6 tips, a different one each race). Tests: `track33`; full suite run on this preview (every 5th). Live game is still 28. |
| **32** | (v102, loop 3): built on 31. A lap with no wall hit and no off-road shows "✓ CLEAN LAP" on the lap banner; the results card lists every lap time with a ✓ for clean ones. Tests: `track32`. Live game is still 28. |
| **31** | (v101, loop 2): built on 30. The game opens on the track you raced last (saved as `sr:lastTrack`; not saved online; `?track=` still wins). Weather was already remembered. Tests: `track31`. Code review of 29–31 done: T guarded (countdown, start line, finish, 2 s cooldown) with a regression test. Live game is still 28. |
| **30** | (v100, loop 1b): built on 29. Race summary on the results (top speed, time off-road), phone buzz on every gear shift and lap, online test that T (back on track) keeps the room and the other player's view fine. Tests: `track30`, `deploy` (T online). Live game is still 28. |
| **29** | (v99, improvement loop 1): built on 28. Wrong-way warning (facing against the track >1.2 s), ↺ Back on track (key T / the ↺ pill; same place on the road, so safe online), results show your race time and the delta vs your saved best. Tests: `track29`. Live game is still 28. |
| **28** | **the LIVE game** (v98): owner: "no slider concept: go back to before the sliders". preview 28 = **preview 24** exactly (crowns at the finish, the old round ◀ ▶ / ■ ▲ touch buttons); the slider work of 25-27 is dropped. Only change: the left / right steering buttons are bigger (92 px, 84 px on short screens; were 74 / 68). On a laptop / desktop (mouse or touchpad: hover + fine pointer) the touch buttons never show, even with a touch screen; pressing a driving key hides them (body.kbd), a touch on the screen shows them again. Tests: kbd28. Results card on phones (owner bug: "Next is cut off and the next race starts by itself"): only the Next button goes on (a touch on the card / screen used to start the next race after 1.5 s), the button sticks to the card bottom so it is always visible, a tighter card on short screens, map + speedometer hidden under the results. Desktop: click anywhere still goes on. The tests are the preview-24 set again (pads25 removed, ui/race back to the buttons). | Results card: a ↻ Retry button next to Next (same track again). **Promoted to the live game (root files + /tests) on 2026-12-15 at the owner's request; Cloudflare redeployed.** Live multiplayer cross-checked with two browsers on the workers.dev URL (create + join by code, start, each sees the other's car where it is, no page errors). Bug found + fixed on the way: `server/deploy.js` served `.mjs` as octet-stream, so the room QR code module could not load on Cloudflare (now text/javascript; also .hdr/.bin/.txt/.ico types). **Full regression run against the live Cloudflare site** (`LIVE_URL=https://sculta-racer.temp66081.workers.dev npm test`): 272 tests, 271 pass, 1 skipped (the GitHub-Pages redirect test cannot run on the official site). Multiplayer tests reviewed (owner): new `tests/deploy.test.mjs` runs the production entry (`wrangler dev -c wrangler.deploy.jsonc`, anti-cheat ON) or the live site: every bundled file's content type, and a two-browser room where both cars really drive (the older e2e test teleports on a relaxed server); the e2e test now also checks the crowns online and that online results have no Retry. Testing is by scope now (owner): `preview-src/run-tests.sh sanity` + the scope a change touches (`mp`, `drive`, `look`, `menu`), `all` only before a big release.
Source of the newest preview and its tests: `preview-src/` (see its README; `preview-src/run-tests.sh` runs the suite on a temporary copy, live files untouched; `PREVIEW=previewN` picks another folder). Checks of the newest previews: `preview-src/tests/perf13.test.mjs` (13), `feel14.test.mjs` (14), `lod15.test.mjs` (15), `podium16.test.mjs` (16).
Cloudflare still serves only the live game (+ `/preview-sounds/`); previews 5–17 and `preview-src` are in `.assetsignore`.

## 3c. Other work in the same repo (added by another Claude session on 2026-12-14, not by this thread)
`main` also contains `depth-arcade/`, `arcade-hub/`, `dogfight/`, `brawl/` (a separate "Depth Arcade" game hub: dogfight + Brawl Arena, own Pages build / own worker). It says Sculta
is untouched; verified: the root game files (`game.js world.js mp.js audio.js spectators.js index.html`) are byte-identical to what the live Cloudflare site serves (v65).
`.assetsignore` was extended by that session (`depth-arcade`, `arcade-hub`); `dogfight/` and `brawl/` are NOT ignored, so a Sculta Cloudflare deploy would also bundle them (small, a
few hundred KB, but check the bundle size line of `npm run deploy`). Two sessions pushing to `main`: always `git fetch` + merge before pushing; never force-push.

## 4. What exists, by release
**Live v65 (main)**: preview-7 look (ambientCG CC0 road/grass textures, Kenney CC0 trees, sway, weather buttons, new HUD, spectators, Eifel Ring track), Low graphics
only, multiplayer fixes (server anti-cheat: stationary cheater can't finish, oversize/flood limits, double finish counts once, seat takeover of half-open socket,
speed clamp at `MAX_U` 105 u/s, finish while offline is kept and re-sent, smooth catch-up of remote cars instead of jumps).
**Preview 8**: dead engine at 0% (car crawls, "ENGINE DEAD"); AI Easy/Medium/Hard (Settings, `DIFFS` in game.js); speed lines in every graphics level (2D canvas);
nitro flame with blue core (textured); crash sparks glow + gravity; custom room code + QR code (`vendor/qr`, MIT qrcode-generator); crowd = Kenney "Blocky
Characters" CC0 (60 triangles, arms wave in vertex shader); Kenney particle textures (smoke/fire atlases, CC0); smooth drift blend (`player.driftAmt`); sky HDRI
(Poly Haven CC0) used only for reflections at intensity 0.15 (higher made the picture much brighter); sun rays/lens flare exist but are OFF (`settings.sunfx`);
exhaust smoke was built then REMOVED at the owner's request.
**Preview 9**: + air-flow streak lines around the car at speed, stronger body lean (~6.5°) and braking dive, kerb rumble (camera + phone vibration).
**Preview 10/11**: grass tufts (Quaternius CC0) over the whole lap in 160 m cells (drawn only near the camera), strong wind sway, rolling light waves on the lawn
(ground shader), new speedometer = canvas rev-counter dial (0–7 ×1000 rpm, needle, blue→red arc; speed, km/h, gear as text).
**Preview 12 (latest)**: forest = the owner's four tree files (oak, apple, cherry blossom, palm; supplied by the owner, simplified with Blender `bpy`: light ~320 tris
~55 KB, full ~2600 tris ~200 KB) with level of detail: trees within 75 m (45 m phone) of the camera swap to the full version (max 40 / 8 on phone), updated every 0.2 s;
`?trees=max` = every tree full detail (2.4 M triangles, for comparison only). Phone build has fewer trees/grass/people.

## 5. Measured numbers (software GL, 960×540, one view on Green Valley; relative only)
Live ≈ 212k triangles / 172–208 ms; preview 12 default ≈ 337k / 225–240 ms (≈1.2×); `?trees=max` ≈ 2.38M / 436–470 ms (≈2.3×). Phone-size view: live 131k, preview ≈175k.
Top speed on a straight with nitro is **identical (211 km/h) in live and preview** → the owner's complaint "speed never goes above 151 after nitro" is NOT a
regression I could reproduce (see bugs).

## 5b. Memory check (real Chromium via CDP, headless, Green Valley, 960x540; 2026-12-14) — live v65 vs preview 12 (v77)
| | live v65 | preview 12 |
|---|---|---|
| JS heap after load / after ~30 s race / after 6 track rebuilds | 8.5 / 9.4 / 10.3 MB | 8.7 / 9.8 / 10.2 MB |
| GPU textures (count) / texture memory estimate (w*h*4*1.33) | 27 / ~72 MB | 40 / ~87 MB |
| geometries after load / after 6 rebuilds | 83 / 82 | 81 / 81 |
Findings: no leak (6 rebuilds via the Rain/Clear weather buttons: textures 40→40, geometries 81→81, heap flat); preview 12 costs ~+15 MB texture memory (people atlas 1536x1024,
particle atlases, HDRI + PMREM, tree textures); the big consumers were already the road/grass PBR photo textures. Rough GPU estimate 100–120 MB total (unmeasured on a real
phone). `?trees=max` memory was NOT measured (software renderer too slow at 2.4M triangles; estimate: +~6 MB of tree textures, the cost there is frame time, not memory).
Cheap further saving if wanted: halve the crowd atlas (assets/people/atlas.png 1536x1024 → 768x512, ≈ -6 MB). The existing test "rebuilding the track … does not leak GPU memory" covers the leak check.
Probe used: `preview-src/blender/` has fps/triangle probes; the memory probe is the CDP `Performance.getMetrics` + `renderer.info.memory` pattern described here.

## 6. NOT done yet (owner asked, or planned)
1. Collision animation ("looks weird") — untouched. 2. Engine sound upgrade: needs real loops; the muted.io CC0 pack (68 field recordings, no labels anywhere) is
analysed but **my labels are guesses** (38 of 68 "unclear"); owner must listen at `/preview-sounds/`. Nothing from it is in the game. 3. Roadside poles/signs, replay,
podium screen. 4. Reduce number of trees/grass if lag appears (options proposed, owner has not chosen). 5. Speed-limit options (a: no overheat speed penalty + longer
nitro, b: higher normal top ~250 / nitro ~378 km/h = server `MAX_U`, c: faster "flow") — owner has not chosen. 6. Medium/High/Ultra graphics exist in code but are
disabled in live ("Coming soon": laggy/blurry on the owner's laptop); dead code remains. 7. (done) Preview 12 source + tests are now in `main/preview-src`; the git history branch `next-features` is still local only.

## 6b. Frame-rate work still open (measured on preview 13, Green Valley, one view)
* (done in preview 15) Car bodies were the biggest cost (~28k triangles each); far rivals now use a ~4k light body.
* Phone: `antialias: true` at pixel ratio up to 2 is expensive; turning MSAA off on phones (or capping the ratio at 1.5) is the next big lever, but changes the look: owner to decide.
* Smoke overdraw while drifting (big soft particles), and the full-screen nitro glow (`#fx`, inset box-shadow) on phones.
* "Speed stops near 151 km/h": with the Final drive slider at the far "short" end, 6th gear's redline is ~149 km/h and torque is 0 at the redline, so nitro cannot pass it.
  Likely cause of the owner's report; the garage could warn about it (not changed: gameplay).

## 7. Known bugs / risks / things that are unverified — please review these first
* **Unreproduced owner report**: speed stops near 151 km/h even after nitro. Candidate causes (all by design): overheat (after ~5 s of NOS: top speed ×0.88, power ×0.75),
  empty nitro tank, driving on grass/kerb (off-road cap 26 u/s ≈ 94 km/h), car build (wing/gearing lowers `S.top`). Not confirmed on a real phone.
* **Speedometer**: owner said it "does not update properly". Found and fixed a real perf bug (canvas `shadowBlur` every frame, 1.27 ms/draw even in the sandbox); now cached
  static layer, ≤30 updates/s (0.20 ms). Still unverified on a real phone. The needle shows engine rpm, the big number shows km/h (they differ between gears).
* **Real-device performance is unmeasured** (no GPU here). Per-frame cost scales with triangles because instanced meshes are never frustum-culled (`frustumCulled=false`);
  grass cells and LOD are the mitigation. Risk: LOD swap may "pop" at 75 m; grass cell pop at ~110 m margin.
* Drift tuning (`driftAmt` blend, counter-steer assist 0.4, throttle-dependent slide decay) passes tests but the owner has not confirmed it feels right.
* Multiplayer: reconnect-finish path is only simulated; the owner has not played with real devices. Previews cannot do multiplayer at all (GitHub Pages).
* Brightness: HDRI sky light was too bright at intensity 0.9 (mean luma 176 vs 132 live); now 0.15 (137). Owner may still find preview brighter.
* Licences: owner's tree files have unknown licence/provenance (looks AI-generated, 3 textures each); they are now public on GitHub Pages. Quaternius grass = CC0 (free
  "Standard" pack). Kenney characters/particles/trees = CC0. Poly Haven HDRI = CC0. `qrcode-generator` = MIT.
* Palm + cherry-blossom trees in an alpine valley look odd; owner chose them.
* `tests/` helpers fake `performance.now`/clock — code that depends on real timers (gauge throttle, LOD timer) is only partially exercised by tests.
* Dead/old code: Medium/High/Ultra pipeline, `HERO_TREES` flag (preview 8 vs 9+), unused `sunfx`. `NOTES.md` is long and mixes Hindi/English.

## 7b. What was tried, kept, rejected (so you do not redo it or re-propose it)
* **Graphics levels**: Medium/High/Ultra (post chain: GTAO, god rays, bloom, motion blur, MSAA 4x, resolution governor, shadow LOD) were built and tuned; on the owner's
  laptop Medium–Ultra lagged or looked blurry (the governor dropped resolution). Decision: live = Low only; the rest is dead code behind "Coming soon". Do not re-enable.
* **Exhaust smoke**: built (soft grey puffs from the pipes), owner did not like it → removed. **Sun rays / lens flare**: built as a 2D canvas, owner asked to switch it off
  (code kept, `settings.sunfx`). **HDRI sky light** at 0.9 made the whole picture much brighter; reduced to 0.15 (reflections only).
* **Trees**: Kenney low-poly (live) → Quaternius "natural" trees (several decimation attempts: heavy decimation of the trunk makes shards; leaf cards must be kept as
  whole cards and scaled up; trunk replaced by a tapered 8-gon for the light tier) → owner disliked mine and sent his own four GLBs → those are now the forest. Quaternius
  twisted trees turned out red/autumn and their full-detail trunks were bare; dropped. Palm kept by the owner's decision.
* **Grass**: texture-only → Quaternius tufts near the start → tufts over the whole lap in 160 m cells + wind sway + lawn ripple shader (owner: "make the grass lively").
* **Speedometer**: old conic ring → canvas dial like the owner's reference image (AI-generated Gemini image) → made cheap after a "not updating properly" report.
* **Drift**: binary drift switch → smooth `driftAmt` blend (fast on, slow off), throttle holds slide, mild counter-steer assist (gain 0.8 broke two old tests, 0.4 kept).
* **Engine sound**: only analysed (no sound change in any build). **Multiplayer**: live only; previews inherit the server unchanged.
* **Performance levers used**: no shadows for far trees/grass, grass in cells, LOD, phone-specific counts, cached dial, instanced meshes everywhere.

## 8. Suggested review tasks for you
1. Run `npm test`; confirm 215 pass on a checkout where root == preview12 code (copy preview12/*.js + assets over root in a scratch dir). 2. Read `world.js` tree/LOD/grass
code and `game.js` `drawGauge`, `stepPlayer` (drift, nitro, overheat) for bugs. 3. Check the Cloudflare/GitHub deploy hygiene (.assetsignore, bundle size). 4. Check anything
that could make the game heavy on a mid phone. 5. Tell me which "unverified" items are most likely real bugs.

## 9. Pending questions to the owner
Speed-limit option (a/b/c) and what was on screen at 151 km/h; reduce trees/grass?; engine-sound labels; delete previews 9–11 (preview 12 contains everything)?; grass tufts are Quaternius's — replace with the owner's own files? (The owner decided to keep the palm.)

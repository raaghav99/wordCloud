# Sky Brawl (preview1)

Platform fighter in the style of Brawlhalla/Smash: damage % raises launch distance, win by knocking rivals past the blast zones. 4 fighters (sword, hammer, spear, twin blades), 2 stages (one with a moving platform), 2-4 combatants, bots (3 levels) or 2 players on one keyboard, gamepad, touch controls.

**v2 (2.5D):** Three.js 3D fighters and stages, side-view play on the z = 0 plane (the sim is still 2D), perspective camera that swings/tilts with the action. All art (procedural models, toon shading + outlines) and sound (Web Audio synth) are generated in code, no third-party assets. three.js is the vendored copy in `/vendor` (copied next to the page by `build.py`).

**Combat:** 3-hit light chain (any light → jab → finisher by direction; finU launches), heavy-up launcher, cancel on hit into chain / heavy / special / jump (juggle) / dodge, combo damage scaling + forced knockback at 5 hits, ESCAPE (dodge out of a 2+ hit combo), one special per fighter on a meter (fills by hitting and being hit; key I / R-Shift / gamepad B / SPECIAL touch button). Hit-stop scales with damage; inputs buffer through hit-stop.

- Source: `skybrawl/src/*` (head.html, engine.js, world.js [stage data], fight.js [sim, moves, specials, bots], render.js [pose rig, camera, FX/HUD overlay], r3d.js [Three.js scene, models, stages, portraits], ui.js). `python3 skybrawl/build.py` assembles `skybrawl/index.html` and copies it plus `vendor/three*.js` to `depth-arcade/skybrawl/preview1/`. It is an ES module, so it must be served over http (Pages, `python3 -m http.server`), not opened via file://.
- Tests: `NODE_PATH=$(npm root -g) node --test skybrawl/tests/skybrawl.test.mjs` (boot, physics, knockback scaling, bot matches on both stages, keyboard, touch, 2 players, combos/special; uses software WebGL).
- Debug URL: `?auto=1&bots=1&skip=1&n=4&stage=1&lvl=2&seed=5` (skip the menu and run a bots-only match); `window.__sb.step(n)` advances the sim by n 1/120 s steps.
- Tuning lives in `fight.js`: `BASE` (move frames/damage/knockback, chain moves), `SPECIALS`, `CHARS` (speed, jump, weight), `LV` (bot levels), movement in `sFree` (ground/air accel, FALLM fall gravity), knockback = (kb + kbs*(dmg/100)^1.3) / weight.

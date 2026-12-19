# Sky Brawl (preview1)

Platform fighter in the style of Brawlhalla/Smash: damage % raises launch distance, win by knocking rivals past the blast zones. 4 fighters (sword, hammer, spear, twin blades), 2 stages (one with a moving platform), 2-4 combatants, bots (3 levels) or 2 players on one keyboard, gamepad, touch controls.

All art and sound are procedural (canvas drawing + Web Audio synth), no third-party assets, nothing to download.

- Source: `skybrawl/src/*` (head.html, engine.js, world.js, fight.js, render.js, ui.js). `python3 skybrawl/build.py` assembles `skybrawl/index.html` and copies it to `depth-arcade/skybrawl/preview1/index.html`.
- Tests: `NODE_PATH=$(npm root -g) node --test skybrawl/tests/skybrawl.test.mjs` (boot, physics, knockback scaling, bot matches on both stages, keyboard, touch, 2 players).
- Debug URL: `?auto=1&bots=1&skip=1&n=4&stage=1&lvl=2&seed=5` (skip the menu and run a bots-only match); `window.__sb.step(n)` advances the sim by n 1/120 s steps.
- Tuning lives in `fight.js`: `BASE` (move frames/damage/knockback), `CHARS` (speed, jump, weight), knockback = (kb + kbs*(dmg/100)^1.3) / weight.

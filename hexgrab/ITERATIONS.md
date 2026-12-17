# Hexgrab: iteration record (New Games workstream, casual strategy / territory)

## Round 1: research and concept choice (2026-12-15)
Research (WebSearch): Land War (8-player local territory party game, simultaneous moves, "simple controls for casual friends"), plus known designs paper.io (territory by moving), Flood-It / colour flood (absorb neighbours), Blotto-style and rock-paper-scissors simultaneous-reveal duels. Search results were thin beyond Land War; the rest is from design knowledge.

Shortlist:
1. **Hexgrab (simultaneous-pick territory grab)**: all players secretly pick ONE tile next to their land; all picks resolve at once; more friendly neighbours wins, ties bounce, you can steal weaker tiles. Benefit: no waiting for 7 other turns (everyone acts every round), ~10 s rounds, bluffing/reading rivals, tiny rule set. Complexity: low-medium. Risk: stalemate late game; tie frustration.
2. **Colour Flood royale**: shared hex grid, each turn pick a colour to absorb same-colour neighbours. Benefit: very easy. Risk: strictly sequential for 8 players (slow), little interaction, colour-blind issues. Rejected.
3. **Simultaneous-reveal duels (towers + armies)**: each round assign troops to towers, reveal, majority takes tower (Blotto). Benefit: deep bluffing. Risk: needs numbers/reading UI (a wall of text/numbers), harder for 8 on a phone. Rejected for the first prototype; could become a later mode.

Pick: **Hexgrab**. For 6-8 players: simultaneous rounds scale with player count (no downtime, a round is the same length for 2 or 8), one tap per round suits phones, the whole state is one 61-tile board readable at a glance, tie-bounce creates natural "who else wants this?" tension and comedic reveals, and a pure step(state, picks) function maps 1:1 onto a mp.js relay (server collects picks, runs step, broadcasts).

## Rules (rules.js, pure and deterministic)
61-tile hex board (radius 4), homes spread around the outer ring (home tiles cannot fall). Centre tile = 3 pts, inner ring = 2, others 1. Each round: pick a tile adjacent to your land. Strength = your tiles touching it. Unique highest strength wins an empty tile; to steal a tile you need strength greater than the owner's own neighbours around it. Equal best strength bounces (nobody gets it). 18 rounds (or earlier if the board is full and nothing can flip). Most points wins, tiebreak by tiles.

## Round 1: build (preview1)
Source `hexgrab/previews/preview1/{index.html,game.js,rules.js}`; build with `hexgrab/build-preview.sh` into `depth-arcade/hexgrab/preview1/`. Single-player vs 5 or 7 deterministic bots (personalities from seat + seed). Tap a glowing tile (white = empty, red = stealable), LOCK IN / tap again / 7 s timer; reveal phase shows every player's flag on its target, red X on bounces; results card with ranking. 3D pieces are procedural three.js (towers, castles, coins). See CREDITS.txt.

## Round 2: playtest findings and fixes
- Screenshots (390x844 phone, 1280x720 laptop) looked at. Found: board clipped at phone edges and overlapping the bottom UI on laptop (camera fit retuned); round bar visible on the menu and unowned tiles showing towers behind the menu (hidden; regression asserts in smoke.test.mjs); reveal flags too small (enlarged).
- Bug: ring-walk produced undefined home tiles (only 3 players had land). Regression: rules.test.mjs "homes on outer ring".
- Balance: with the first defence rule (+1 for the owner) bots stole only about 2.5 tiles/game and matches ended in a 8/8/8/8 stalemate. Removing the +1 gives about 18 steals/game and a larger score spread (mean spread 6 -> 12 pts). Kept.

## Tests (scoped only): `node --test hexgrab/tests/rules.test.mjs hexgrab/tests/smoke.test.mjs` (run build-preview.sh first); `node hexgrab/tests/shots.mjs <dir>` writes screenshots.
13 tests, 13 pass, 0 skipped. Not tested: real touch gestures beyond Playwright tap/click, audio (none), mp.js integration (not built), real GPU performance (software GL only).

## Next
Sound + haptics on reveal; colour-blind patterns/numbers on towers; fixed human colour vs player-chosen; round timer sync and picks relay over mp.js (host runs step()); "steal preview" hint (show defence number on hover); second mode with the Blotto-style troop split; hub card (not added: existing hub untouched).

## Round 2 (partial, stopped early by owner request)
Added: YOU chip + pulsing outline on your land, first-rounds coach line, strength labels on contested/stolen tiles (e.g. "2 vs 1 guard", "2 = 2"), synthesised sounds + mute button, per-seat symbols (3D tower icons + HUD), auto-skip when no legal move. Existing 13 tests still pass; the labels, touch-tap test, 2-player and restart-mid-match tests were NOT written.

## Next steps
1. Playwright touchscreen tap test (hasTouch), restart-mid-match, 2-player and resize/rotate regression tests; eyeball the strength labels on a real contested reveal.
2. Verify the label wording reads clearly for three-way ties; add a "steal preview" (defence number) on hover.
3. Wire mp.js (host runs step(), clients send picks) and add a hub card when the owner approves.

## Round 3 (sequential loop, full cycle 2026-12-16)
Ideas: (1) paid-off test debt for round-2 features (YOU chip, unique seat symbols, coach hint, real touch tap, mute, restart mid-match, rotate/resize), DONE; (2) fine-tune found by the tests: a tie on a guarded tile read "3 vs 3 guard" although ties bounce; now reads "3 = 3 guard", DONE; (3) steal preview (show the defence number on hover/tap before locking in), deferred; (4) Blotto troop-split second mode, deferred (large); (5) mp.js picks relay + hub card, needs owner approval; (6) end-screen stats, deferred.
Tests: 17/17 pass (rules 7, smoke 10; 4 new). Label wording is now asserted against a regex across a whole match.

## Round 4 (continuous window, 2026-12-16)
Ideas: steal preview (shows "N vs M guard: you take it / bounces / too weak" on the selected enemy tile before lock in), DONE and tested. Note: `claimable()` only offers enemy tiles you can already beat, so the preview mostly confirms; showing the too-weak tiles as greyed targets is a possible next step. Deferred: Blotto troop-split mode, end-screen stats, mp.js (approval).

## Tick 2026-12-16 pair 3 (light): hint shows how many neighbouring enemy tiles are too strong to take. Smoke test added, 9/9.

## Tick 2026-12-16 pair 3 round 2 (light): results show your record (wins in games) on this device (hexgrab:rec). Test added.

## Tick 2026-12-16 set B (light): too-strong neighbour tiles get a dim grey ring (weakTiles). Test added, 4/4 scoped.

## Tick 2026-12-16 set B (light): last three seconds of the pick timer tick (human rounds only). 4/4 scoped.

## Tick 2026-12-16 set B (light): R twice restarts the match (and fixed R-twice for a page younger than 2 s). 12 smoke tests ok.

## Tick 2026-12-16 set B (light): P pauses the pick timer (and the match). Test added; also kept the R-twice handler intact after a comment slip.

## Tick 2026-12-16 set B (light): bot level chips (Easy/Normal/Hard, aiPick noise scaled, hexgrab:level). rules 11/11, smoke ok.

## Tick 2026-12-17 set B (light): Enter/Space on the results screen starts a new match. Test added.

## Tick 2026-12-17 set B (light): results show "You won by N pts" / "You finished behind by N pts". Test added.

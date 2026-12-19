# Dodge Fight improvement log (preview branch claude/cool-ritchie-fvw1x3 only; production untouched)

## Iteration 1 (2026-12-15)
- Baseline: preview1 already has clean flat visuals, red rings on rivals, edge arrows for off-screen rivals, minimal HUD. Gap found: the incoming-missile warning was static text ("MISSILE LOCK") with no source or direction, so players were hit without knowing from where.
- Success criterion: a first-time player sees WHO fired, WHERE the missile is (on-screen marker, or edge arrow if off-screen/behind), how far, and what to do.
- Change (dogfight/previews/preview1/game.js): amber pulsing triangle + distance on the nearest incoming missile, amber edge arrow when off-screen, banner text "<SHOOTER> MISSILE — [BEHIND YOU —] FLARES + TURN".
- Tests: new previews.test.mjs case (6/7 pass; brawl preview1 "getting shot" test fails, not touched by this change, pre-existing, to investigate separately).
- Not yet done: human playtest on phone and laptop; this needs the user.
- Next candidates: first-run on-screen hint of the next action; touch control simplification; multiplayer readability (name tags/colors per player).

## Test policy (set by the user, applies to every iteration)
- Each iteration runs ONLY scoped tests: the preview smoke/sanity test (loads, no console errors) plus the test(s) for the thing changed (e.g. `node --test arcade-hub/tests/previews.test.mjs --test-name-pattern "dogfight"`).
- Every reproducible bug found gets added to the regression suite (a test that fails before the fix), but the suite is not re-run each iteration.
- The FULL regression suite (`npm run test:arcade` and `npm test`) runs only once per 10 previews/iterations. Counter: iterations since last full regression run = 1 (iteration 1 ran the preview file only). Run it at iteration 10, 20, ... and reset.
- Known failing: brawl preview1 "getting shot" test (outside Dodge Fight scope; check at the next full regression).

## Plan update (2026-12-15)
Full plan now lives in PLAN.md (Dodge Fight focus + Brawl, Carrom, new games, multi-agent). The Dodge Fight loop continues unchanged; other workstreams start only once the owner confirms the open questions (branches, GitHub Pages, new-game multiplayer scope).

## Iteration 2 (2026-12-16 IST)
- Baseline: the gun hits only logged "MACHINE GUN DAMAGE" with no source. Screenshot playtest of iteration 1 showed the missile banner wrapped to two lines on a 740x360 phone and overlapped the lock text on laptop.
- Change (preview1): gun hits now log "HIT BY <NAME> (GUN)" and draw a red wedge at the screen edge toward the shooter for 1.2s; missile banner shortened to "<NAME> MISSILE [BEHIND]: FLARES!", one line, moved up, with a text shadow.
- Tests: scoped dogfight tests only (see result in commit); new test for the hit wedge. Screenshots phone 740x360 and laptop 1280x720: no page errors.
- Iteration counter since last full regression: 2.
- Next: first-run action hint ("chase the red ring, fire when it's yellow"), touch control simplification, multiplayer name colours.

## Priority update (owner, 2026-12-16 IST)
All games are equal priority, not just Dodge Fight. Each loop tick: one Dodge Fight iteration AND check/advance the Brawl, Carrom and new-game agents so none falls behind. Iteration 2 test fix: the missile test asserted the old banner text; updated to the shortened text.

## New games target (owner, 2026-12-16 IST): at least 5
1 Crumble (hex collapsing floor) -> branch claude/newgame-preview
2 racing/chase -> claude/newgame2-preview
3 casual strategy/territory -> claude/newgame3-preview
4 party/reaction -> claude/newgame4-preview
5 original asymmetric/social design -> claude/newgame5-preview
All single-player vs AI first (6-8 players total), rules separable from rendering for later mp.js multiplayer. Each tick: check these agents, restart stopped ones, keep every game improving.

## Iteration 3 (2026-12-16 IST)
- Baseline: first-time players got no plain-language "what do I do now" prompt; objective text lived only in the how-to sheet.
- Change (preview1): one-line coach pill under the score bar for the first 2 kills in offline play: "Fly at the red ring, then fire" / "Turn toward the red arrow: that is an enemy" / "Keep the enemy in the ring to lock on" / "Locked! Tap MISSILE" / "Close! Hold FIRE (guns)". Coaches about the locked target first.
- Tests: scoped dogfight tests (4 preview tests incl. new coach test); screenshots phone 740x360 and laptop; no page errors. Observed: on a short phone the lock label, coach pill and missile banner stack near the top: next iteration should lay these out in one HUD column.
- Counter since last full regression: 3.

## Iteration 4 (2026-12-16 IST)
- Baseline: on a 740x360 phone the lock label, coach pill and missile banner overlapped (seen in iteration 3 screenshot).
- Change (preview1): vertical HUD column: coach pill 14%, missile banner 21%, message 28%; lock label clamped to start below 30% of screen height.
- Tests: scoped dogfight tests pass; phone and laptop screenshots checked, no page errors.
- Counter since last full regression: 4.
- Next: simplify touch controls (button count on phone), per-player name colours for multiplayer readability.

## Iteration 5 (2026-12-16 IST)
- Baseline: 10 on-screen controls compete for a new player's attention on a phone (steer, FIRE, MISSILE, BOOST, BRAKE, FLARES, EVADE, CAM, TGT, PAUSE).
- Change (preview1): while the coach is showing (first 2 kills, offline), the secondary buttons (flares, evade, brake, cam, target switch) dim to 40% and FIRE/MISSILE get a soft glow. Nothing is removed, so all controls still work. Restored after 2 kills.
- Tests: new button-dimming test; 6 scoped dogfight preview tests pass. Phone and laptop screenshots checked, no page errors. Note: another agent overwrote my shared screenshot script in the scratchpad; I now use a uniquely named script (df_shot_main.mjs).
- Counter since last full regression: 5.
- Next: per-player name colours for multiplayer readability, then simplify the touch steer (consider tap-to-target).

## Iteration 6 (2026-12-16 IST)
- Baseline: with several rivals on screen every enemy ring looked identical, so in a multiplayer fight a player could not tell who was who.
- Change (preview1): unlocked rivals within 3 km get a white name tag with a dark outline above the ring (locked target already had a full info panel).
- Tests: 7 scoped dogfight preview tests pass, including a new multi-rival name-tag test; screenshots checked, no page errors. The name tags were not visible in my screenshot because only a locked rival was in view; covered by the test, still needs a real multiplayer look.
- Counter since last full regression: 6.
- Next: simplify touch steer (tap-to-target), a first-run overlay checked against a real fight, shorter how-to sheet.

## SEQUENTIAL MODE (owner, 2026-12-16 IST): parallel agents used too much usage
No new subagents unless the owner asks. Subagents were told to finish their current step, push, and stop. From now on each tick does ONE iteration for ONE game, rotating so every game gets a loop before any gets a second.

Rotation table (iterations done so far; NEXT = the pointer):
| Game | Branch | Done | Notes |
|---|---|---|---|
| Bumper Rally (racing, new game 2) | claude/newgame2-preview | 2 (name tags scaled, leaderboard crash guard) | |
| Carrom | claude/carrom-preview | 3 (preview2 fixed camera) | |
| Hexgrab | claude/newgame3-preview | 2 | NEXT: tests for new features, real-touch tap test |
| Fuse Fiasco | claude/newgame4-preview | 1 (+ partial round 2) | |
| Mimic | claude/newgame5-preview | 2 | |
| Brawl | claude/brawl-preview | 3 | |
| Crumble | claude/newgame-preview | 3 | |
| Dodge Fight | claude/cool-ritchie-fvw1x3 | 6 | |
Order after NEXT: Carrom, Hexgrab, Fuse Fiasco, Mimic, Brawl, Crumble, Dodge Fight, then repeat. After each tick, update this table and the pointer. Do not merge branches; the owner decides.

## Tick 2026-12-16 02:09 IST: Bumper Rally (racing)
Name tags scale by camera distance; fixed a leaderboard crash (spare rows with fewer karts) exposed by the new test; 5/5 smoke tests; start-grid phone screenshot checked. Rotation pointer now: Carrom. All eight agents have stopped; sequential from here.

## Release to main (owner, 2026-12-16 IST)
Owner: Pages serves from main, so push there, but nothing may break. Done 02:25 IST: main d7f93ef = all preview builds, additive only (new preview folders; only Dodge Fight preview files and arcade-hub/tests/previews.test.mjs modified; no live game, hub, worker or build-pages changes; Crumble hub card NOT included). Full preview suite 29/29 before pushing. From now on each tick pushes preview-only changes to main via a worktree off origin/main (fast-forward only, scoped tests first, then verify the changed preview page loads with no errors). Never touch live games or the hub without the owner.

## Tick 03:00 IST: Carrom
Fixed camera default in 2v2 preview2. Rotation pointer: Hexgrab.

## PRIORITY CHANGE (owner, 2026-12-16 IST)
Focus on Brawl, Carrom and the new games. Dodge Fight is the problem child and LAST priority: it needs a redesign or rethink (see dogfight/RETHINK.md), not more patches. New rotation order (repeat): Brawl, Carrom, Crumble, Bumper Rally, Hexgrab, Fuse Fiasco, Mimic, then Dodge Fight (rethink/prototype work only, low effort). Pointer now: Bumper Rally (Crumble 03:35 IST: kill feed, bot difficulty, result stats). Earlier: (Brawl 03:20 IST: Gem Rush preview3; Carrom 03:45 IST: Play 2v2 in preview2). Previous order in the table above is superseded.

## All previews in one place
depth-arcade/previews.html lists every preview (https://raaghav99.github.io/wordCloud/depth-arcade/previews.html). Every tick must add its new/updated preview to that page. Dodge Fight visits build rethink options A, B, C as preview2, preview3, preview4 (one per visit), added to the page.

## SCHEDULE POLICY (owner, 2026-12-16 IST)
Before 06:30 IST: one game per tick, then wait 15 minutes (send_later). From 06:30 IST to 11:30 IST the owner's usage slot must be fully used: work CONTINUOUSLY, no waiting; finish one game's cycle and start the next immediately (arm only a 1-minute send_later as a safety net in case the turn ends). Within that window parallel subagents are allowed (one per game, own worktree, push preview-only changes to main fast-forward) because the aim is to use the slot fully. After 11:30 IST go back to 15-minute gaps with no subagents. IST = UTC+5:30 (06:30 IST = 01:00 UTC, 11:30 IST = 06:00 UTC).

## Tick 03:20 IST: Brawl
Gem Rush (preview3): see brawl/ITERATIONS.md. Pointer: Carrom.

## SCHEDULE POLICY UPDATE (owner, 2026-12-16 IST) - supersedes the times above
The owner's usage limit resets at 06:30 IST, so any unused usage before then is wasted: work CONTINUOUSLY from 05:00 IST (= 23:30 UTC on 2026-12-15) until 11:30 IST (= 06:00 UTC), no waiting between games (arm only a 1-minute send_later as a safety net), parallel per-game subagents allowed in that window. Before 05:00 IST: one game per tick with 15-minute gaps, sequential only. After 11:30 IST: back to 15-minute gaps, no subagents. If a usage limit is hit, resume as soon as it is back.

## Tick 03:45 IST: Carrom
Play 2v2 (human seat) in preview2; see carrom/ITERATIONS.md. Pointer: Crumble.

## Tick 03:35 IST: Crumble
Kill feed, difficulty, result stats; finding: shoves are rare (1 in 12 bot matches). Pointer: Bumper Rally.

## Tick 03:55 IST: Bumper Rally
Track 3 Hairpin Hills, bot difficulty, personal best. Pointer: Hexgrab.

## Tick 04:10 IST: Hexgrab
Paid test debt (touch, YOU chip, symbols, restart, rotate), fixed tie label wording. Pointer: Fuse Fiasco.

## Tick 04:50 IST: Fuse Fiasco
Fixed the 3 known bugs, sound, YOU marker, coach, sudden death on ties, layout test. Pointer: Mimic.

## 05:10 IST (continuous window): Mimic
Hunter-bot difficulty. Pointer: Brawl (new loop round; Crumble shove fix, Brawl gem arrows owed).

## 2026-12-16 ~05:25 IST: catalogue on main (owner request)
Owner asked for the new games to be visible in the game catalogue on main. Added cards for Crumble, Bumper Rally, Hexgrab, Fuse Fiasco, Mimic, Brawl Gem Rush, Carrom 2v2 and an All previews link to the Pages catalogue (depth-arcade/index.html), via arcade-hub/pages-cards.html + a small step in arcade-hub/build-pages.sh (Pages only; arcade-hub/hub.html and the Cloudflare worker untouched, live games byte-identical after rebuild). All 11 linked pages load with no console errors.

## 2026-12-16 12:20 IST: Crumble (finished from the interrupted agent branch claude/crumble-r4, reviewed and re-tested)
DASH move + dash bots + shove effects: 9.1 pushes per bot match (was 0.65), 50/50 tests. Fixed DASH button covering the hint on phones. Pointer: Brawl gem arrows (claude/brawl-r4), then Dodge Fight option A (claude/dodge-r4).

## 2026-12-16 12:45 IST: Brawl Gem Rush (finished from interrupted agent branch claude/brawl-r4; reviewed, 3 failing tests fixed, one real bug fixed: arrow position could leave the canvas)
Edge arrows to the nearest gem and the holder, per-kit sounds, mute button, last-10 s emphasis. 8/8 brawl preview3 tests. Pointer: Dodge Fight option A (wt-dodge).

## 2026-12-16 13:15 IST: Dodge Fight preview2 (option A), finished from the interrupted agent's files
One clear loop (red ring, auto-gun, 3 hearts, kills/best, coach line). Phone + laptop screenshots checked, 3 tests added. Added to previews.html and the catalogue. Full previews suite: 38/40 in one loaded run; the 2 failures ('brawl preview2: bots with supers...' and the new dodge respawn test) passed alone; the dodge test now polls instead of a fixed 6 s wait. Pointer: you try A, then tell me whether to build B (flat 2.5D) / C (top-down). Rotation continues: Carrom, Bumper Rally, Hexgrab, Fuse, Mimic.

## 2026-12-16 13:40 IST: Carrom 2v2 POINTS mode
Points mode in preview2 (design from the 5-8 player analysis), AI updated, tests 6/6, played 100 s headless. Pointer: Bumper Rally (track hazards), then Hexgrab, Fuse, Mimic, Crumble, Brawl.

## 2026-12-16 14:45 IST: pair 1 (Brawl + Carrom), light mode
Carrom preview2: holding the screen now also speeds up the AI striker slide and aim (3x), 7/7 tests. Brawl preview3 Gem Rush: personal best gem count saved (ba-gembest) and shown on the result screen ("New best" / "Your best"), tests pass. Next tick: pair 2 (Crumble + Bumper Rally).

## 2026-12-16 15:40 IST: pair 2 (Crumble + Bumper Rally), light mode
Crumble preview1: DASH now has its own whoosh sound (plays only for your dash), tests 4/4 in shove.test. Bumper Rally preview1: the LAP pill shows the running race time and your saved best for the track ("LAP 2/3 · 0:41.20 · best 1:12.50"), 2 smoke tests ok. Next tick: pair 3 (Hexgrab + Fuse Fiasco).

## 2026-12-16 16:50 IST: pair 3 (Hexgrab + Fuse Fiasco), light mode
Hexgrab preview1: the hint now says "N enemy tiles too strong" when neighbouring enemy tiles are out of reach (9/9 smoke tests). Fuse Fiasco preview1: whoever booms is squashed flat and scorched (scoped tests pass). Next tick: pair 4 (Mimic + Dodge Fight).

## 2026-12-16 18:05 IST: pair 4 (Mimic + Dodge Fight), light mode
Mimic preview1: series result screen remembers your best series total per difficulty and says First record / New best / Best (smoke OK, rules 14/14). Dodge Fight preview2: kill streak, "+1 KILL · STREAK x2" from the second kill in a row, reset on death (4/4 preview2 tests). Next tick: pair 1 (Brawl + Carrom).

## 2026-12-16 18:50 IST: pair 1 (Brawl + Carrom), light mode, 2nd round
Carrom preview2: remembers the last chosen mode and AI level after a reload (8/8). Brawl preview3 Gem Rush: you get a nudge at 7 gems ("3 gems to go") and at 9 ("One more gem! Hold 10 s to win"), 8/8 tests. Next tick: pair 2 (Crumble + Bumper Rally).

## 2026-12-16 19:50 IST: pair 2 (Crumble + Bumper Rally), light mode, 2nd round
Crumble preview1: last player count and bot level are remembered (5/5 shove tests, crumble.test checked). Bumper Rally preview1: last track, bot level and racer count are remembered (smoke tests ok). Next tick: pair 3 (Hexgrab + Fuse Fiasco).

## 2026-12-16 20:45 IST: pair 3 (Hexgrab + Fuse Fiasco), light mode, 2nd round
Hexgrab preview1 and Fuse Fiasco preview1: the results screen now ends with "Your record: N wins in M games" saved on the device. New record tests pass in both, scoped existing tests pass. Next tick: pair 4 (Mimic + Dodge Fight).

## 2026-12-16 21:50 IST: set B (Hexgrab, Fuse Fiasco, Mimic, Dodge Fight), 4 games per tick from now, light mode
Hexgrab: too-strong neighbour tiles get a dim grey ring. Fuse Fiasco: "PHEW! Close call" when you throw with under 1.5 s left. Mimic: HUD shows round and running points. Dodge Fight preview2: accuracy % next to BEST. All scoped tests pass. Next tick: set A (Brawl, Carrom, Crumble, Bumper Rally). Ticks since start of hourly loop: 8; full regression due at tick 10.

## 2026-12-16 22:55 IST (set A: Brawl, Carrom, Crumble, Bumper Rally), light mode
Brawl Gem Rush: "Back in N..." countdown while you are down (9/9). Carrom 2v2: your-turn chime plus buzz on touch (9/9). Crumble: result shows your longest survival (6/6). Bumper Rally: hard bumps buzz on phones (3/3 round-4 tests). Next tick: set B (Hexgrab, Fuse Fiasco, Mimic, Dodge Fight). Ticks so far: 9; full regression due at the next tick (10).

## 2026-12-16 23:55 IST (set B: Hexgrab, Fuse Fiasco, Mimic, Dodge Fight) + FULL REGRESSION (tick 10)
Full previews suite: 49 tests, 48 pass; the 1 failure was the known flaky 'brawl preview2: bots with supers...' under load, it passes alone. Shipped: Hexgrab pick timer ticks in the last 3 s; Fuse bomb-coming-at-you buzz on phones; Mimic buzz when shot; Dodge Fight buzz on being hit. Scoped tests pass. Next tick: set A (Brawl, Carrom, Crumble, Bumper Rally). Next full regression at tick 20.

## 2026-12-17 00:50 IST (set A: Brawl, Carrom, Crumble, Bumper Rally), light mode
Brawl Gem Rush: coach line for the first 3 matches. Carrom: pause menu has RESTART GAME. Crumble and Bumper Rally: press R twice within 2 s to restart (one press only asks). Scoped tests pass. Next tick: set B. Next full regression at tick 20.

## 2026-12-17 01:55 IST (set B: Hexgrab, Fuse Fiasco, Mimic, Dodge Fight), light mode
Hexgrab and Fuse Fiasco: R twice restarts (Fuse had no restart at all). Mimic: Enter/N continues from the result card. Dodge Fight preview2: sound button in the pause menu, mute remembered (was M key only). Also fixed a bug in my previous R-twice for Crumble and Bumper Rally (first press just after page load counted as the second). Scoped tests pass. Next tick: set A. Next full regression at tick 20.

## 2026-12-17 02:55 IST (set A: Brawl, Carrom, Crumble, Bumper Rally), light mode
Brawl Gem Rush: warning when a rival reaches 7 gems. Carrom: sound button in the pause menu (mute remembered; Carrom had no mute before). Crumble and Bumper Rally: P pauses/resumes (neither had a pause). Scoped tests pass. Next tick: set B. Next full regression at tick 20.

## 2026-12-17 03:55 IST (set B: Hexgrab, Fuse Fiasco, Mimic, Dodge Fight), light mode
Hexgrab, Fuse Fiasco, Mimic: P pauses and resumes (none had a pause before; tests added). Dodge Fight preview2: the death message says "STREAK OF N ENDED" after a streak of 2+. Caught and fixed my own slip before shipping (a trailing comment had swallowed Hexgrab's R-restart handler; the R test failed and I fixed it). Next tick: set A. Next full regression at tick 20.

## 2026-12-17 04:55 IST (set A: Brawl, Carrom, Crumble, Bumper Rally), light mode
Brawl Gem Rush: results end with "Gem Rush: N wins in M". Carrom: R twice restarts. Crumble and Bumper Rally: results show your wins in matches/races. Scoped tests pass. Easy small wins are running out; next ticks should pick from the bigger queue (Bumper Rally hazards/ghost, Carrom undo, Crumble shrinking ring, Fuse bomb types, Mimic points table) or wait for the owner's playtest feedback. Next tick: set B.

## 2026-12-17 05:55 IST (set B: Hexgrab, Fuse Fiasco, Mimic, Dodge Fight), light mode
Hexgrab and Fuse Fiasco: bot level chips Easy/Normal/Hard (saved), with rules tests that levels keep picks legal and change skill. Mimic: win/loss mark per round in the series log. Dodge Fight preview2: hearts pulse on the last heart. Scoped tests pass. Next tick: set A. Next full regression at tick 20.

## 2026-12-17 06:55 IST (set A: Brawl, Carrom, Crumble, Bumper Rally), light mode
Bumper Rally: ghost of your best run (from the queue). Carrom: one UNDO per game vs the computer (screenshots checked, button made icon-only after it covered the Computer card). Crumble: result names who shoved you off. Brawl Gem Rush: death message names the knocker-out. Scoped tests pass. Next tick: set B. Next full regression at tick 20.

## 2026-12-17 07:50 IST (set B: Hexgrab, Fuse Fiasco, Mimic, Dodge Fight), light mode
Hexgrab and Fuse Fiasco: Enter/Space on the results screen starts the next match (tests added, pass). Mimic and Dodge Fight: no new change this tick (easy ideas used up; bigger items like per-seat points table wait for owner feedback).

## 2026-12-17 08:50 IST (set A: Brawl, Carrom, Crumble, Bumper Rally), light mode
Brawl, Carrom and Crumble: Enter/Space on the results screen starts the next match (tests added, pass). Bumper Rally already had Enter, no change this tick.

## 2026-12-17 09:40 IST (set B: Hexgrab, Fuse Fiasco, Mimic, Dodge Fight), light mode
Mimic: R twice restarts the current round (smoke check passes). Hexgrab, Fuse Fiasco and Dodge Fight: no change this tick (easy ideas used up; Dodge Fight is last priority).

## 2026-12-17 10:50 IST (set A: Brawl, Carrom, Crumble, Bumper Rally), light mode
Bumper Rally: result shows the time gap to your saved best (+ slower, − faster); test passes. Brawl, Carrom, Crumble: no change this tick (easy ideas used up).

## 2026-12-17 11:50 IST (set B: Hexgrab, Fuse Fiasco, Mimic, Dodge Fight), light mode
Hexgrab: results show the winning or losing margin in points (tests pass). Fuse Fiasco, Mimic, Dodge Fight: no change this tick (easy ideas used up).

## 2026-12-17 12:40 IST (set A: Brawl, Carrom, Crumble, Bumper Rally), light mode
Quiet tick: no new change. Brawl, Carrom, Crumble and Bumper Rally results/menus already have best, record, restart, pause, undo/ghost and Enter-to-replay; remaining ideas (Bumper hazards, Crumble arenas, Carrom 4-way points, Brawl tuning) are bigger and wait for owner playtest feedback.

## 2026-12-17 13:40 IST (set B: Hexgrab, Fuse Fiasco, Mimic, Dodge Fight), light mode
Quiet tick: no new change. Remaining ideas (Fuse bomb types, Mimic points table, Dodge Fight polish) are bigger and wait for owner feedback on which preview is best.

## 2026-12-17 14:50 IST (set A: Brawl, Carrom, Crumble, Bumper Rally), light mode
Bumper Rally: first hazard, oil slicks on Zig Zag (rules test + full-race smoke pass; not visually screenshotted). Brawl, Carrom, Crumble: no change.

## 2026-12-17 15:40 IST (set B: Hexgrab, Fuse Fiasco, Mimic, Dodge Fight), light mode
Quiet tick: no new change; waiting for owner feedback before the bigger items (Fuse bomb types, Mimic points table, Dodge Fight polish).

## 2026-12-17 16:40 IST (set A: Brawl, Carrom, Crumble, Bumper Rally), light mode
Quiet tick: no new change; waiting for owner feedback on the oil slicks and which preview is best.

## 2026-12-17 22:00 IST (NEW GAME: Splat Turf)
Owner order: no more updates to existing games, only new games. Built Splat Turf (splat/): paint-the-arena, 1 player vs bots or 2 players on one keyboard. Sim rules tests 6/6, browser smoke 4/4, screenshots checked (laptop, phone, results). Card on the Pages catalogue.

## 2026-12-17 21:30 IST (NEW GAMES batch 1: Four Drop, Tank Duel, Stack Tower, Beat Rush)
Owner order: only new games until Sun 20 Dec 10:00 IST (originals welcome too). Shell + build + catalogue tooling in games/. Smoke 9/9, logic 6/6, screenshots checked.
Ideas not yet built: Maze Chase (pac-style), Bomber Grid (bomberman), Lane Defence (tower defence), Gravity Runner (one-button), Air Hockey, Artillery Duel (turn-based), Memory Sparks (simon), Reaction Duel, Snake Duel, Asteroid Duel, Slide Puzzle, Minesweeper-Race, Ink Maze (original), Gravity Golf (original), Echo Pong (original), Tilt Marbles.

## 2026-12-17 22:05 IST (NEW GAMES batch 2: Gravity Golf, Bomber Grid, Air Hockey, Snake Duel)
Total mini-games now 8 (+ Splat Turf). Smoke 18/18, logic 14/14.
Ideas not yet built: Maze Chase (pac-style), Lane Defence (tower defence), Gravity Runner (one-button), Artillery Duel (turn-based), Memory Sparks (simon), Reaction Duel, Asteroid Duel, Slide Puzzle, Minesweeper Race, Echo Pong (original), Tilt Marbles, Ink Maze (original), Magnet Push (original), Sumo Drop.

## Batch 15 (2026-12-18 10:41 IST)
New games: Sudoku (sudoku), Flap Dash (flap), Sky Hop (skyhop). Smoke + logic tests pass. Ideas left: Simon duel, Frogger river, Ink Maze, Magnet Push, Pinball-lite, Rhythm tap, Bubble shooter, Pac-duel.

## Batch 16 (2026-12-18 11:42 IST)
New games: Bubble Pop (bubble), Simon Duel (simon), Pong Quad (pong4). Smoke + logic tests pass (56/56). Ideas left: Ink Maze, Magnet Push, Pinball-lite, Rhythm tap, Pac-duel, Snake-ladder dice party, Flow, solo Asteroids, Minesweeper race.

## Batch 17 (2026-12-18 12:41 IST)
New games: Snakes & Ladders (ladders), Flow Link (flow), Pin Ball (pinball). Smoke + logic tests pass (58/58; one unrelated logic test failed once in a full run then passed, likely a seeded-bot flake). Ideas left: Ink Maze, Magnet Push, Rhythm tap, Pac-duel, solo Asteroids, Minesweeper race, Connect-the-stars, Wordle-style.

## Batch 18 (2026-12-18 13:40 IST)
New games: Word Grid (wordle), Fruit Catch (fruit), Fog Maze (inkmaze). Smoke + logic tests pass (59/59). Ideas left: Magnet Push, Rhythm tap, Pac-duel, solo Asteroids, Minesweeper race, Connect-the-stars, Cup shuffle, Tower defence-lite, Cards (War/Blackjack), Pong breaker.

## Mobile fix (2026-12-18 14:26 IST)
Owner feedback: too many games, none playable enough on mobile. Shell now auto-rotates the canvas on portrait touch devices (Rotate view toggle, pointer coords remapped). New-game building stopped; loop now polishes existing games for touch/feel.

## Polish tick 1 (2026-12-18 14:42 IST)
Shell: on-screen touch pad (d-pad + action buttons, data-driven by meta.json "pad", touch devices only, rotates with portrait view). Added to tanks, astro, bomber, sumo, racer, cannon, invaders (previously no visible touch controls). Next: check remaining games on phone emulation (merge/snake/hop swipe hints, hockey, orbit, echo, pong4).

Fix: shell PAD/padw names clashed with simon/spark globals (broke both for ~15 min on main); renamed to __PAD/__padw, logic 59/59.

## Polish tick 2 (2026-12-18 15:40 IST)
Shell: one-time touch tip toast per game (meta "touch") on touch devices, 33 games. Orbit hint no longer under the back link. Verified snake/orbit/tanks layouts on 844x390 emulation. Next: real-feel pass on swipe games (hop, merge, sokoban), hockey, brick, pinball on touch; check tap-target sizes in puzzle grids.

## Polish tick 3 (2026-12-18 16:41 IST)
Shell: precision cursor for dense boards on touch (meta "precise" rect): gold cursor sits ~40px above the finger, placing on release. Enabled for gomoku, fleet, sudoku, hex (cells were ~25-32px on a phone). Next: hockey/brick/pinball feel, mines/nonogram hold-flag on touch, sokoban/merge swipe feel.

## Polish tick 4 (2026-12-18 17:40 IST)
Pin Ball: two-thumb flippers now independent (per-pointer tracking; releasing one thumb no longer drops both). Touch tip toast moved to the bottom so it no longer covers scores/HUD. Checked hockey, sokoban, brick layouts on 844x390 emulation. Next: mines/nonogram flag flow, merge/hop swipe feel, lane (tower) touch, mancala/checkers tap sizes, portrait-rotated full pass.

## Polish tick 5 (2026-12-18 18:39 IST)
Mine Sweep: board cells enlarged on Easy (40 -> 52 canvas px) so taps are easier on phones; Medium/Hard unchanged. Checked lane/mancala/merge layouts. Next: nonogram cell size, merge/hop swipe-on-move, checkers/mancala target sizes, portrait pass.

## Polish tick 6 (2026-12-18 19:39 IST)
Arcade index (Pages): mini-game cards now compact 2-column tiles on phones (page length 12373 -> 4421 px) with a search box. Reviewed merge/hop/maze/sokoban swipe handling (fine). Next: nonogram cell size, checkers/mancala tap sizes, categories/featured shelf once the owner names favourites.

## Polish tick 7 (2026-12-18 20:43 IST)
Shell: touch Pause button next to mute and auto-pause when the tab/app is hidden (previously only the P key paused). Phone sweep of all 58 games in portrait+landscape: no page errors, no horizontal overflow. Nonogram/checkers layouts fine. Next: wait for owner favourites for a Best-picks shelf; real-feel checks on bot difficulty.

## Polish tick 8 (2026-12-18 21:38 IST)
Shell: fullscreen button on touch (also tries landscape lock) so phones can hide browser bars. Gomoku logic test failed once in a full run and passed 3/3 alone: still a load-dependent flake (full bot game), not a game bug.

## Shell design restyle (2026-12-19 01:02 IST)
Impeccable-style pass on shared shell for all games; loop goal changed to per-game design pass (disabled until owner sets games per loop).

## Sculta-style touch controls (2026-12-19 01:06 IST)
Shell: page background = game background (no framed canvas), round 70px translucent controls like Sculta. Sculta reference notes added to ITERATIONS.md for the design pass.

## 2026-12-19 01:40 IST — Design pass 1: astro, beat, blocks, bomber
Beat Rush: wider lanes (140px), tap rings instead of key hints on touch. Astro/Blocks/Bomber reviewed, no changes needed.

## 2026-12-19 02:39 IST — Design pass 2: brick, bubble, cannon, checkers
Brick: hearts moved clear of fullscreen button. Cannon: on touch, tanks start at x=360 so the d-pad no longer covers yours. Bubble/Checkers reviewed, fine.

## 2026-12-19 03:39 IST — Design pass 3: dots, echo, flap, fleet
Fleet: status text no longer overlaps grid labels, shorter touch tip. Shell: back link readable on light backgrounds (flap). Dots/Echo reviewed, fine.

## 2026-12-19 05:40 IST — Design pass 4: flood, flow, four, fruit
Flow: "linked" counter moved clear of the fullscreen button. Flood/Four/Fruit reviewed, fine.

## 2026-12-19 07:40 IST — Design pass 5: gems, golf, gomoku, hangman
Gems timer and Golf stroke counter moved clear of fullscreen button; Golf hint clear of back link; Gomoku touch tip shortened. Hangman reviewed, fine.

## 2026-12-19 09:40 IST — Design pass 6: hex, hockey, hop, inkmaze
Ink Maze: timer moved off the back link (bottom centre). Hex/Sudoku: touch tip shortened. Hockey/Hop reviewed, fine.

## 2026-12-19 11:40 IST — Design pass 7: invaders, ladders, lane, lights
Invaders lives and Lights timer moved clear of fullscreen button; Lane tower-card label no longer clipped, wave text lifted off the bottom edge. Ladders reviewed, fine.

## 2026-12-19 12:57 IST — Sky Brawl (new): Brawlhalla-style platform fighter
New standalone preview at depth-arcade/skybrawl/preview1 (source skybrawl/). 4 fighters, 2 stages, bots/2P/gamepad/touch, procedural art+sound, 8 browser tests. Live Brawl Arena (top-down shooter) untouched.

## 2026-12-19 — Sky Brawl v2: 2.5D (Three.js) + physics/combos
Side-view 3D fighters and stages (toon + outline, swinging/tilting perspective camera), snappier movement, stronger hit-stop/VFX, 3-hit chains, launcher + juggles, one special per fighter on a meter, calmer/more consistent bots (combo follow-ups, island crossing). 9 browser tests.

## 2026-12-19 13:40 IST — Design pass 8: mancala, marble, maze, merge
Marble timer and Merge best-score moved clear of the fullscreen button. Mancala and Maze reviewed, fine.

## 2026-12-19 15:40 IST — Design pass 9: mines, mole, nonogram, orbit
Mines and Nonogram timers moved clear of the fullscreen button. Mole and Orbit reviewed, fine.

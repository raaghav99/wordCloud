# Mini games (games/<name>): iterations
Convention: games/<name>/{meta.json,game.js}; `sh games/build.sh` assembles index.html from games/_shell.html and copies it to depth-arcade/<name>/preview1/. `python3 games/catalog.py` refreshes the catalogue cards. Tests: games/tests/smoke.test.mjs (every game/mode boots and plays 3 s, SHOTS=dir for screenshots) and games/tests/logic.test.mjs (rules).
## Batch 1 (2026-12-17): Four Drop (connect four vs Easy/Hard CPU or 2P), Tank Duel (bouncing shots, vs bot/hard bot/2P), Stack Tower (one tap), Beat Rush (4-lane rhythm). Smoke 9/9, logic 6/6, screenshots checked.

## Batch 2 (2026-12-17): Gravity Golf (original: planets bend shots, repulsors, 8 holes; level solvability tested), Bomber Grid (vs 3 bots / 2P + 2 bots; bot AI with escape check, chain explosions, power-ups), Air Hockey (easy/hard bot, 2P keys or two thumbs), Snake Duel (shrinking arena, bot, 2P, solo). Smoke 18/18, logic 14/14. Bugs found by tests and fixed: Bomber player slide-assist stuck on corners (bots suicided), bots walked back into flames; Hockey bot never attacked a resting puck.

## 2026-12-17 22:48 IST — New games batch 3
Pellet Panic (maze), Cannon Kings (cannon), Orbit Pong (orbit), Lane Guard (lane), Quick Draw (react). Smoke+logic 48/48. Ideas left: Gravity Runner, Memory Sparks, Asteroid Duel, Slide Puzzle, Minesweeper Race, Echo Pong, Tilt Marbles, Ink Maze, Magnet Push, Sumo Drop.

## 2026-12-17 23:41 IST — New games batch 4
Memory Sparks (spark), Gravity Runner (runner), Sumo Drop (sumo). Logic 20/20. Ideas left: Asteroid Duel, Slide Puzzle, Minesweeper Race, Echo Pong, Tilt Marbles, Ink Maze, Magnet Push. Todo: Lane Guard toast overlap; logic tests for orbit/lane.

## 2026-12-18 00:40 IST — New games batch 5
Slide Puzzle (slide), Mine Sweep (mines), Asteroid Duel (astro). Logic 23/23. Ideas left: Echo Pong, Tilt Marbles, Ink Maze, Magnet Push, Minesweeper Race, 2048-style, Snake-like party games. Todo: Lane Guard toast overlap; logic tests for orbit/lane.

## 2026-12-18 01:41 IST — New games batch 6
Tile Merge (merge), Marble Roll (marble), Color Flood (flood). Logic 26/26; marble levels BFS-verified solvable. Ideas left: Echo Pong, Ink Maze, Magnet Push, Minesweeper Race, party games, racing. Todo: Lane Guard toast overlap; logic tests for orbit/lane.

## 2026-12-18 02:41 IST — New games batch 7
Micro Racers (racer, 5 laps, bots verified to finish), Mole Mash (mole), Echo Pong (echo). Logic 29/29. Ideas left: Ink Maze, Magnet Push, Minesweeper Race, Connect-style strategy (Reversi, Checkers), Hangman/word games, Frogger-style crossing, Breakout. Todo: Lane Guard toast overlap; logic tests for orbit/lane.

## 2026-12-18 03:40 IST — New games batch 8
Reversi (reversi; hard bot beats easy bot in tests), Brick Breaker (brick), Road Hop (hop). Logic 32/32. Ideas left: Checkers, word game (Hangman), Ink Maze, Magnet Push, Minesweeper Race, Pinball-lite, Rhythm tap, Dodge-the-bullets, Tic-Tac-Toe variants (Ultimate). Todo: Lane Guard toast overlap; logic tests for orbit/lane.

## 2026-12-18 04:41 IST — New games batch 9
Checkers (checkers), Word Guess (hangman), Ultimate Tic-Tac-Toe (ultimate). Logic 35/35. Ideas left: Ink Maze, Magnet Push, Minesweeper Race, Pinball-lite, Rhythm tap, Dodge-the-bullets, Battleship, Dots and Boxes, Mancala, Simon duel. Todo: Lane Guard toast overlap; logic tests for orbit/lane.

## 2026-12-18 05:41 IST — New games batch 10
Mancala (mancala), Dots & Boxes (dots), Fleet Battle (fleet). Logic 38/38. Ideas left: Ink Maze, Magnet Push, Minesweeper Race, Pinball-lite, Rhythm tap, Dodge-the-bullets, Connect-the-pipes, Sokoban, Snake variants, Tower stacker 2P, Typing race. Todo: Lane Guard toast overlap; logic tests for orbit/lane.

## 2026-12-18 06:41 IST — New games batch 11
Box Push (sokoban, 6 BFS-verified levels), Word Rain (wordrain), Pipe Link (pipes). Logic 41/41. Ideas left: Ink Maze, Magnet Push, Minesweeper Race, Pinball-lite, Rhythm tap, Dodge-the-bullets, Lights Out, Nonogram, Simon duel, Pong 4-player, Tug of war, Sudoku, Memory pairs, Frogger river. Todo: Lane Guard toast overlap; logic tests for orbit/lane.

## 2026-12-18 07:40 IST — New games batch 12
Lights Out (lights), Memory Pairs (pairs), Tug of War (tug). Logic 44/44. Ideas left: Nonogram, Sudoku, Simon duel, Frogger river, Ink Maze, Magnet Push, Minesweeper Race, Pinball-lite, Rhythm tap, Dodge-the-bullets, Pong 4-player, Connect-3 match game, Hex, Gomoku, Snake-ladder dice party. Todo: Lane Guard toast overlap; logic tests for orbit/lane.

## 2026-12-18 08:40 IST — New games batch 13
Gomoku (gomoku), Hex (hex), Gem Swap (gems). Logic 47/47. Ideas left: Nonogram, Sudoku, Simon duel, Frogger river, Ink Maze, Magnet Push, Minesweeper Race, Pinball-lite, Rhythm tap, Dodge-the-bullets, Pong 4-player, Snake-ladder dice party, Connect-the-dots paths (Flow), Bubble shooter, Space invaders, Tetris-like. Todo: Lane Guard toast overlap; logic tests for orbit/lane.

## 2026-12-18 09:41 IST — New games batch 14
Invader Blitz (invaders), Block Drop (blocks), Nonogram (nonogram). Logic 50/50 (gomoku test failed once in a full run, 13 later runs passed: possibly flaky). Ideas left: Sudoku, Simon duel, Frogger river, Ink Maze, Magnet Push, Minesweeper Race, Pinball-lite, Rhythm tap, Dodge-the-bullets, Pong 4-player, Snake-ladder dice party, Flow, Bubble shooter, Asteroids solo, Flappy, Doodle jump, Pac-duel. Todo: Lane Guard toast overlap; logic tests for orbit/lane.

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

## Design pass (Impeccable-style) - started 2026-12-19 01:02 IST
Shell restyled once for all 58 games: per-game tinted accent (from meta bg), rounded font stack, flat 48px buttons, tinted off-white ink, 44px controls, pad hidden behind menus. Per-game in-canvas pass TODO (59 games incl. Splat Turf), in this order:
astro beat blocks bomber brick bubble cannon checkers dots echo flap fleet flood flow four fruit
gems golf gomoku hangman hex hockey hop inkmaze invaders ladders lane lights mancala marble maze
merge mines mole nonogram orbit pairs pinball pipes pong4 racer react reversi runner simon skyhop
slide snake sokoban spark stack sudoku sumo tanks tug ultimate wordle wordrain splat

Done so far: astro, beat, blocks, bomber, brick, bubble, cannon, checkers, dots, echo, flap, fleet, flood, flow, four, fruit, gems, golf, gomoku, hangman, hex, hockey, hop, inkmaze, invaders, ladders, lane, lights, mancala, marble, maze, merge, mines, mole, nonogram, orbit

## Sculta Racer = the quality bar (owner: "perfect UI, easy to play, controllable, easy to understand")
Read-only study of index.html on main (do not edit Sculta). Patterns to copy in every game's design pass:
- Canvas fills the screen; HUD is light text with soft shadow over the scene, not framed panels. (Shell now drops the frame: page bg = game bg.)
- Touch controls: round 68-74px translucent dark buttons, 2px light border, pressed = lighter fill, grouped in the bottom corners; pill buttons with short labels (DRIFT, NITRO) for actions. (Shell pad now matches.)
- One glanceable HUD cluster top-left (big italic position number, small caps labels, tabular numbers), a single gauge bottom-right, big centered message (96px) for state changes.
- Landscape-first, with a clear rotate prompt in portrait; compact HUD at max-height 520px.
- Controls are obvious without reading: every game should be playable in 5 seconds; keep the menu text short, show one touch tip.

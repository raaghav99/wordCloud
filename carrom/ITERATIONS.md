# Carrom 3D: iteration record

Preview source: `carrom/previews/preview1/` -> built `depth-arcade/carrom/preview1/` (`sh arcade-hub/build-preview.sh carrom 1`). Production (`carrom/public`, `depth-arcade/carrom/*.js|html`) untouched.

## Iteration 1 (2026-12-15)

### A. Can Carrom be played by 5 or 8 players? (research and maths only, NOTHING implemented)

**What the game is today.** 1 human (white, bottom) vs 1 AI (black, top). 19 pieces: 9 white, 9 black, 1 queen. Board 74 cm playing area, 4 pockets, baselines are 54 cm long (x from -27 to 27) with the striker 4.12 cm wide (13 strikers fit). Turn = `G.turn` 0/1; shooting from your own baseline (y = -29 / +29); pocket your own colour = shoot again; striker pocketed = foul (coin returns, turn ends); queen must be covered on the same or next shot; a last coin cannot go in before the queen is gone (it returns). Win = all own coins + queen gone. The engine is hard-coded for two sides: `kinds = ['w','b']`, `names`, `score = [a,b]`, `queenPending/Covered = [a,b]`, `coinsLeft(t)`, `turn = 1 - turn`, two player cards, AI only on `turn === 1`, and `startTurn` places the striker only on the bottom or top baseline.

**Real-world carrom.** Official/ITF rules and every mainstream source (tutorialspoint, gamerules.com, carrom.co.uk, Wikipedia) describe 2 players (singles) or 4 players (doubles: partners sit OPPOSITE each other, turns go clockwise, so the two teams alternate; otherwise identical rules). The board is built for four sides. No standard 5- or 8-player rule set exists (searched; nothing found), so any such mode is a new variant we would be inventing.

**1. Mathematically possible?**
- Coin split. Colour mode needs `coins_per_colour * colours + queen`. Today 2 x 9 = 18 coins. For N independent colours each player needs an equal share: 18/5 = 3.6 (no), 18/8 = 2.25 (no). 18 divides evenly only by 1, 2, 3, 6, 9, 18. So 5 or 8 players cannot split the existing 18 coins evenly. Fix options: 5 players x 4 coins = 20 + queen = 21 pieces; 8 players as 2 teams of 4 (9 coins per TEAM, players share their team pool, no per-player split needed) or 8 x 2 = 16 coins + queen = 17 pieces (or 8 x 3 = 24 + queen).
- Centre fit. The hexagonal opening shape holds 1 + 6 + 12 = 19 pieces (this is the current layout, 3 rings). 21 pieces needs a few pieces on a 4th ring (radius about 6r = 9.3 cm, still inside the 12.5 cm centre circle): fits. 25 pieces (24 + queen) needs the full 4th ring (18 slots, 37 total): fits easily but the starting cluster becomes much denser and harder to break.
- Seats. Four baselines. 5 players = one baseline shared by 2 (each gets half: 27 cm = 13 strikers wide, enough). 8 players = 2 per side (half baseline each) or 4 teams of 2 around the board. A 5th seat on its own side is impossible on a square board. So seating is possible only by sharing a side.
- Turn rotation. Rotation is a plain cycle `turn = (turn + 1) % N`, with "pocket own = play again" unchanged. Fine for any N. Teams: 5 players cannot form equal teams (2v3 would be unfair: 4 coins/player vs the same 9-coin pool, or give the 2-team a handicap); 8 players = 2 teams of 4 or 4 teams of 2 are fair.
- Verdict: possible with changed coin counts / scoring. Not possible with the current 9+9+queen as-is.

**2. Technically implementable?** Yes, medium effort: generalise `kinds/names/score/queen state` to arrays of N seats; striker home per seat (side + half-baseline limits, x range -27..0 / 0..27 on shared sides); per-seat camera or board rotation (hot-seat: rotate the camera 90 degrees per side); N player cards (collapse into a compact scoreboard strip); AI per seat; rules loop `(turn+1)%N` with skipping eliminated seats. Online needs the mp.js relay and per-seat input, with the deterministic physics (already a pure function `stepSim`) replayed on all clients (feasible: fixed 1/240 step). About 2-3 iterations of work plus playtesting. The AI already simulates candidate shots in a copy, so it generalises.

**3. Is it fun?** (estimated from numbers, NOT playtested)
- Waiting time. A turn averages about 1.5 shots (p(pocket) per shot about 0.35 for amateurs, mean streak 1/(1-p) = 1.54) at about 6 s per shot including the roll and the pause: about 9 s per turn. Time between your own turns = (N-1) x 9 s: 2 players 9 s, 4 players 28 s, 5 players 37 s, 8 players 63 s. Over a whole game each player shoots only about 5 times (about 42 shots total / 8). 8 players on one phone is also physically impossible; 8 on a laptop is crowded; online each player stares at a screen for a minute.
- Luck and kingmaking in free-for-all colour mode. With 5 colours, a random pocketed coin is yours 1 time in 5 (1 in 2 in singles): outcome becomes mostly luck, and the leader gets blocked by 4 people. Early-eliminated players wait for the end.
- What does work: a POINTS mode (any coin you pocket scores for you, e.g. white 20, black 10, queen 50; this exists as a real carrom casual variant). It scales to any N with the SAME 19 pieces, removes the equal-split problem, keeps every shot meaningful, and ends faster. 5 to 8 players then differ only in seat layout and wait time.
- Verdict: 4 players (2v2, opposite partners) is the proven, fun format and should come first. 5 players is playable only as a points-mode party game (shared baseline, 37 s waits). 8 players is playable only as a points mode or 2 teams of 4 party game with a 15 s shot clock, spectator reactions, and it is probably not fun as a serious game. Recommendation: do NOT build 5/8 now. Build 3-4 players (2v2 teams + 4-way points) first, then test points mode with 5-6 seats on a real playtest before deciding about 8.

**Rule and board changes required (if ever done).** (a) Points scoring table; (b) shot clock 15 s with auto-shoot or skip; (c) seat model with shared half-baselines; (d) coin counts 20 + queen for 5-colour mode (not recommended); (e) camera rotate per side; (f) compact N-player scoreboard + whose-turn banner; (g) online deterministic replay.

### B. UI/UX polish done in preview1 (kept the existing look; additive)
Research (design patterns): Carrom Pool-style games use a side slider for striker placement, a drag-to-aim guide with a power meter, and big haptic/score pops; our game already has the first three; the gaps were fine aiming, feedback at the pocket, and waiting time.
- Fine aim: two buttons (hold to repeat) and Q/E keys nudge the aim by 0.4 degrees (Shift 0.1); tapping a point on a phone is about 2 degrees coarse at the far end of the board.
- Pocket feedback: floating "+1" / "to opponent" / "QUEEN" / "FOUL" where the piece went in, a pulse on the right player card, short phone buzz for me, a two-tone chime when my turn returns.
- Fast-forward: hold the board during the roll or the computer's turn to speed it up 2.6x (a "fast-forwarding" pill shows).
- Slingshot: a too-short pull now says "Pull back further to shoot" instead of silently doing nothing.
- Laptop: mouse wheel changes power; hint line updated (Q/E, wheel).
- Checked phone landscape 915x412 and portrait 390x780: controls inside the screen, no overlaps (tested).

### C. Bugs / edge cases
- Fuzzed the physics headless: 1189 random shots from the opening layout, no piece left the board, no overlaps (>0.3 cm), everything settled. No bug.
- Fuzzed rules over 60 random full games with random play (both sides driven through `movingDone`): invariants held (19 pieces always, queen never on the board after being covered, nothing out of bounds); 15 games did not finish within 600 random turns because random shots rarely target the queen: not a rule bug (the AI scores queen shots), noted as a soft-lock risk if two players avoid the queen on purpose (no turn limit exists).
- No reproducible bug found, so no bug regression test added (only feature tests). Fixed friction: silent weak slingshot pull.

### Tests (scoped, `node --test --test-name-pattern "carrom preview" arcade-hub/tests/previews.test.mjs`)
5/5 pass: loads+badge+noindex+no errors; fine-aim nudge (only on my turn); pocket pops and the weak-pull message; fast-forward speed; phone landscape+portrait layout. Full suites not run (by policy). Not done: human playtest on a real phone.

### Next
Soft-lock guard (turn limit or "queen must be targeted" nudge); 4-player 2v2 design doc and prototype; undo/replay of the last shot; sounds from CC0 samples.

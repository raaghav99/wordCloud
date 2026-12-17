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

## Iteration 2 (2026-12-15): preview1 round 2 + 4-player design + preview2 prototype

### Preview1 fixes
- Fine-aim buttons overlapped the Computer card on phone landscape. On wide screens they now sit beside SHOOT (left of it); in portrait they stay above the power bar. Checked by screenshots at 915x412 and 390x780 (fine) and by a test that checks overlap with both cards, pause, SHOOT, power bar and striker slider at 915x412, 844x390, 390x780 and 1280x720.
- Soft-lock guard: a "dry" counter counts shots in a row where no piece goes in. After 8: hint "Nobody is scoring: pocket the queen!" and the AI values the queen more (16 instead of 6). After 24: the game ends and the player with more coins pocketed wins (equal = DRAW card, wording "Nobody scored for 24 shots in a row"). A scoring shot resets it. (The guard does not count as a win in the wins counter.)
- Fast-forward vs aiming: the hold only starts during the roll or the computer's turn (not during the 0.35 s settle). If my turn comes back while the finger is still down, the fast-forward is cancelled, so the finger never starts an aim or a shot by accident; a fresh touch aims normally. Tested.

### 4-player design (2v2 with opposite partners, and 4-way points mode)
Seats clockwise from the viewer: 1 bottom, 2 left, 3 top, 4 right. Baselines are 54 cm; every seat shoots from its own side (striker x -27..27 on that baseline).
- **2v2 teams (standard doubles).** Team White = seats 1+3, Team Black = seats 2+4. Turn order seat 1, 2, 3, 4: teams alternate every turn, partners never shoot in a row. Pocketing a coin of your TEAM colour = the same seat shoots again (as today). One shared queen state per team: whoever pockets the queen must have the cover (a coin of the team colour) on the same or the very next shot of THAT seat (partner cannot cover; this is the strict rule; the easier variant "next shot of the team" is an option). Foul (striker pocketed): a team coin returns, turn passes. Win: team pockets all 9 coins and the queen is gone. Win/score state is the existing per-team state, so `turn` stays the TEAM (seat % 2) and only a new `seat` counter decides who is at which baseline.
- **Why this is a small change.** The rules code is already per-team; a 2v2 adds `seat`, the striker home (rotate a point by 90 degrees per seat), and an AI that plans in its own frame (rotate all pieces so the seat looks like the "top" seat, plan, rotate the answer back). That is exactly what preview2 does.
- **Camera.** Hot-seat/online: rotate the camera 90 degrees around the board centre so the shooting seat is always at the bottom of YOUR screen. Local one-screen play: rotate per turn (about 0.3 s ease). Online: each player's camera is fixed to their own seat and never rotates (best: no disorientation). Spectators/AI demo: follow the shooter. The player card strip gets two TEAM cards plus a small "seat 2 plays" tag.
- **Partners.** Partners' coins are the same colour, so a good partner shot sets up your next shot: a real strategic layer (not luck). No team chat needed: pings/emoji only.
- **4-way points mode (free-for-all).** Same 19 pieces. Any coin you pocket scores for YOU: white 10, black 5, queen 25 (the queen scores only when covered by any coin of yours on the same/next shot; if not covered it returns, as today). Striker pocketed: -10 and the turn ends (no coin returns). Pocketing a coin = shoot again. Turn order seats 1-4 clockwise. Game ends when the board is clear or after a fixed number of rounds (e.g. 8 shots each, ends the waiting problem); highest points wins. Total on the table = 9x10 + 9x5 + 25 = 160. Same mode with 5, 6 or 8 seats works unchanged (only seat layout differs), so it is the place to test the 5/8 question later.
- **Numbers (estimates, same as iteration 1).** 4 players: wait between your turns about 28 s, which is borderline OK; 2v2 keeps you involved through partner/opponent shots (you watch because your partner's shot sets you up).

### preview2: AI-only 2v2 prototype (`carrom/previews/preview2/`, menu "Mode: Watch 2v2")
Built because the design looks clearly worthwhile (it is the proven real-world format and cheap to add). No human input yet: it is only to see seat rotation, turn order, AI from 4 sides and the camera. Findings from the headless run and a screenshot:
- Seats go 1,2,3,4 with teams alternating; the striker appears on the correct baseline for each seat; the AI plans correct shots from left/top/right (tested); the camera follows the seat; two team cards show "seat N". No console errors.
- Watching: each rotation of the camera takes the viewer's attention; with the camera ease it is readable but dizzy when the active seat changes every ~6 s. Decision for human play: online = fixed camera per player, local one-screen = rotate only on "your turn" to you.
- A full AI game takes several minutes in real time (swiftshader, so slower than a real device); see soak result below if present.
- Not done: human seat input, online relay, points mode, partner-cover rule choice, 4 player cards on phones (the two team cards fit; four would not).
Tests (scoped): `node --test --test-name-pattern "carrom preview2" arcade-hub/tests/previews.test.mjs`: 3/3 pass.

### Next steps (3 lines)
1. Add a human seat to preview2 (2v2: you + AI partner vs 2 AIs), fixed camera per player; decide the partner-cover rule.
2. Add the points mode (white 10, black 5, queen 25, striker -10, fixed rounds) and playtest it with 4 then 5-6 seats before any 5/8-player work.
3. Real-phone playtest of preview1 (fine-aim buttons, fast-forward hold, pocket pops); sounds from CC0 samples.

- Round 3 (sequential loop, one tick): preview2 camera is now FIXED by default (no 90-degree spin per turn); a "Camera" menu option offers "Follow the shooter" for comparison. Test added; 4/4 carrom preview2 tests pass; phone and laptop screenshots checked (board steady, seat shown on the team card).

## Cycle 2026-12-16 (sequential loop, full cycle): Carrom
### 1. All ideas (benefit / effort / risk)
1. Preview2: PLAY the 2v2 yourself (you = seat 1 at the bottom, AI partner on seat 3, two AI opponents). Turns the experiment from "watch" into something you can feel / medium / low-medium. SHIPPED ("Play 2v2" in the Mode menu).
2. Team card shows "(YOU)" and "(partner)" next to the seat so you always know whose turn it is / small / low. SHIPPED.
3. Points mode (white 10, black 5, queen 25, striker -10, fixed rounds) for 4+ seats / large, scoring changes in the shot resolver / medium. DEFERRED: judge the 2v2 feel first (the written design says points mode is the only format that scales to 5-8, so it is next).
4. Undo / replay of the last shot in preview1 / medium / medium (physics determinism needed). DEFERRED.
5. CC0 sample sounds instead of the synthesised ones / small effort but an external asset fetch (licence checking). DEFERRED.
6. 5- and 8-player formats / large / high. SKIPPED on purpose: the analysis says do not build until 4-player is proven fun.
7. Real phone playtest of preview1 fine-aim buttons and fast-forward hold / needs a person. SKIPPED (cannot be done headless).
### 2. Shipped
1-2 in carrom/previews/preview2 (Mode menu: "Play 2v2: you + AI partner vs 2 AIs"). Preview1 unchanged this cycle.
### 3. Fine-tuned
Real play-through in headless Chromium at 740x360 and 1280x720: you shoot, seats 2-4 play, the turn comes back to you (see results below); the camera stays fixed so you always shoot from the bottom.
### 4. Tests
carrom preview2: 5/5 pass (new: human seat is seat 1 at the bottom with phase "place", other three seats AI, turn returns to you).
### Next steps
1. Human playtest of Play 2v2 (partner cover rule: does a partner's coin count for your team? currently yes). 2. Points mode. 3. Undo last shot.

## Cycle 2026-12-16 round 3: POINTS mode (full cycle)
Ideas: (1) 2v2 POINTS mode (white 10, black 5, queen 25, striker -10; any coin scores for whoever pockets it, no queen-cover rule, no coins come back, same seat plays again after a coin, ends when the board is clear or after the dry-shot limit, most points wins), SHIPPED as Mode "Play 2v2 POINTS" in preview2; (2) AI updated to value all coins by points (queen 25), SHIPPED; (3) 4-way free-for-all with 4 score cards, DEFERRED (needs a 4-card HUD; this is the format that scales to 5-8 seats, decide after trying 2v2 points); (4) undo/replay of last shot in preview1, DEFERRED; (5) shot clock / auto-shoot for long waits, DEFERRED (needed before 5+ seats); (6) 5-8 players, still NOT built.
Played: human seat shot into the AI seats for ~100 s in headless Chromium: scores update (30 vs 0 seen), turn order and HUD card with "(YOU)/(partner)" fine, no page errors. A full game takes longer than 100 s of headless play, so completion is tested by forcing the board clear.
Tests: 6/6 carrom preview2 (new: points scoring table, play-again, foul, black seat scoring, board clear ends, classic unchanged).

## Tick 2026-12-16 pair 1 (light): hold-to-speed-up also for the AI's slide + aim
Holding the screen already sped up rolling; now it also speeds up the AI striker sliding and showing its aim (x3), so 2v2 waits are shorter. Test added (AI shoots within 30 frames when held). 7/7 carrom preview2.

## Tick 2026-12-16 pair 1 round 2 (light): last chosen mode and AI level are remembered (cr-mode, cr-skill). 8/8 carrom preview2.

## Tick 2026-12-16 set A (light): your turn coming back now cues (chime + buzz on touch) in Play 2v2 too. 9/9 carrom preview2.

## Tick 2026-12-16 set A (light): pause menu RESTART GAME. Test added, 10/10 carrom.

## Tick 2026-12-16 set A (light): sound button in the pause menu, mute remembered (cr-mute). 11/11 carrom preview2.

## Tick 2026-12-16 set A (light): R twice restarts (consistent with the other games). Test added, 12/12 carrom.

## Tick 2026-12-17 set A (light): UNDO (vs computer, once per game): snapshot before your shot, button under the pause button. Screenshots at 740x360 and 390x844 checked (first version overlapped the Computer card; now icon-only). 13/13 carrom.

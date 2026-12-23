# Carrom preview 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. The owner gave a free hand on 2026-12-23: build in this session without a further plan review.

**Goal:** A rebuilt Carrom with a strong shot, pull-and-release control, real-looking board and rooms, recorded sound and a simple menu.

**Architecture:** Plain ES modules, no build step. Physics, rules and computer player have no page or graphics code, so they are tested in Node. `game.js` joins them to input, pictures, sound and screens.

**Tech Stack:** three.js (the copy in `vendor/`), Web Audio, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-23-carrom-preview3-design.md`

## Global Constraints
- Only `carrom/previews/preview3/`, its built copy `depth-arcade/carrom/preview3/`, `carrom/tests/`, `arcade-hub/tests/carrom3.test.mjs`, one card in the hub, and these docs change.
- Daylight rooms only. No full-screen effects. CC0 downloads only, source and licence in `CREDITS.txt`.
- 60 frames per second on the owner's laptop at Auto. At most 6 MB to download. Memory flat over 20 games.
- Commit only the paths above; other work in this folder is not ours.

## Review Focus
1. Pull begun, then a second finger lands or the window loses focus: the shot is cancelled, never fired. (Task 4)
2. Sound files or a texture fail to load: the game still plays. (Task 6)
3. Phone turned in the middle of a pull: board refits, pull is cancelled. (Task 4)
4. Menu or restart while coins roll or the computer thinks: no late shot in the new game. (Task 4)
5. A full-power shot never passes through a coin or the frame. (Task 1)

## Files
| File | Job |
|---|---|
| `physics.js` | `P`, `POCKETS`, `piece`, `layout`, `clonePieces`, `stepSim(ps, steps, ev?)`, `anyMoving`, `predict(ps, x, y, ux, uy, len)`, `speedOf(power)`, `placeFree(ps, p, x, y)` |
| `rules.js` | `newState({mode, points})`, `settle(state, pocketed) -> {msgs, again, foul, over, winner, stale}`, `coinsLeft(state, team)`, `SEAT_A`, `rot` |
| `ai.js` | `plan(state, level, rnd) -> generator, returns {x, aim, v}`, `LEVELS` |
| `input.js` | `initInput(api)`: place, pull, tap mode, keyboard |
| `board.js` | board, frame, nets, coins, striker, `syncPieces(ps, dt)` |
| `rooms.js` | `setRoom(id, quality)` for `veranda`, `living`, `club` |
| `quality.js` | Auto, Low, Medium, High |
| `sound.js` | `loadSounds()`, `play(name, volume, x)`, `setMute`, `roomTone(id)` |
| `ui.js` | menu, settings, score cards, messages, how to play, end card |
| `game.js` | turn flow, camera, frame loop, `window.__cr` for tests |

### Task 1: Physics
Test `carrom/tests/physics3.test.mjs`:
- [ ] full power on an empty board travels 220 to 300 cm
- [ ] 2,000 seeded full-power breaks: 20 to 35% pocket a coin, median settle time at most 3.5 s
- [ ] same shot twice gives identical positions; at full power no piece leaves the frame and a coin straight ahead is always hit
- [ ] `predict` names the coin the real shot hits first
- [ ] run, see it fail, write `physics.js`, run, pass

### Task 2: Rules
Test `carrom/tests/rules3.test.mjs`, ported from the current rule tests:
- [ ] win when the opponent covered the queen; last coin before the queen comes back (both sides); striker foul returns a coin and passes the turn
- [ ] queen covered by the same or next shot, otherwise it returns; nobody scores for 24 shots: most coins wins
- [ ] points: white 10, black 5, queen 25, striker -10; same seat again after a coin; clear board ends it
- [ ] seats: `cpu` and `two` alternate bottom and top, `team` goes 1, 2, 3, 4
- [ ] run, see it fail, write `rules.js`, run, pass

### Task 3: Computer player
Test `carrom/tests/ai3.test.mjs`:
- [ ] plans a legal shot from all four seats; never clears the board in one turn over 20 seeded games
- [ ] coins per shot for each level stay within 25% of preview 2; Easy < Normal < Hard
- [ ] run, see it fail, write `ai.js`, run, pass

### Task 4: Playable game and screens
Test `arcade-hub/tests/carrom3.test.mjs`:
- [ ] pull from the striker shoots; a short pull or a pull back to the striker cancels; Tap + SHOOT and keyboard shoot
- [ ] Review Focus 1, 3 and 4
- [ ] menu shows three play buttons; two players: second player shoots from the top with the camera turned
- [ ] board and buttons fit at 1280x720, 915x412 and 390x844 without overlap
- [ ] write `input.js`, `ui.js`, `game.js`, `index.html`, run, pass; look at pictures of every screen

### Task 5: Board, rooms, graphics levels
- [ ] write `board.js`, `rooms.js`, `quality.js`; look at pictures of all rooms on laptop and phone
- [ ] frame time per room and level on the laptop's own graphics chip; 20 games: geometry and texture counts flat

### Task 6: Sound
- [ ] choose files by length and loudness, write `sound.js` and `CREDITS.txt`; test Review Focus 2
- [ ] the owner listens

### Task 7: Publish
- [ ] all tests above, plus the existing Carrom tests; build with `arcade-hub/build-preview.sh carrom 3`; hub card
- [ ] commit the listed paths, push, open the published page and play one shot

# Carrom preview 3: design

Date: 2026-12-23. Status: approved by the owner on 2026-12-23, with a free hand on how to rebuild (nobody plays the current version).
First of three upgrades (Carrom, then Brawl Arena, then Sky Brawl). Each game gets its own design.

## Why
The owner wants the Depth Arcade games raised to the level of the Sculta racing game. There, feel came first, then
places, sound, automatic graphics, clean menus, and a test for every bug. Carrom follows the same order.

## Today (preview 2, measured 2026-12-23)
- A full-power striker on an empty board travels 127 cm, less than two board lengths, and needs 3.4 s to stop.
- 2,000 simulated full-power breaks pocketed 0.06 coins each: about one coin in 17 breaks.
- Rules, computer player, 2v2, points mode, undo and pause work and have tests.
- The menu shows five drop-down lists. On a phone, a slider, power bar, two aim buttons, SHOOT and a hint surround the board.
- All sounds are synthetic.

## Goals
1. A shot feels quick, long and heavy.
2. A stranger can place, aim and shoot within 10 seconds without reading.
3. The board looks like real wood in a real room.
4. Smooth on the owner's laptop and on phones.

## Not in this round
Online play (needs a Cloudflare OK), 5 to 8 players, coin shops, accounts.

## Must not happen
- Night or dark rooms: the owner's rule for these games is daylight only.
- Heavy full-screen effects: they lagged on the owner's laptop before.
- The computer clearing the board in one turn (an earlier complaint).
- Any change to Sculta, the main Carrom page, or previews 1 and 2.

## Approaches
| Approach | Trade-off |
|---|---|
| **A. New preview built from preview 2 (chosen)** | Keeps tested rules and computer player; the single file must be split up first |
| B. Start over | Cleaner code, but rules and computer player are redone for no visible gain |
| C. Only new pictures and sounds | Fastest, but the shot would still feel weak |

The owner was shown A against starting over and accepted the plan on 2026-12-23. C is ruled out because feel comes first.

## Design

### 1. Feel
- Friction becomes a nearly constant slowdown, as on a powdered board, with a higher top speed.
- Targets: full power on an empty board travels 220 to 300 cm; the median full-power break settles within 3.5 s;
  20 to 35% of full-power breaks pocket at least one coin.
- A piece tips over the pocket edge and drops into the net. It no longer shrinks away.
- Coins turn a little after off-centre hits (visual only, so the aim guide stays true).
- Impact: sound by hit strength, small camera nudge on hard hits, phone buzz.
- Slow motion, about one second, only on the shot that wins the game.
- The computer uses the same physics. Its speeds and hand error are retuned so each level stays as strong as now.

### 2. Controls
- Slide the striker along its line. Then pull back **from the striker** and let go. Pull length is power.
- The dotted path, ghost striker and coin direction stay. Moving back to the striker cancels the shot.
- Pulls are slowed near the end for fine aim, so the two fine-aim buttons go.
- **Earlier feedback matters here:** on 2026-12-15 pulling back was too hard for other people, and Tap + SHOOT became
  the standard. That version started anywhere on the board and had no lesson. This one starts at the striker, and
  a moving hand shows the pull in the first game. Tap + SHOOT stays in Settings.
- Keyboard keeps working: arrows place and set power, Q/E aim, Space shoots.

### 3. Look
- Board: light birch-style wood with varnish, printed lines, joined frame corners, real holes with nets.
- Coins: turned wood with grooves and rounded edges. Striker: glossy, with a simple pattern.
- Three daylight rooms: **Veranda** (plants, sun through a railing), **Living room** (rug, window light),
  **Club** (green walls, wooden chairs). Simple models, slightly out of focus, never competing with the board.
- Graphics choose Low, Medium or High by measuring the device, as in Sculta, and can be set by hand.

### 4. Sound
Recorded CC0 sounds: striker on coin, coin on coin, frame, pocket, slide, quiet room tone. Sources go in a credits file.
The owner listens before they count as done; labels of sound packs were wrong before.

### 5. Screens
Start:

        CARROM
        [ Play vs computer ]     Easy  Normal  Hard
        [ Two players, one device ]
        [ 2 v 2 with a partner ]
        Room: Veranda >          Settings   How to play

In play:

        You  o o o . . . . . .            . . . . . . . . .  Computer
                                                                 ||
                            (board)

- Settings holds controls, aim guide, points scoring, graphics, sound, vibration.
- "Two players, one device" is new. The camera turns to the player whose turn it is.
- "Watch 2v2" leaves the menu and stays available for tests.
- The end card shows the result, coins, and Play again. No list of statistics.
- How to play stays in English and Hindi.

## Structure
`carrom/previews/preview3/`: `physics.js` (no graphics, testable alone), `rules.js`, `ai.js`, `input.js`, `board.js`,
`rooms.js`, `sound.js`, `ui.js`, `game.js`. Published by the existing `arcade-hub/build-preview.sh carrom 3`.

## Limits
- 60 frames per second on the owner's laptop at Auto; frame time measured before and after each visual step.
- At most 6 MB to download. Memory flat over 20 games.
- Downloads CC0 only, licence checked on the source page and written down.

## Tests
- Physics targets above, run without a browser; same shot gives the same result.
- All existing Carrom rule tests, run against preview 3, plus two players on one device.
- Pull, cancel, Tap + SHOOT, keyboard. Phone upright, phone sideways, laptop: nothing overlaps.
- Computer strength: preview 3 levels compared with preview 2 over simulated games.

## Order of work
1. Split the code, keep every rule test passing. 2. Physics and computer player. 3. Controls and screens.
4. Board, coins, rooms, graphics levels. 5. Sound. 6. Full check, then publish the preview.

## Left to the builder
Exact friction numbers, room props, colours, sound choice, camera nudge strength.

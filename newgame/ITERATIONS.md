# New Games workstream: iteration record

## Iteration 1 (2026-12-15): concept research and first prototype

### 1. Research (problem, ideas, benefit)
Brief from the owner: an original or inspired-by game for 6-8 players (eventually online), understood in seconds, clean UI, 3D, phone + laptop. The owner already has Ludo and Tambola, so the game should be fast action or casual strategy, not a board-game clone. Existing games (Brawl, Carrom, Dogfight, Sculta) are 1-4 players or free-roam; none is a "big group, short round" game.

Online research (WebSearch):
- HexFall.io / Colorfall style "collapsing floor, last one standing" games are popular browser party games with 1-2 minute rounds; they prove the idea reads instantly. (https://playgama.com/game/hexfall-io, https://sbox.game/hotkey/colorfall)
- Netcode references on deterministic lockstep: only inputs cross the network, so the simulation must be fully deterministic and separable from rendering; input delay hides latency; periodic state hashes detect desyncs. Best for turn-like / tick-based games with few entities. (https://meseta.medium.com/netcode-concepts-part-3-lockstep-and-rollback-f70e9297271, https://gamedeveloper.com/programming/minimizing-the-pain-of-lockstep-multiplayer)
- Not verified by search: exact player caps of the named games (listings did not state them), so nothing here depends on them.

### Shortlist
| # | Concept | Player benefit | Complexity | Risk | Fit for 6-8 players |
|---|---------|----------------|-----------|------|---------------------|
| A | **Crumble** (hex floor that crumbles under your own footsteps; shove rivals into holes; last one standing) | Understood in 5 s ("keep moving, don't get shoved, last one wins"); one-thumb control; tension every second; 60-90 s rounds | Medium-low: discrete hex grid, one tick rule-set, simple bots | Needs a pacing tune (shrink speed); 8 players on 91 tiles can feel chaotic; "inspired by" HexFall so keep own rules (push, trail decay, shrinking rings) | Excellent: more players = more collisions and more interesting shoving; eliminated players watch a short round; scales to 8 on one screen |
| B | **Sumo Bump** (physics balls knock each other off a shrinking disc) | Very intuitive | Medium: needs physics | High: float physics are hard to keep identical across clients (lockstep breaks), and it is close to Brawl | Good but chaotic; hard to get fair online |
| C | **Gold Rush** (casual strategy: all players secretly pick one of N mines each round; collisions split or cancel the gold) | Quick, social bluffing | Low | Medium: weak 3D value, repeating rounds get stale, little skill expression | Very good for 8 (simultaneous, no waiting), but visually thin |
| D | **Paint Rush** (claim hex tiles by walking, most tiles in 60 s wins) | Easy, colourful, no elimination | Medium | Medium: no tension spikes, outcome decided by early luck of start position; overlaps with Crumble tiles | Good, nobody is eliminated |

### 2. Decision
PICKED: **A, Crumble.** Why:
- Fastest to understand and the only one where all 6-8 players are on screen, affecting each other every step.
- Movement is discrete (hex cells, one step per tick, integer coordinates), so the whole game is a pure function `step(state, inputs)`. That is the ideal case for lockstep over the existing mp.js relay: send only a heading per player per tick, plus a state hash to detect desyncs. No floats in the rules, so no cross-browser drift (B's main risk).
- Simple 3D (hex prisms, spheres, falling animation) is cheap and works on phones.
- Bots are easy (look at 6 neighbours), so a 6-8 player preview is playable alone.
Deferred: C as a possible second mode later (rounds between Crumble rounds), D as a mode variant.

Acceptance criteria for the preview: loads without console errors on phone (390x844) and laptop (1280x720); a match with 8 total players (1 human + 7 bots, selectable 6/7/8) starts, runs and finishes with a result screen; rules covered by unit tests; sim has no DOM/three imports.

### 3. Implementation
- crumble/previews/preview1/sim.js: pure deterministic rules (hex grid, tick step, pushing, bounce, trail decay, shrinking rings, placements, state hash).
- ai.js: bots (seeded RNG, difficulty via mistake rate). game.js: three.js renderer + HUD + input (tap/click to aim, QEADZC keys, arrows turn). index.html: UI.
- Rules: every player moves one hex per tick in their heading (a heading change applies instantly); a tile you step on starts crumbling and vanishes 14 ticks later (colour warns in the last 6) (so standing still is death); walking into a rival who is not moving pushes him one tile (off the edge = out); two players aiming at the same tile both bounce; from tick 45 the outer ring starts falling every 7 ticks. Last player standing wins; players eliminated on the same tick share a place.
- No external art assets are used (primitive geometry only); three.js is the repo's vendored MIT build (see crumble/CREDITS.txt).
- Build: crumble/build-preview.sh <out> copies to depth-arcade/crumble/preview1 (mirrors build-pages.sh vendor layout).
- Tests: crumble/tests/crumble.test.mjs (rules + smoke + bot match + phone/laptop).


### 4. Preview + automated tests
- Preview: source crumble/previews/preview1/, built to depth-arcade/crumble/preview1/ by `sh crumble/build-preview.sh` (not deployed; depth-arcade/index.html and build-pages.sh NOT edited, so no hub card yet).
- `node --test crumble/tests/rules.test.mjs`: 16/16 pass (spawn, movement, crumble, bounce, swap, push, edge shove, shared placings, shrinking ends match, determinism, 6/7/8-player bot matches x20 seeds, lockstep replay of inputs gives identical hash).
- `node --test crumble/tests/crumble.test.mjs` (Chromium + swiftshader, against the built copy): 9/9 pass (smoke + 8-player bot match start/finish on phone 390x844 and laptop 1280x720, 6 and 7 player matches, tap/key steering, phone layout check). 0 skipped.
- Full suites NOT run (per policy).

### 5. QA / playtest findings
- Bug found by my own smoke run: moving the camera fog code introduced a ReferenceError (`voidMesh` used before init) that left the phone screen blank; caught by the console-error check, fixed (order of declarations). Earlier blank phone frame was fog hiding a far camera in portrait; fixed by scaling fog with camera distance.
- Tuning: first version ended in ~17 ticks (8 s); trail life 14, radius 6, smarter bot lookahead (reachable-area search) gave ~37 ticks median (about 17 s at 450 ms/tick). Still short and chaotic; needs human playtest.
- Phone: board fits but is small (about 17 px per tile unit); roster strip on the left is fine. Laptop: reads clearly.
- Not done: human playtest on a real phone, sound, haptics, better models.

### Decision
Continue in preview1 (same direction). Next loop: human feel test (tick speed, round length, bot strength), add roster-free HUD on small phones, then real multiplayer.

### Multiplayer plan (not built)
Lockstep over the mp.js relay: host assigns seats and a seed; every client sends {tick, heading} each tick (about 450 ms, so input delay of 1 tick is fine); clients step sim.js with the collected inputs; bots run on the host and their headings are broadcast as inputs; hash(state) exchanged every 10 ticks to detect desync. Join-late/reconnect: host sends the input log (a match is under 100 ticks, a few KB).

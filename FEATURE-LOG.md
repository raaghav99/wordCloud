# FEATURE-LOG: which feature lives in which preview / branch / commit

Use this BEFORE any revert. Ask "where was X added?" -> look here, then `git show <commit>` and read the diff first. Never revert blind.

**Branch:** all work is on `claude/gifted-carson-3so8pn` and merged into `main` through `merge-tmp` (each preview = one commit "Preview N: ..." on both). Every `previewN/` folder is a full copy of the game. The LIVE game is still preview 28 (root files untouched).

**To get an old version back:** `git show <commit>:previewN/game.js` (or `git checkout <commit> -- previewN`). To undo a preview: `git revert <commit>` (the commit only touches previewN, preview-src/tests, .assetsignore, HANDOFF.md, IDEAS.md).

## Concept previews now in the repo (one per concept)
| Preview | Concept | What it has | Added in commit |
|---|---|---|---|
| 116 | Dice of Fate | random event dice each race | d0c59d1 |
| 120 | Car Isekai | skills E–S, status window (I), burst button | 32b9968 |
| 121 | Nitro market | nitro tank = wallet, price 0.4–3x | 9391371 |
| 122 | Music world | 40 s song drives the world | 96cb29a |
| 123 | Physics Lab | tunnelling, cosmic ray, neutron, gravity flip, superfluid | 21cbbbd |
| 140 | **Astronomy: day-night cycle + tides** (dark overlay + stars + headlights, slippery half of the road with blue strip, pause-card Night + Tides) | | 2d02883 |
| 139 | **Deals: betting + slipstream pact** (coins, top-3/win bet, pact offers with 🤝/✖ buttons, betrayal, pause-card Deals + Bet) | | 80ef226 |
| 138 | **Geology** (rockfall boulders, earthquake shake + grip loss, pause-card Geology + Rockfall + Quake switches) | | 424a965 |
| 137 | **Chemistry: tyre temperature + entropy** (cold/optimal/hot grip, loose patches each lap, pause-card Tyres + Entropy) | | 1620339 |
| 136 | **Biology / driver body** (adrenaline, fatigue shake, heartbeat, pause-card Body + Heartbeat) | | 749186e |
| 135 | **Network / computing** (lag spikes, TCP slow-start, memory leak, pause-card switches + test mode) | | 9e40b9a |
| 134 | **Storm + lightning** (3 lap stages, electric charges / fuel burns, wing + body matter, pause-card Storm + Electric/Fuel) | | 0cb5d47 |
| 133 | **Gravity wells** (stars pull, slingshot, unstable gravity, rivals sucked in, pause-card on/test/off) | | bc3838a |
| 132 | **Powers** (all 11 powers, ⚡ Powers panel, testing mode, merge of the old single-power previews) | see below | 16c1bf0 |

## Powers: where each single power came from (their old one-power previews were DELETED in the 132 merge; the code is in preview132/game.js, block "EXPERIMENT (preview N)")
| Power | Key | Old preview (deleted) | Commit that added it (read the old code with `git show <commit>:previewN/game.js`) |
|---|---|---|---|
| Blast | B | 117 | 8cd964f |
| Tunnel Rush | X | 118 | f1668e9 |
| Shadow World (zombie cars) | Z | 119 | 0dd41d3 |
| Oil drop | O | 124 | 0cabe01 |
| Time-slow bubble | V | 125 | b074eea (+ 6033eeb regression test) |
| Gravity hop | J | 126 | 38ded29 |
| Freeze ray | K | 127 | 7274e0e |
| Shield | U | 128 | e28d704 |
| Drift bomb | auto | 129 | 4eb0e9b |
| Magnet | Y | 130 | 83a4b8b |
| Clone decoys | L | 131 | d0f8cfe |
Last commit that still had all those folders: d0f8cfe (preview 131). Phone-button fix for 117–120: see `git log` "phone".

## Fixes after the first push
- Preview 132 Powers panel on phones: 2 columns so nothing is cut off (v206): see the commit "Preview 132: Powers panel fits phones".
- Preview 115 review fixes (v186, 2026-12-19, owner asked for a full review before maybe going live): F3/backquote no longer swallowed while typing in the online name/room-code boxes; touch scrolling allowed inside the results card (`#msg .card`); remote-car paint fallback in the minimap; diagnostics label says `build preview115 v186` (was `v124`). Test: track115b (3). Commit: see `git log -- preview115`. Also `preview-src/run-tests.sh` now aligns `?v=` in the shared tests with the previewed build (older previews such as 115 test cleanly).
- Preview 115 second review round (v187, 2026-12-19, owner: "fix every problem"): remote cars get an id so online skid marks no longer share one key; restart clears stuck/wrong-way timers; tilt permission error shows "No access"; no full-screen sun-effect canvas while the effect is off; pause card scrolls on short phones; track list height follows the real viewport; audio pause/resume promise errors caught; no grey tap flash on buttons; 640x300 minimap shrinks to 80 px so it no longer touches the speed gauge. Test: track115b (4 tests). Full suite 404 pass, 0 fail.
- Preview 115 UX round 3 (v188, 2026-12-19, owner: "do it in 115 itself, the other previews are buggy"): (1) opening the ☰ menu during a race vs the AI PAUSES it (online never pauses), closing resumes; (2) on phones the ☰ menu fills the screen and its buttons lie in horizontal rows, it scrolls by touch; (3) flow main screen > "🔧 Garage & Settings" page (new Garage button; the garage returns to that page, no race starts) > "🏁 Race"; the garage button there shrinks to one line on very short screens. Tests: track115c (3); shared tests track43/track50/menu adjusted for the full-screen ☰ panel and the "Race" label. Full suite 407 pass, 0 fail.
- Preview 115 UX (v189, 2026-12-19, scheduled tick): while the ☰ menu pauses an offline race a yellow note "⏸ Race paused · close ☰ to continue" shows at the top, so the frozen world is explained. Test: track115d. sanity+menu+drive+mp 341 pass, 0 fail.
- Preview 115 final review (v190, 2026-12-19, owner: "review 115 one last time properly", "phone screen as clear as possible, buttons easy for a simple two-thumb player", "improve the UI too"). BUGS fixed: (1) the "Race paused" note stayed on screen after a track / weather change from the ☰; a restart with the ☰ open now waits too; (2) P / gamepad Start with the ☰ open left a broken pause (P could not resume, Start resumed under the open ☰): the ☰ now closes into the pause menu; (3) How to play let the AI race on: the race holds while the card is open and goes on when it closes (from the pause menu it goes back there); (4) 🌐 Online from a race vs the AI left that race running behind the panel: it ends first, ✕ goes to the start menu; (5) online, the ☰ showed track / weather / pause buttons that do nothing: hidden (and Online during an online race); (6) computer / tablet: the ☰ list with ⚙ Options ran off the bottom (Main menu out of reach): it scrolls; (7) the pause note covered the nitro bar on a computer: moved under it; (8) phone garage sliders cut off on the right; (9) manual gearbox on 640–740 px phones: ▲ gas was off the screen; (10) the speedometer sat half behind ■ / ▲; (11) the grid tip said "T" on phones (now "tap ↺ Reset"); (12) the garage turntable froze after 60 s when opened from the settings page; (13) bigger ✕ on the online panel for a finger; (14) phone garage: the car numbers were 150 px blue blocks with 3-4 line labels and a cut-off right column (now one line each, value pill). CLEAN PHONE SCREEN + UI: the Tilt / Auto pills left the race screen (now in ☰ → ⚙ Options and on the settings page); ↺ Reset shows only when you are stuck / facing the wrong way / long off the road (red, middle of the screen); the timing tower is off by default on phones (☰ → ⚙ Options → HUD brings it back); every button on the bottom edge; gas and brake as big as the steering buttons; gas green, brake red; every touch button lights up while pressed (NOS / DRIFT did not); manual gearbox ⬆ / ⬇ in one narrow column; the whole settings tile is the switch; no keyboard key list on a phone's pause card; ☰ "↺ Back on track" during a race. Test: track115e (8 tests). Shared tests ui (☰ button count) and track71 (phone default HUD) follow the new defaults. Full suite `all`: 523 tests, 416 pass, 0 fail, 107 skipped (other previews' tests).

## Rule for the future
Every new preview/commit adds a row here (preview, feature, commit hash).

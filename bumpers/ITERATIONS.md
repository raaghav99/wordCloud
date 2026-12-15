# Bumper Rally: iteration record (New Games workstream, fast arcade racing / chase)

## Step 1: research and shortlist (2026-12-15)
Searches: party racers with bumping (Micro Machines, Super Sprint-style "Total Arcade Racing", "Eight Mini Racers", "Mega Bumpmania", "Dashing Dodgems", one-button 1-8 player itch.io racers), CC0 asset kits (Kenney Car Kit / Racing Kit, CC0).
Findings: the successful 8-player party racers share: auto-throttle or one-button input, a single readable screen, contact that is fun (shoving), and short rounds (60-90 s). Kenney's site returned 403 from this sandbox, so no downloadable kit; all 3D is procedural three.js (no third-party assets, see CREDITS.txt).

| # | Concept | Understood in | Phone one-thumb | 8-player fit | Risk |
|---|---------|---------------|-----------------|--------------|------|
| 1 | **Bumper Rally**: 3-lap top-down-chase kart race, auto-throttle, steer with left/right thumb, karts shove each other, boost pads + orbs (stored boost) | 5 s | yes (hold left/right half) | 8 karts on a wide track, contact keeps the pack tight | physics feel, bot quality |
| 2 | **Tag Bumpers**: arena, one kart holds the crown for points, bump to steal it | 10 s | yes | great but it is a chase/arena game, near Crumble/Brawl in feel (last-one/arena) | overlaps arena games already in the arcade |
| 3 | **Sled Slalom**: downhill sled race, tilt/tap left-right, dodge trees, no contact | 5 s | yes | weak interaction between players, 8 lanes of parallel play | little player-vs-player drama |

**Pick: 1, Bumper Rally.** It is the most universally understood format, genuinely different from the other games (race, not arena/elimination; the repo's Sculta Racer is a realistic driver, this is a casual top-down-ish shoving kart race), works with one thumb, and its rules are a small deterministic fixed-step sim (karts + track progress + collisions), which maps cleanly to mp.js lockstep: every client runs the same `step(state, inputs)`; only inputs are sent.

## Preview 1 (round log)
See bottom of file (appended per round).

### Round log
- Round 1 (preview1): deterministic sim (sim.js), 8-kart bots, procedural 3D, touch+keyboard, synth sounds, 2 tracks. 12 rules tests + 4 smoke tests pass. Screenshots at 390x844 and 1280x720 reviewed; menu text contrast and phone menu height fixed; "Passed X!" toast added.

### Next steps
1. Hook sim.js into mp.js lockstep/relay (send only steer/boost inputs per tick, hash check every second) and add a lobby.
2. Shrink name labels with distance (close karts' labels are large at the start grid) and add a few more tracks / a hazard.
3. Real-device touch playtest for steering feel and BOOST button reach.

- Round 2 (sequential loop, one tick): name tags now scale with camera distance (0.5x to 1.5x) so close karts at the start grid have compact tags; fixed a leaderboard crash when the board had more rows than karts (found when the new test exposed it; the guard hides spare rows); added a label-scale test. 5/5 smoke tests pass. Phone screenshot at the start grid checked.

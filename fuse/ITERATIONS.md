# Fuse Fiasco (working title) - iteration record

Workstream: New games / party-reaction lane (branch claude/newgame4-preview). Does not duplicate Crumble, the racing/chase game or the territory game.

## Step 1 - research and concepts
Research (WebSearch): Mario Party's Hot Bob-omb (fuse 15-30 s, later versions add directional pass + elimination), classic Hot Potato rules (escalating tempo, multiple potatoes), LEGO Party designers (keep losers engaged), Jackbox design (almost zero friction). Takeaways: shorter fuse, escalating tension, nobody sits out for long, one input.
Sources: https://mariowiki.com/Hot_Bob-omb , https://officialgamerules.org/game-rules/hot-potato/ , https://www.builtinchicago.org/articles/jackbox-games-design-party-pack , https://news.xbox.com/en-us/2025/09/30/smg-studios-favorite-minigames-from-lego-party/

### Concepts shortlisted
1. **Bomb Pass (hot potato with a sweeping aim)** - 8 players in a ring, one bomb with a hidden fuse. ONE input: TAP. If you hold the bomb, tap throws it where your sweeping arrow points (timing skill). If the bomb is flying at you, tap blocks it once per round (reflects it elsewhere). Whoever it explodes on takes a strike. 5 rounds of ~8-12 s, fewest strikes wins.
2. **Stomp Chairs (musical chairs)** - lights go out, tap to claim a chair when music stops. Pure reaction; but only one skill (reaction time), nearly zero interaction between players, AI is trivially a random delay.
3. **Rain Dodge (falling obstacles, tilt/hold)** - everyone dodges on a shared floor. Overlaps heavily with Crumble (collapsing floor) and Dodge Fight; needs a real movement control, so not one-thumb simple.

### Decision: concept 1
- Readable in seconds ("tap to throw, tap to block"), one thumb, works with a mouse/space bar identically.
- Scales to 6-8 (ring seats; more players = more targets and more social "why me" moments; it is a party game because you choose to hit friends).
- Every player is in every round (strikes, not elimination), 10 s rounds, so nobody waits. Hidden fuse + accelerating arrow gives tension; block gives non-holders something to do.
- Rules are a pure step function (fuse/rules.js) taking per-seat tap booleans, so mp.js relay can later carry only {seat, tap} messages from a host-authoritative loop.

## Iteration 1 - preview1
See git log. Notes appended below as rounds proceed.

### preview1 results
- Round 1 screenshots (phone 390x844, laptop 1280x720): ring cut off on phone, HUD covering the far label on laptop, aim arrow floating at the centre (unclear). Fixed: elliptical ring per aspect, scene offset under the HUD, arrow now runs from the bomb to the seat it would hit (target also enlarged).
- Tests: fuse/tests/rules.test.mjs (8 pass), fuse/tests/smoke.test.mjs (3 pass: phone, laptop, bot match to results).
- Not done: sound, mp.js wiring, per-bug regression for the layout cut-off (no viewport-projection assertion yet), 3D models are primitives only.

### Balance sim (fuse/tests/sim-fuse-r2.mjs, 300 matches, 8 seats)
Human-proxy win share by skill 0.4/0.6/0.8/1.0: 9.8% / 11.5% / 13.5% / 14.4% (fair = 12.5%); matches ~58 s; ~1/3 finish within 1 strike. Current AI is already near the 1-in-8 target; sole wins are 0% because 5 rounds with 8 players always tie (consider 7 rounds or a tiebreak).

### Next steps (round 2 not started, stopped by owner request)
1. Sound (synth tick/throw/block/boom/win + mute), clearer "you" marker + seat numbers, squash/knockback/scorch animation, round-1 coach line.
2. Fix known bugs: tapQueued is dropped on frames with no sim substep (high-refresh displays) and AI block plan id can go stale on repeat throws; add regression tests plus a label-on-screen projection test (390x844, 360x640, 1280x720); laptop button overlaps the ring.
3. Add a tiebreak (e.g. sudden-death round) so there is a sole winner; then wire rules.js to mp.js.

## Round 3 (sequential loop, full cycle 2026-12-16)
Ideas: (1) tap lost on frames without a sim step: tap now stays queued until a step consumes it (dropped only after 400 ms), regression test, DONE; (2) stale AI block plan: every throw gets a unique `flight.id`, test, DONE; (3) laptop THROW button overlapped the ring: smaller button in landscape + test that projects all 8 seats at 390x844, 360x640, 1280x720 and checks none are covered, DONE; (4) sound: synth throw / block / boom / go / win + mute button, DONE; (5) YOU marker: bobbing yellow arrow above your seat, DONE; (6) coach line in rounds 1-2, DONE; (7) ties: sudden death rounds (up to 4 extra) played only among the tied seats; sole winner 119 / 120 simulated matches (was 0% before), DONE. Bug found by the sim while building (7): with two seats left a block had no one to reflect to and corrupted the holder; block is now simply not allowed then, DONE. Deferred: squash/scorch animation, mp.js wiring (needs approval), real-phone playtest.
Tests: 17/17 pass (rules 10, smoke 7).

## Tick 2026-12-16 pair 3 (light): the player who booms is now squashed flat as well as scorched (bodyScaleY hook). Test added, others pass.

## Tick 2026-12-16 pair 3 round 2 (light): results show your record (wins in games) on this device (fuse:rec). Test added.

## Tick 2026-12-16 set B (light): 'PHEW! Close call' when you throw with under 1.5 s on the fuse. Test added, 5/5 scoped.

## Tick 2026-12-16 set B (light): on phones the bomb coming at you buzzes. 3/3 scoped.

## Tick 2026-12-16 set B (light): R twice restarts the game (Fuse had no way to restart before). Test added.

## Tick 2026-12-16 set B (light): P pauses and resumes the game. Test added.

## Tick 2026-12-16 set B (light): bot level chips on the start screen (skill shift -0.2/0/+0.2, fuse:level). rules 11/11, smoke ok.

## Tick 2026-12-17 set B (light): Enter/Space on the results screen plays again. Test added.

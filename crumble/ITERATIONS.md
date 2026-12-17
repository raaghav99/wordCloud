# Crumble iterations

## Cycle 2026-12-16 (sequential loop, full cycle)
### 1. All ideas (benefit / effort / risk)
1. Kill feed ("Rex shoved Zed off", "Mo fell"), your own events outlined / small / low. SHIPPED (sim push event now carries `by`).
2. Bot difficulty Easy / Normal / Hard (mistake rate 0.2 / 0.07 / 0.01) / small / low. SHIPPED.
3. Result screen stats (moves survived, shoves) / small / low. SHIPPED.
4. Shove is rare: only 1 push in 12 simulated 8-bot matches, so the headline mechanic barely happens. Needs a rule or bot tweak (e.g. bots hunt standing players) / medium / medium (balance). DEFERRED, top item for next visit.
5. Shove puff / camera shake / sound variants / small / low. DEFERRED.
6. Online lockstep room (rules are ready) / large, needs a worker change. NOT without your approval.
7. Pause on tab hide / small. DEFERRED.
### 2. Shipped: 1-3 in preview1. 
### 3. Tests: 47/47 crumble tests pass (new: difficulty + stats UI, push events always name a valid pusher).
### Next: make shoves happen more (bot aggression, or a "dash" tap), then puff effects.

## Cycle round 4: make shoves regular
### 1. Ideas (benefit / effort / risk)
1. DASH input (heading+6, 8-tick cooldown, 2 tiles, shoves a rival on the second tile one tile further; the pusher pays nothing) in sim.js / small-medium / low (additive input range, state gains `cd`, hashed). SHIPPED.
2. Bots dash at a rival 2 tiles ahead, preferring ones with void behind them and never landing on a tile about to vanish (`botAction` in ai.js, same RNG use as before) / small / low. SHIPPED.
3. Bots hunt rivals on cracked tiles with an edge behind them / medium / medium (changes heading scoring for everything). NOT NEEDED, dash bots alone clear the target.
4. Human dash: DASH button, Space/Shift, or tap your own piece / small / low. SHIPPED.
5. Shove effect: expanding ring, short camera shake, "SHOVE!" / "SHOVED!" toast when you are involved; kill feed unchanged / small / low. SHIPPED.
6. Sound variants for dash / small / low. DEFERRED.
### 2. Measured (8 bots, Normal mistake 0.07, headless sim.js, 60 seeds)
- Before: 0.65 pushes per match, 43% of matches had one (earlier note: 1 in 12 at mistake 0.2).
- After: 9.1 pushes per match, 100% of matches had one (40 seeds in the test: 9.25 / 100%).
### 3. Tests: crumble/tests/shove.test.mjs (sim stat threshold: avg >= 1 and >= 70%; dash rules; browser puff + toast + dash). Lockstep layer now uses `botAction`; human inputs may be 0..11.

## Tick 2026-12-16 pair 2 (light): dash whoosh sound (sfx.dash), plays on your own dash. Tests 4/4 (shove.test).

## Tick 2026-12-16 pair 2 round 2 (light): remembers the last player count and bot level (crumble:cfg). Test added, shove.test 5/5.

## Tick 2026-12-16 set A (light): result shows your longest survival ('best N' / 'new best'). 6/6 shove tests.

## Tick 2026-12-16 set A (light): R twice (within 2 s) restarts the match. 7/7 shove tests.
- Fix (same tick): R-twice restart in Crumble and Bumper Rally treated a first press within 2 s of page load as the second press; now requires a real first press (rAt != 0).

## Tick 2026-12-16 set A (light): P pauses and resumes the match. 8/8 shove tests.

## Tick 2026-12-16 set A (light): result shows your match record (crumble:rec). 9/9 shove tests.

## Tick 2026-12-17 set A (light): result says who shoved you off when a push was in your last 3 moves. 10/10 shove tests.

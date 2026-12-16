# Dodge Fight: rethink (low priority, owner 2026-12-16 IST)

Status: preview1 got clarity patches (missile marker with shooter name, gun-hit wedge, one-line coach, dimmed secondary buttons, rival name tags). The owner still sees it as the problem child. These patches treat symptoms; the root cause is that full 3D flight with a chase camera, 10 on-screen controls and homing missiles asks a first-time player to judge depth, speed and threats at once.

## Options to decide between (pick before spending more effort)
A. Keep 3D, cut the game down: auto-throttle, auto-aim assist (guns auto-track a target inside a cone), 4 controls only (steer stick, FIRE, MISSILE, EVADE), missiles replaced by readable lock-on and flare auto-drop. Lowest cost, keeps the assets.
B. 2.5D side or top-down dogfight: flat plane, jets as clear silhouettes, bullets as bright dashes, radar-like readability, one-thumb steering plus FIRE. Closest to Brawl's clarity; needs a new renderer and sim but the rules (hits, missiles, flares, scoring) port directly.
C. Arena dodge game (Dodge Fight as the name suggests): top-down 2D, survive waves of projectiles and homing missiles while shooting back; 6-8 player friendly. Biggest redesign; best fit with the name and with the arcade's other games.

## Recommendation
Prototype B or C as a separate preview2 (a separate experiment, preview1 stays), single-player vs AI first. Decide with the owner after trying both for a few minutes. Do not add more HUD to preview1.

## Evidence needed
A human playtest on a real phone: can a first-time player say who they are, who to shoot and what hit them within 30 seconds?

## Update (owner, 2026-12-16 IST): build all options as previews so the owner can try each and pick the best
Dodge Fight visits in the rotation now build the options as SEPARATE previews, one per visit, keeping each small and single-player vs AI: preview2 = option A (cut-down 3D), preview3 = option B (flat 2.5D dogfight), preview4 = option C (top-down arena dodge). Each is added to depth-arcade/previews.html so the owner can compare them. Preview1 stays untouched.

## Option A build notes (preview2, built 2026-12-16)
Built by a subagent, finished and tested by the coordinator after the agent ran into the usage limit. preview1 is untouched.
- One loop: fly at the red ring marking the enemy; a big instruction line says the next thing to do (coach until 3 kills); the gun aims and fires by itself; 3 hearts; KILLS counter and BEST (saved in the browser); quick respawn; offline bots only.
- Removed from the screen compared with preview1: radar, ladders, multiple weapons, flares/missile gauges, scoreboard, speed/alt panels.
- Clean flat look in the Brawl style; one-thumb steering on touch ("DRAG TO STEER"), arrows keys / mouse on desktop.
- Checked at 844x390 phone and 1280x720 laptop screenshots: ring, arrow with distance and the coach pill are readable, HUD fits.
- Tests (arcade-hub/tests/previews.test.mjs): loads with badge and no errors, 3 hearts + kills + HUD inside the viewport on phone and laptop, a kill is counted and saved as BEST, own death shows SHOT DOWN and respawns.
- Not done: real-phone playtest of the steering feel, sounds review, difficulty.
- Options B (flat 2.5D) and C (top-down dodge) are still unbuilt; try A first and tell me.

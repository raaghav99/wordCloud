# Preview 202 physics

**The car moves with arcade handling; crashes and take-offs use real physics.** (Owner, 2026-12-22: the realistic tyre model spoiled the gameplay.)

- **Two ways to drive** (`settings.drive`, chosen on the home screen; the rivals' level is a separate choice):
  - **Normal** (default): only the driver's key turns the car, and the same key at the same speed always turns it the same way (`keySteer`: a spring, full turn after about 0.2 s, straight again in 0.12 s). No road help of any kind: earlier versions had it and the control felt odd. Mistakes cost less instead: grass slows the car less than in Realistic. The camera follows on its own soft spring. `keylog.js` measures key against car against picture. No flying, no wobble, no spin after a knock, half the crash damage. Rivals are 5% quicker to match.
  - **Realistic**: no help; spins, take-offs and rollovers as below. (Online there are no take-offs in either.)
- **Driving** (`stepPlayer` in `game.js`): the handling of preview 201 with 1.3 times the pull (`PULL`). Racer: 0-100 in about 1.2 s, no speed lost in a full-lock turn, nothing but the driver steers.
- **Collisions** (`physics.js`): two car boxes, or a box and the rail, exchange an impulse at the contact point, with each car's mass. After a hard hit the tyres let go for up to 1.2 s, so the car really spins and slides. One hit costs at most 15% of the engine.
- **Take-off:** each design has its own limit, from its downforce, weight, width, height and shape (Racer: about 265 km/h). A car with enough downforce (Cl 0.72 and up: Azure Vision, Proto LM, Le Mans 68, Vortex P4, or a steep wing) never takes off. Above the limit a held hard turn lifts the inner wheels, then the car flies and tumbles under 9.81 m/s2. Steer back to save it. A crash that changes the speed by more than 47 km/h also throws the car up. After a wreck the car is repaired to at least 70% engine.
- **Body:** rolls and pitches on springs.
- `step()` in `physics.js` is the realistic tyre model first shipped in 202. The game no longer uses it; `tools/test-physics.mjs` and `tools/lap-sim.mjs` still do.

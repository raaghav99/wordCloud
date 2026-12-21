# Preview 202 physics

Code: `physics.js`. Checks: `node tools/test-physics.mjs` (road test of all cars) and `node tools/lap-sim.mjs` (robot laps on both tracks).

## What is modelled
- **Body:** mass, yaw inertia, wheelbase, track width, centre-of-mass height and weight split per car.
- **Tyres:** Magic-Formula-shaped side force against slip angle (peak near 8-10 degrees), load sensitivity, friction circle (braking or power uses up cornering grip).
- **Weight transfer:** forward under braking, rearward under power, sideways in corners.
- **Aerodynamics:** drag and downforce grow with speed squared; downforce drops when sliding, when damaged and in another car's wake.
- **Engine and brakes:** power limit, traction control, ABS, brake fade.
- **Body on springs:** roll and pitch overshoot and settle; heavier cars sway slower.
- **Collisions:** two car boxes exchange an impulse at the contact point. Restitution falls from about 0.45 (parking speed) to 0.1 (hard crash). Damage grows with each car's change of velocity; nothing below about 11 km/h.
- **Rollover:** tipping about the outer tyres: sideways force turns the car over, weight pulls it back; then ballistic flight under 9.81 m/s2.

## Where it is not real, on purpose
It is not a full simulator, and "99.9% real" is not achievable in a browser game driven by arrow keys.
- One tyre per axle, no tyre temperature or wear, no suspension geometry.
- Keyboard help: steering lock limited to what the tyres can use, counter-steer assistance, stability control, and a drift controller while Space is held.
- A real low sports car does not roll over from steering alone on flat road. Here the air "lifts" it above about 210 km/h, so that rollover can happen.
- Rival cars follow the racing line; they use the same corner speeds and take real impulses, but not the tyre model.
- Car figures are estimates for the class of car each one looks like, not measurements.

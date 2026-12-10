# Sculta Racer

A browser 3D racing game (3 laps vs 3 AI cars). The car model is generated with
[Sculta](https://github.com/wrong-nebula/sculta) (`car.sculta` → `assets/car.glb`) and rendered with three.js (vendored in `vendor/`, no build step).

**Controls:** Arrows / WASD drive, **Space = drift**, **Shift = nitro**, M mute, Enter/R restart. On phones (landscape): on-screen buttons, plus **🎮 Tilt** to steer with the gyroscope.

**Rebuild the car:** `npx -y sculta-3d eval --strict --scene --out assets/car.glb < car.sculta`

**Run locally:** `python3 -m http.server` then open http://localhost:8000

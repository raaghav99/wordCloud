# Sculta Racer

A browser 3D racing game (3 laps vs 3 AI cars, 3 tracks). The car is modelled with
[Sculta](https://github.com/wrong-nebula/sculta) (`car.sculta` → `assets/car.glb`) and rendered with three.js (vendored in `vendor/`, no build step). Plain website, no install.

**Controls:** Arrows / WASD drive, **Space = drift**, **Shift = nitro**, M mute. Manual gearbox: Q / E shift (downshift at too high a speed = money shift: rear lock-up + engine damage for the rest of the race). After a race: Enter / tap = next track, R = retry.
On phones (landscape): on-screen buttons, **🎮 Tilt** to steer with the gyroscope, **⚡ Auto** to accelerate automatically.

**Tracks** (☀️/🌅/🌃 buttons at the top, or keys 1/2/3, or `?track=1..3`): Green Valley, Desert Dusk, Neon Night (rain + headlights). Race end: Enter / tap = next track, R = retry.
Best lap, best race and a ghost car of your best lap are saved in the browser (localStorage).

**Rebuild the car:** `npx -y sculta-3d eval --strict --scene --out assets/car.glb < car.sculta`

**Run locally:** `python3 -m http.server` then open http://localhost:8000

## Tests

`npm test` runs the Playwright regression suite in `tests/` (about 1 minute). `.githooks/pre-push` runs it before every push (`git config core.hooksPath .githooks`).

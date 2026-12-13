# Sculta Racer

A browser 3D racing game (3 laps vs 3 AI cars; Green Valley for now). The car body is an AI-made model (textured, ~27k triangles) with real spinning
wheels built in [Sculta](https://github.com/wrong-nebula/sculta); everything is rendered with three.js (vendored in `vendor/`, no build step). Plain website, no install.

**Controls:** Arrows / WASD drive, **Space = drift**, **Shift = nitro**, M mute. Manual gearbox: Q / E shift (downshift at too high a speed = money shift: rear lock-up + engine damage for the rest of the race). After a race: Enter / tap = next track, R = retry.
On phones (landscape): on-screen buttons, **🎮 Tilt** to steer with the gyroscope, **⚡ Auto** to accelerate automatically.

**Tracks** (☀️/🌅/🌃 buttons at the top, or keys 1/2/3, or `?track=1..3`): Green Valley, Desert Dusk, Neon Night (rain + headlights). Race end: Enter / tap = next track, R = retry.
Best lap and best race are saved in the browser (localStorage).

**Rebuild the car** (`assets/car.glb`): `tools/make-car.py` takes a textured single-mesh car GLB (the body; nose to +z) and the wheels from
`tools/wheels.sculta`, cuts the wheels out of the body, scales / turns it to the game's frame and writes the GLB. See `tools/README.md`.
`car.sculta` is the earlier all-procedural car, kept for reference.

**Run locally:** `python3 -m http.server` then open http://localhost:8000

## Tests

`npm test` runs the Playwright regression suite in `tests/` (about 1 minute). `.githooks/pre-push` runs it before every push (`git config core.hooksPath .githooks`).

## Credits

- Trees: [Nature Kit](https://opengameart.org/content/nature-kit) by Kenney (www.kenney.nl), CC0 (public domain); 8 models in `assets/valley/trees/`.
- The car body, the sky / mountain / grass / road pictures and the menu art were made with AI tools; see `tools/README.md` for the car.

# What the game needs from an AI-generated 3D model (for your Colab script)

Give this whole file to the AI that writes your script. Numbers are what the game pipeline
(`tools/prepare-body.py`, `tools/make-car.py`) expects; the reduction to phone size happens here, not in Colab.

## 1. Cars (the important ones)
| Setting | Value |
|---|---|
| Output file | `.glb` (binary glTF), one mesh, one material, embedded texture. Draco is fine (we decode it). |
| Triangles | 100k - 250k from the generator is fine. We re-decimate to ~28k (do NOT decimate hard in Colab; it ruins the texture mapping). |
| Texture | 2048 x 2048 (PNG or WebP). Albedo/base-colour only. |
| Orientation | Y up, nose pointing +Z (or any axis, but tell us which), car upright, wheels on the ground. |
| Scale | Any (we normalise to 4.9 m long). Car centred, symmetric left/right. |
| Shape | Clean side profile, round wheels with visible arches, no spoiler floating away, no separate ground plane / shadow / background blob. |
| Wheels | Keep the 4 wheels in the model (we cut them out and add spinning ones). Same size front/back looks best. |

**Paint rules (so the game can recolour the car):**
- Main body paint: one flat, **bright saturated red** (like #D91414). Matte look, no baked reflections, no baked shadows, no glow.
  Dark maroon / black paint cannot be recoloured cleanly.
- Optional: white racing stripes, blue lower sills (the game maps them to the livery / accent colours).
- Everything else (glass, tyres, grille, lights) dark grey / black.
- "Albedo only": the texture must NOT contain lighting. Ask the generator for unlit / flat-shaded texture if it has that switch.

**Input image (the picture you feed the generator):**
- One car, whole car in frame, 3/4 front view (or pure side view), plain white or light-grey background.
- 1024 x 1024 or bigger, even soft light, no strong shadows, no reflections of the sky on the paint.
- Car and wheels sharp; no motion blur; no people; no text.

## 2. Trees / small props
| Setting | Value |
|---|---|
| Triangles | trees < 600, small props (cones, tyre stack, flag) < 500 |
| Texture | none, or 256 x 256; vertex colours are fine |
| Origin | at the bottom centre of the model, Y up, 1 unit = 1 metre |
| Licence | CC0 or CC-BY only |

## 3. Grandstand / buildings
Triangles < 3000, texture <= 1024, origin at the front-bottom centre, front facing +Z, about 50 m long.
(The game already makes grandstands and a pit building itself, so you only need this for something special.)

## 4. People (spectators)
Triangles < 300 each, no texture (flat colours). The game already has simple fans; only replace them if the new ones are clearly better.

## 5. Generator settings to start with
(Values below are typical defaults from memory, not checked against the current versions: keep the generator's own defaults if one of these names does not exist.)

```python
CONFIG = {
  "output": "glb",
  "texture_size": 2048,          # px, square
  "target_faces": 200_000,       # leave high; we decimate later
  "remove_background": True,     # input must be a single object on plain background
  "seed": 1,                     # change it to get another variant
  # TRELLIS-style:  sparse_structure steps ~12, cfg ~7.5 ; slat steps ~12, cfg ~3 ; simplify ~0.95 ; texture_size 2048
  # Hunyuan3D-2:    octree_resolution 256-384, steps ~30, guidance ~5.5, then its texture-paint stage at 2048
  # TripoSR:        marching-cubes resolution 256-320 (geometry only; add texture separately)
}
```

Always save: the `.glb`, the input image, and the seed. Name files `car-<name>.glb`.

## 6. Check before sending
1. Open the GLB in https://gltf-viewer.donmccurdy.com : car upright, nose direction known, texture visible.
2. Paint is bright red and flat (no baked shine).
3. File is under ~25 MB (upload limit) and the licence of the generator allows game use.

Then send the file; we run `tools/prepare-body.py` + `tools/make-car.py` and add it to the `CARS` list in `game.js`.

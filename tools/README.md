# Car build tools

`assets/car.glb` is made by `make-car.py` from two inputs:

1. **The body**: a textured GLB of a race car, one mesh, nose pointing to +z, up = y. It can be the full-detail model (190k triangles):
   `prepare-body.py` makes a light copy (about 28k triangles) that keeps the smooth look (see below). Its paint is in the texture: red paint,
   blue sills, white stripes. The game's livery shader recolours those three.
2. **The wheels**: `wheels.sculta` (tyres `w1..w4`, 10-spoke rims `r1..r4`, brake discs `d1..d4`).

```sh
pip install numpy scipy pillow fast-simplification xatlas
python3 tools/prepare-body.py --src car-heavy.glb --out car-body.glb --tris 28000 --tex 1536
npx -y sculta-3d eval --strict --scene --out /tmp/wheels.glb < tools/wheels.sculta
python3 tools/make-car.py --body car-body.glb --wheels /tmp/wheels.glb --out assets/car.glb
```

**Why `prepare-body.py` and not a normal "simplify" tool:** reducing a textured mesh with its UV seams locked leaves cracked-looking
surfaces. `prepare-body.py` cuts the fused wheels out, reduces the shape with quadric edge collapse, makes a new texture layout, and re-paints
the texture from the original by nearest-surface lookup (normals too). The result looks like the original at a seventh of the triangles.

`BODY` at the top of `make-car.py` holds the numbers measured on that body (wheel centres, tyre radius, ground height, scale). For a different
body, measure them again (an orthographic side view with circles drawn over it works well) and change them. `make-car.py` turns and scales
the body to the game's frame and puts the real wheels in; the game spins and steers `w*`, `r*`, `d*`.

**Size budget:** the whole site is bundled into the Cloudflare Worker. Cloudflare only checks the *uncompressed* size (64 MiB on every plan;
the old 3 MB compressed limit on the free plan was removed in September 2026). `npm run deploy` (`server/build-static.mjs`) prints the size,
warns above 24 MiB (a big bundle slows the Worker's start) and stops above 60 MiB. Today the bundle is about 5.4 MiB. `assets/car.glb` is about
1.1 MB; keep cars under about 1.4 MB each so the game stays quick to load on mobile data.


## Cars made of single-colour parts (no texture)
`make-car-parts.py --src decoded.glb --out assets/car-x.glb --nose=-z` : paint mesh -> `body`, everything else merged with vertex colours, wheels split into `w/r/d1..4`, hidden inner layers removed, triangles turned to face outward, normals smoothed. Add the car to `CARS` in `game.js` with `cal: { flat: 1 }`.

# Car build tools

`assets/car.glb` is made by `make-car.py` from two inputs:

1. **The body**: a textured GLB of a race car, one mesh, nose pointing to +z, up = y, about 37k triangles (made with an image-to-3D
   tool, then reduced). Its paint is in the texture: red paint, blue sills, white stripes. The game's livery shader recolours those three.
2. **The wheels**: `wheels.sculta` (tyres `w1..w4`, 10-spoke rims `r1..r4`, brake discs `d1..d4`).

```sh
npx -y sculta-3d eval --strict --scene --out /tmp/wheels.glb < tools/wheels.sculta
python3 tools/make-car.py --body car-body.glb --wheels /tmp/wheels.glb --out assets/car.glb   # needs numpy and pillow
```

`BODY` at the top of `make-car.py` holds the numbers measured on that body (wheel centres, tyre radius, ground height, scale). For a different
body, measure them again (an orthographic side view with circles drawn over it works well) and change them. The script cuts the fused wheels out
of the body with a cylinder around each axle (`cut_r`, `cut_x`) and puts the real wheels in; the game spins and steers `w*`, `r*`, `d*`.

**Size budget:** the whole site is bundled into the Cloudflare Worker, which may be 3 MB compressed on the free plan. `npm run deploy`
(`server/build-static.mjs`) prints the size and stops above 2.95 MB. `assets/car.glb` is about 1.2 MB; keep it under 1.4 MB.

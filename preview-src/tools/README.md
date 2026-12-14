# preview-src/tools: how some preview assets were made

None of this runs in the game or in the tests. Run it from any scratch folder (`npm i meshoptimizer @gltf-transform/core @gltf-transform/extensions`, MIT licences).

## Light car bodies (`assets/car-lod.bin`, `assets/car-muscle-lod.bin`, preview 15)
Rival cars further than 65 m from the camera draw a light body (~4k triangles instead of ~28k). It is vertex-coloured, because the car's UV seams
stop the simplifier (with UVs kept it could not go below ~17k; allowing it to cross seams smeared the texture).

1. `node car-tex.mjs assets/car.glb car-tex.webp` — writes the body's base-colour texture.
2. Decode it to raw RGB (Python + Pillow): `[4-byte width][4-byte height][rgb bytes]`:
   `python3 -c "from PIL import Image; im=Image.open('car-tex.webp').convert('RGB'); open('car-tex.raw','wb').write(im.size[0].to_bytes(4,'little')+im.size[1].to_bytes(4,'little')+im.tobytes())"`
3. `node car-lod.mjs assets/car.glb car-tex.raw assets/car-lod.bin 4000 0.02 2` — arguments: target triangles, max shape error (fraction of the car's size),
   colour weight (higher keeps colour edges such as stripes). It welds the body by position, bakes the texture's colour into every vertex (linear light,
   area-weighted), simplifies with `simplifyWithAttributes` and writes `[magic 'CLD2', verts, indices] + float32 positions + uint16 colours (4-wide) + indices`.

The game (`loadLodBody` in game.js) computes the normals and gives it a copy of the car's body material without textures, running the same livery shader
on the vertex colours (`liveryMaterial(..., 'color_fragment', sharedUniforms)`).

## Sky HDRI at half size (`assets/sky/day.hdr`, preview 13)
`python3 hdr_half.py day.hdr day-half.hdr` — decodes a Radiance RLE .hdr, averages 2×2 pixels in linear light and writes it back as RLE (1024×512, 1.4 MB → 512×256, 375 KB).
It only lights the reflections at 15 %, so the smaller file looks the same.

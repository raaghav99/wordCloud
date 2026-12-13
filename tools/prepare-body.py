#!/usr/bin/env python3
"""Makes a LIGHT copy of a heavy textured car GLB that keeps the smooth look of the original.

Decimating a textured mesh with its UV seams locked (what most tools do) leaves cracked-looking surfaces. Here instead:
  1. the fused wheels are cut out (they are replaced by tools/wheels.sculta),
  2. the mesh is welded by position and reduced with quadric edge collapse (shape first, texture ignored),
  3. a fresh texture layout is made (xatlas),
  4. the texture is re-painted from the ORIGINAL by nearest-surface lookup (so colours, stripes and shading carry over),
  5. normals are copied from the nearest original surface point (smooth shading).

  python3 tools/prepare-body.py --spec tools/cars/racer.json --src car-heavy.glb --out car-body.glb --tris 28000 --tex 1536
  python3 tools/make-car.py --spec tools/cars/racer.json --body car-body.glb --out assets/car.glb

Needs numpy, scipy, pillow, fast-simplification, xatlas (pip install).
"""
import argparse, importlib.util, json, os, struct, io
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
import fast_simplification, xatlas

spec = importlib.util.spec_from_file_location('makecar', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-car.py'))
mc = importlib.util.module_from_spec(spec); spec.loader.exec_module(mc)

def write_glb(path, P, N, UV, F, img):
    o = mc.Out(); png = io.BytesIO(); img.save(png, 'PNG', optimize=True)
    pa = o.accessor(o.view(P.astype(np.float32).tobytes(), 34962), 5126, len(P), 'VEC3', (P.min(0), P.max(0)))
    na = o.accessor(o.view(N.astype(np.float32).tobytes(), 34962), 5126, len(P), 'VEC3')
    ua = o.accessor(o.view(UV.astype(np.float32).tobytes(), 34962), 5126, len(P), 'VEC2')
    ia = o.accessor(o.view(F.astype(np.uint32).reshape(-1).tobytes(), 34963), 5125, F.size, 'SCALAR'); iv = o.view(png.getvalue())
    j = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': 'body', 'mesh': 0}],
         'meshes': [{'primitives': [{'attributes': {'POSITION': pa, 'NORMAL': na, 'TEXCOORD_0': ua}, 'indices': ia, 'material': 0}]}],
         'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}}}], 'textures': [{'source': 0}], 'images': [{'mimeType': 'image/png', 'bufferView': iv}],
         'accessors': o.acc, 'bufferViews': o.bv, 'buffers': [{'byteLength': len(o.buf)}]}
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); bn = bytes(o.buf) + b'\0' * (-len(o.buf) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(bn)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bn), 0x004E4942) + bn)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--src', required=True); ap.add_argument('--out', required=True); ap.add_argument('--spec', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cars', 'racer.json'))
    ap.add_argument('--tris', type=int, default=28000); ap.add_argument('--tex', type=int, default=1536); ap.add_argument('--samples', type=int, default=3_000_000); ap.add_argument('--agg', type=int, default=5); ap.add_argument('--smooth', type=float, default=0.65, help='share of the smooth geometric normals (0 = copy the original normals, which keeps the AI mesh noise)')
    a = ap.parse_args(); rng = np.random.default_rng(1); mc.load_spec(a.spec)
    P, N, UV, F, img = mc.body_mesh(a.src); print('source:', len(F), 'triangles'); F = mc.cut_wheels(P, F); P, N, UV, F = mc.compact(P, N, UV, F); print('without the fused wheels:', len(F))
    tex = np.asarray(img.convert('RGB')); H, W = tex.shape[:2]
    # 2. weld by position, decimate
    q = np.round(P / 1e-6).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    V = P[first]; Fw = inv[F]; Fw = Fw[(Fw[:, 0] != Fw[:, 1]) & (Fw[:, 1] != Fw[:, 2]) & (Fw[:, 0] != Fw[:, 2])]
    V2, F2 = fast_simplification.simplify(V.astype(np.float32), Fw.astype(np.int32), target_reduction=1 - a.tris / len(Fw), agg=a.agg)
    print('decimated:', len(F2), 'triangles,', len(V2), 'welded vertices')
    # 3. new texture layout
    at = xatlas.Atlas(); at.add_mesh(V2.astype(np.float32), F2.astype(np.uint32)); po = xatlas.PackOptions(); po.resolution = a.tex; po.padding = 4; po.bilinear = True; po.texels_per_unit = 0
    at.generate(pack_options=po); vmap, idx, uv = at[0]; V3 = V2[vmap].astype(np.float64); UV3 = uv.astype(np.float64); F3 = idx.reshape(-1, 3).astype(np.int64)
    print('after the new layout:', len(V3), 'vertices (seams split)')
    # 4. dense sample of the original surface: position, normal, colour
    t0 = P[F[:, 0]]; t1 = P[F[:, 1]]; t2 = P[F[:, 2]]; area = np.linalg.norm(np.cross(t1 - t0, t2 - t0), axis=1) / 2
    fi = rng.choice(len(F), a.samples, p=area / area.sum()); u = rng.random(a.samples); v = rng.random(a.samples); fl = u + v > 1; u[fl] = 1 - u[fl]; v[fl] = 1 - v[fl]; w = 1 - u - v
    bar = lambda X: w[:, None] * X[F[fi, 0]] + u[:, None] * X[F[fi, 1]] + v[:, None] * X[F[fi, 2]]
    sp = bar(P); sn = bar(N.astype(np.float64)); suv = bar(UV.astype(np.float64))
    px = np.clip(suv[:, 0] * (W - 1), 0, W - 1); py = np.clip(suv[:, 1] * (H - 1), 0, H - 1); x0 = np.floor(px).astype(int); y0 = np.floor(py).astype(int); x1 = np.minimum(x0 + 1, W - 1); y1 = np.minimum(y0 + 1, H - 1); fx = (px - x0)[:, None]; fy = (py - y0)[:, None]
    sc = ((tex[y0, x0] * (1 - fx) + tex[y0, x1] * fx) * (1 - fy) + (tex[y1, x0] * (1 - fx) + tex[y1, x1] * fx) * fy).astype(np.uint8)
    tree = cKDTree(sp); print('sampled', a.samples, 'points of the original surface')
    # 5. rasterise the new triangles into the new atlas and paint each texel from the nearest original point
    S = a.tex; pos = np.zeros((S, S, 3), np.float64); mask = np.zeros((S, S), bool)
    for f in F3:
        tri = UV3[f] * S; mn = np.maximum(np.floor(tri.min(0)).astype(int) - 1, 0); mx = np.minimum(np.ceil(tri.max(0)).astype(int) + 1, S - 1)
        xs, ys = np.meshgrid(np.arange(mn[0], mx[0] + 1), np.arange(mn[1], mx[1] + 1)); pts = np.stack([xs.ravel() + 0.5, ys.ravel() + 0.5], 1)
        a0, b0, c0 = tri; den = (b0[1] - c0[1]) * (a0[0] - c0[0]) + (c0[0] - b0[0]) * (a0[1] - c0[1])
        if abs(den) < 1e-12: continue
        l1 = ((b0[1] - c0[1]) * (pts[:, 0] - c0[0]) + (c0[0] - b0[0]) * (pts[:, 1] - c0[1])) / den; l2 = ((c0[1] - a0[1]) * (pts[:, 0] - c0[0]) + (a0[0] - c0[0]) * (pts[:, 1] - c0[1])) / den; l3 = 1 - l1 - l2
        ok = (l1 >= -0.02) & (l2 >= -0.02) & (l3 >= -0.02)
        if not ok.any(): continue
        X = np.clip(pts[ok, 0].astype(int), 0, S - 1); Y = np.clip(pts[ok, 1].astype(int), 0, S - 1); pos[Y, X] = l1[ok, None] * V3[f[0]] + l2[ok, None] * V3[f[1]] + l3[ok, None] * V3[f[2]]; mask[Y, X] = True
    _, nn = tree.query(pos[mask], workers=-1); out = np.zeros((S, S, 3), np.uint8); out[mask] = sc[nn]
    _, (iy, ix) = distance_transform_edt(~mask, return_indices=True); near = (distance_transform_edt(~mask) < 6) & ~mask; out[near] = out[iy[near], ix[near]]   # pad the islands (no dark edges when smoothed)
    print('painted', int(mask.sum()), 'texels')
    # 6. normals from the nearest original surface point
    _, vn = tree.query(V3, workers=-1); N3 = sn[vn]; N3 /= np.maximum(np.linalg.norm(N3, axis=1, keepdims=True), 1e-9)
    # the AI mesh is slightly noisy (wavy panels): blend in the smooth normals of the decimated shape itself (area weighted, per welded vertex)
    fn = np.cross(V2[F2[:, 1]] - V2[F2[:, 0]], V2[F2[:, 2]] - V2[F2[:, 0]]).astype(np.float64); gn = np.zeros((len(V2), 3))
    for k in range(3): np.add.at(gn, F2[:, k], fn)
    gn /= np.maximum(np.linalg.norm(gn, axis=1, keepdims=True), 1e-12); gn = gn[vmap]
    gn *= np.where((gn * N3).sum(1) < 0, -1.0, 1.0)[:, None]   # same side as the original normal
    N3 = a.smooth * gn + (1 - a.smooth) * N3; N3 /= np.maximum(np.linalg.norm(N3, axis=1, keepdims=True), 1e-9)
    write_glb(a.out, V3, N3, UV3, F3, Image.fromarray(out)); print('wrote', a.out, os.path.getsize(a.out) // 1024, 'KB')

if __name__ == '__main__': main()

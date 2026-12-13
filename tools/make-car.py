#!/usr/bin/env python3
"""Builds assets/car.glb for the game: the textured body of an AI-made race car + the procedural wheels of tools/wheels.sculta.

  python3 tools/make-car.py --spec tools/cars/racer.json --body car-body.glb --out assets/car.glb

  --spec   : the numbers of this car (tools/cars/<car>.json): where its wheels are on the body, its scale, the wheel sizes

  car-body.glb : any single-mesh textured GLB of a car (here: made with hitem3d, reduced to ~37k triangles). Its nose must point
                 to +z, the lateral axis is x, up is y (checked by the numbers in BODY below).
  wheels       : built from tools/wheels.sculta (a template: the numbers come from the spec) with npx sculta-3d; nodes w1..w4, r1..r4, d1..d4
  The fused wheels of the body are cut out (a cylinder around each axle) and replaced by the real, spinning wheels.
Needs: numpy, scipy (not used here), pillow with WebP.
"""
import argparse, io, json, os, struct, subprocess, sys, tempfile
import numpy as np
from PIL import Image

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

# --- measured on the AI body (model units; the car is 1.0 long) ---
BODY = dict(front_z=0.278, rear_z=-0.318, hub_y=-0.048, cut_r=0.0865, cut_x=0.125, ground_y=-0.128, scale=4.68)   # defaults = tools/cars/racer.json; load_spec() replaces them
HERE = os.path.dirname(os.path.abspath(__file__))

def load_spec(path):
    spec = json.load(open(path)); BODY.update({k: spec[k] for k in ('front_z', 'rear_z', 'hub_y', 'cut_r', 'cut_x', 'ground_y', 'scale')}); return spec

def build_wheels(spec, out):   # fills the numbers into tools/wheels.sculta and runs Sculta
    w = spec['wheel']; R, W = w['radius'], w['width']
    tok = {'@HB@': w['half_base'], '@TR@': w['track'], '@R@': R, '@W@': W, '@RR@': round(R * 0.73, 3), '@RI@': round(R * 0.57, 3), '@RW@': round(W + 0.03, 3), '@HW@': round(W + 0.05, 3), '@SP@': round(R * 1.35, 3), '@DW@': round(max(0.2, W - 0.12), 3)}
    text = open(os.path.join(HERE, 'wheels.sculta')).read()
    for k, v in tok.items(): text = text.replace(k, str(v))
    subprocess.run(['npx', '-y', 'sculta-3d', 'eval', '--strict', '--scene', '--out', out], input=text.encode(), check=True, capture_output=True)

def read_glb(path):
    d = open(path, 'rb').read(); off = 12; j = b = None
    while off < len(d):
        l, t = struct.unpack('<II', d[off:off + 8]); c = d[off + 8:off + 8 + l]
        if t == 0x4E4F534A: j = json.loads(c)
        elif t == 0x004E4942: b = c
        off += 8 + l
    return j, b

def accessor(j, b, i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; n = NC[a['type']]; dt = np.dtype(CT[a['componentType']])
    stride = bv.get('byteStride') or n * dt.itemsize; start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    arr = np.ndarray((a['count'], n), dtype=dt, buffer=b, offset=start, strides=(stride, dt.itemsize)).copy()
    return arr[:, 0] if n == 1 else arr

def node_matrix(n):
    from math import sqrt
    t = np.array(n.get('translation', [0, 0, 0]), float); s = np.array(n.get('scale', [1, 1, 1]), float); q = n.get('rotation', [0, 0, 0, 1])
    x, y, z, w = q
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    return R * s, t

def body_mesh(path):
    j, b = read_glb(path); p = j['meshes'][0]['primitives'][0]; at = p['attributes']
    P = accessor(j, b, at['POSITION']).astype(np.float64); N = accessor(j, b, at['NORMAL']).astype(np.float32)
    UV = accessor(j, b, at['TEXCOORD_0']).astype(np.float32); F = accessor(j, b, p['indices']).astype(np.int64).reshape(-1, 3)
    tex = j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
    t = j['textures'][tex]; src = t.get('source', (t.get('extensions') or {}).get('EXT_texture_webp', {}).get('source'))
    bv = j['bufferViews'][j['images'][src]['bufferView']]; img = Image.open(io.BytesIO(b[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB')
    return P, N, UV, F, img

def cut_wheels(P, F):
    c = P[F].mean(1); keep = np.ones(len(F), bool)
    for zc in (BODY['front_z'], BODY['rear_z']):
        r = np.hypot(c[:, 2] - zc, c[:, 1] - BODY['hub_y']); keep &= ~((r < BODY['cut_r']) & (np.abs(c[:, 0]) > BODY['cut_x']))
    return F[keep]

def compact(P, N, UV, F):
    used = np.unique(F); remap = -np.ones(len(P), np.int64); remap[used] = np.arange(len(used))
    return P[used], N[used], UV[used], remap[F]

def to_game(P, N):   # model: nose +z, lateral x, up y  ->  game: nose +x, up y, lateral z
    s = BODY['scale']
    G = np.stack([(P[:, 2] + (BODY['front_z'] + BODY['rear_z']) / -2) * s, (P[:, 1] - BODY['ground_y']) * s, -P[:, 0] * s], 1)
    return G, np.stack([N[:, 2], N[:, 1], -N[:, 0]], 1)

class Out:
    def __init__(self): self.buf = bytearray(); self.bv = []; self.acc = []
    def view(self, data, target=None, stride=None):
        while len(self.buf) % 4: self.buf.append(0)
        d = {'buffer': 0, 'byteOffset': len(self.buf), 'byteLength': len(data)}
        if target: d['target'] = target
        if stride: d['byteStride'] = stride
        self.buf += data; self.bv.append(d); return len(self.bv) - 1
    def accessor(self, view, ctype, count, typ, minmax=None, normalized=False):
        a = {'bufferView': view, 'componentType': ctype, 'count': int(count), 'type': typ}
        if normalized: a['normalized'] = True
        if minmax: a['min'], a['max'] = [float(v) for v in minmax[0]], [float(v) for v in minmax[1]]
        self.acc.append(a); return len(self.acc) - 1

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--body', required=True); ap.add_argument('--spec', default=os.path.join(HERE, 'cars', 'racer.json')); ap.add_argument('--wheels', help='a wheels GLB (default: built from the spec)'); ap.add_argument('--out', required=True)
    ap.add_argument('--tex', type=int, default=1536); ap.add_argument('--quality', type=int, default=78); a = ap.parse_args()
    spec = load_spec(a.spec); wheels = a.wheels or os.path.join(tempfile.mkdtemp(), 'wheels.glb')
    if not a.wheels: build_wheels(spec, wheels)
    P, N, UV, F, img = body_mesh(a.body); n0 = len(F); F = cut_wheels(P, F); P, N, UV, F = compact(P, N, UV, F)
    G, GN = to_game(P, N); print(f'body: {n0} -> {len(F)} triangles ({len(G)} vertices), size {np.ptp(G, 0).round(2)}, min y {G[:, 1].min():.3f}')
    o = Out(); nodes = []; meshes = []; materials = []
    # body: float positions, int8 normals, uint16 uvs (compact)
    nrm = np.clip(np.round(GN / np.maximum(np.linalg.norm(GN, axis=1, keepdims=True), 1e-9) * 127), -127, 127).astype(np.int8); nrm = np.concatenate([nrm, np.zeros((len(nrm), 1), np.int8)], 1)
    uv = np.clip(np.round(UV * 65535), 0, 65535).astype(np.uint16)
    pa = o.accessor(o.view(G.astype(np.float32).tobytes(), 34962), 5126, len(G), 'VEC3', (G.min(0), G.max(0)))
    na = o.accessor(o.view(nrm.tobytes(), 34962, 4), 5120, len(G), 'VEC3', normalized=True)
    ua = o.accessor(o.view(uv.tobytes(), 34962), 5123, len(G), 'VEC2', normalized=True)
    ia = o.accessor(o.view(F.astype(np.uint16 if len(G) < 65536 else np.uint32).reshape(-1).tobytes(), 34963), 5123 if len(G) < 65536 else 5125, F.size, 'SCALAR')
    meshes.append({'primitives': [{'attributes': {'POSITION': pa, 'NORMAL': na, 'TEXCOORD_0': ua}, 'indices': ia, 'material': 0}]}); nodes.append({'name': 'body', 'mesh': 0})
    # texture: smaller, WebP
    s = a.tex; im = img.resize((s, s), Image.LANCZOS) if img.size[0] != s else img; bio = io.BytesIO(); im.save(bio, 'WEBP', quality=a.quality, method=6)
    iv = o.view(bio.getvalue()); print(f'texture {s}x{s} WebP: {len(bio.getvalue()) // 1024} KB')
    materials.append({'name': 'body', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.35, 'roughnessFactor': 0.42}, 'doubleSided': True})
    # wheels from the Sculta file: bake each node's transform into its own mesh
    wj, wb = read_glb(wheels); mat_map = {}
    for n in wj['nodes']:
        if 'mesh' not in n: continue
        M, T = node_matrix(n); pr = wj['meshes'][n['mesh']]['primitives'][0]; at = pr['attributes']
        wp = accessor(wj, wb, at['POSITION']).astype(np.float64) @ M.T + T; wn = accessor(wj, wb, at['NORMAL']).astype(np.float64) @ np.linalg.inv(M).T
        wn /= np.maximum(np.linalg.norm(wn, axis=1, keepdims=True), 1e-9); wi = accessor(wj, wb, pr['indices']).astype(np.uint16)
        mi = pr['material']
        if mi not in mat_map: m = dict(wj['materials'][mi]); mat_map[mi] = len(materials); materials.append(m)
        pa = o.accessor(o.view(wp.astype(np.float32).tobytes(), 34962), 5126, len(wp), 'VEC3', (wp.min(0), wp.max(0)))
        na = o.accessor(o.view(wn.astype(np.float32).tobytes(), 34962), 5126, len(wp), 'VEC3')
        ia = o.accessor(o.view(wi.tobytes(), 34963), 5123, len(wi), 'SCALAR')
        meshes.append({'primitives': [{'attributes': {'POSITION': pa, 'NORMAL': na}, 'indices': ia, 'material': mat_map[mi]}]}); nodes.append({'name': n['name'], 'mesh': len(meshes) - 1})
    j = {'asset': {'version': '2.0', 'generator': 'tools/make-car.py'}, 'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'],
         'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': materials, 'accessors': o.acc, 'bufferViews': o.bv,
         'buffers': [{'byteLength': len(o.buf)}], 'images': [{'mimeType': 'image/webp', 'bufferView': iv}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
         'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': 0}}}]}
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); bn = bytes(o.buf) + b'\0' * (-len(o.buf) % 4)
    glb = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(bn)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bn), 0x004E4942) + bn
    open(a.out, 'wb').write(glb); print(f'wrote {a.out}: {len(glb) // 1024} KB, {len(nodes)} parts')

if __name__ == '__main__': main()

# python -I write.py <car>: the parts + four wheels -> out/<car>.glb, on the same place and size as the old car file
import sys, json, struct; sys.path.insert(0, 'D:/Cache/sculta-cars/py'); import numpy as np, wheel
R0 = wheel.R0; name = sys.argv[1]; S = json.load(open(R0 + f'spec/{name}.json')); W = S['wheel']; Z = np.load(R0 + f'out/{name}.npz'); P, F, CN, mat = Z['P'], Z['F'], Z['CN'], Z['mat']
b = open(f'D:/Sculta-Race/wordCloud/preview202/assets/car-{name}.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bb = {x['name']: j['accessors'][j['meshes'][x['mesh']]['primitives'][0]['attributes']['POSITION']] for x in j['nodes']}
o = bb['body']; used = P[np.unique(F)]; lo, hi = used.min(0), used.max(0); sc = (o['max'][0] - o['min'][0]) / (hi[2] - lo[2]); ox = o['min'][0] - lo[2] * sc; oy = -W['ground'] * sc
G = lambda A: np.stack([A[:, 2] * sc + ox, A[:, 1] * sc + oy, -A[:, 0] * sc], 1); D = lambda A: np.stack([A[:, 2], A[:, 1], -A[:, 0]], 1)
print(name, 'scale', round(sc, 3), 'body', np.round(G(used).min(0), 3), np.round(G(used).max(0), 3), 'old', np.round(o['min'], 3), np.round(o['max'], 3))
MAT = {'body': dict(baseColorFactor=S['paint'] + [1], metallicFactor=S.get('metal', .35), roughnessFactor=S.get('rough', .34)), 'glass': dict(baseColorFactor=[.012, .016, .019, 1], metallicFactor=0, roughnessFactor=.04), 'trim': dict(baseColorFactor=[.011, .011, .012, 1], metallicFactor=0, roughnessFactor=.5), 'gloss': dict(baseColorFactor=[.006, .006, .007, 1], metallicFactor=0, roughnessFactor=.16),
       'lens': dict(baseColorFactor=S.get('lens', [.16, .17, .19]) + [1], metallicFactor=.75, roughnessFactor=.12), 'hl1': dict(baseColorFactor=[.9, .92, .95, 1], metallicFactor=0, roughnessFactor=.2), 'tl': dict(baseColorFactor=[.35, .008, .008, 1], metallicFactor=0, roughnessFactor=.14), 'amber': dict(baseColorFactor=[.75, .19, .02, 1], metallicFactor=0, roughnessFactor=.2), 'chrome': dict(baseColorFactor=[.62, .63, .65, 1], metallicFactor=1, roughnessFactor=.16), 'plate': dict(baseColorFactor=[.62, .62, .6, 1], metallicFactor=0, roughnessFactor=.5), 'accent': dict(baseColorFactor=S.get('accent', [.02, .05, .2]) + [1], metallicFactor=.4, roughnessFactor=.3),
       'tire': dict(baseColorFactor=[.0095, .0095, .010, 1], metallicFactor=0, roughnessFactor=.82), 'rim': dict(baseColorFactor=S.get('rim', [.19, .195, .205]) + [1], metallicFactor=.7, roughnessFactor=.42), 'disc': dict(baseColorFactor=[.13, .13, .135, 1], metallicFactor=.9, roughnessFactor=.42)}
EM = {'hl1': [.55, .58, .62], 'tl': [.30, .004, .004]}; TO = {'paint': 'body', 'under': 'trim', 'seal': 'gloss', 'lamp': 'lens', 'led': 'hl1', 'tail': 'tl'}
buf = bytearray(); bv = []; ac = []; nodes = []; meshes = []; mats = []; mi = {}; tot = 0
def view(d, t):
    while len(buf) % 4: buf.append(0)
    bv.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(d), 'target': t}); buf.extend(d); return len(bv) - 1
def geo(V, N, I):
    n8 = np.clip(np.round(N * 127), -127, 127).astype(np.int8); n8 = np.concatenate([n8, np.zeros((len(n8), 1), np.int8)], 1); v = view(V.astype(np.float32).tobytes(), 34962); ac.append({'bufferView': v, 'componentType': 5126, 'count': len(V), 'type': 'VEC3', 'min': [float(x) for x in V.astype(np.float32).min(0)], 'max': [float(x) for x in V.astype(np.float32).max(0)]}); v = view(n8.tobytes(), 34962); bv[v]['byteStride'] = 4; ac.append({'bufferView': v, 'componentType': 5120, 'normalized': True, 'count': len(V), 'type': 'VEC3'})
    big = len(V) > 65535; v = view(I.astype(np.uint32 if big else np.uint16).tobytes(), 34963); ac.append({'bufferView': v, 'componentType': 5125 if big else 5123, 'count': int(I.size), 'type': 'SCALAR'}); return len(ac) - 3
def add(nm, m, V, N, I):
    global tot
    if m not in mi: mi[m] = len(mats); d = {'name': m, 'pbrMetallicRoughness': MAT[m]}; d.update({'emissiveFactor': EM[m]} if m in EM else {}); mats.append(d)
    a = geo(V, N, I); meshes.append({'primitives': [{'attributes': {'POSITION': a, 'NORMAL': a + 1}, 'indices': a + 2, 'material': mi[m]}]}); nodes.append({'name': nm, 'mesh': len(meshes) - 1}); tot += len(I)
to = np.array([TO.get(m, m) for m in mat])
for m in ['body'] + sorted(set(to) - {'body'}):
    s = to == m; V = P[F[s]].reshape(-1, 3); N = CN[s].reshape(-1, 3); K = np.concatenate([np.round(V * 5e4), np.round(N * 60)], 1).astype(np.int64); _, fi, inv = np.unique(K, axis=0, return_index=True, return_inverse=True); add(m, m, G(V[fi]), D(N[fi]), inv.reshape(-1, 3))
R, Wd = W['r'] * sc, W['w'] * sc; parts = wheel.make(name, S.get('style', 'ten'), R, Wd, W.get('rim') and W['rim'] * sc)
for k, (z, sx) in enumerate([(W['front'], -1), (W['front'], 1), (W['rear'], -1), (W['rear'], 1)], 1):   # 1 = front, z > 0
    c = G(np.array([[sx * W['x'], W['y'], z]]))[0]; side = 1 if c[2] > 0 else -1
    for key, m in (('w', 'tire'), ('r', 'rim'), ('d', 'disc')):
        V, N, I = parts[key]; A = lambda q: np.stack([q[:, 0] * side, q[:, 2] * 1.0, q[:, 1] * side], 1)   # axis y -> z (outside), a pure turn on both sides
        V2, N2 = A(V), A(N); det = np.linalg.det(np.array([[side, 0, 0], [0, 0, 1], [0, side, 0]], float)); I2 = I if det > 0 else I[:, ::-1]; add(f'{key}{k}', m, V2 + c, N2, I2)
    if k in (1, 3): print('  wheel', k, 'centre', np.round(c, 3), 'r', round(R, 3), 'old', np.round([(x + y) / 2 for x, y in zip(bb[f'w{k}']['min'], bb[f'w{k}']['max'])], 3), 'r', round((bb[f'w{k}']['max'][1] - bb[f'w{k}']['min'][1]) / 2, 3))
J = {'asset': {'version': '2.0', 'generator': 'Sculta 0.4.7 + tools/cars206'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': mats, 'accessors': ac, 'bufferViews': bv, 'buffers': [{'byteLength': len(buf) + (-len(buf) % 4)}]}
js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); bn = bytes(buf) + b'\0' * (-len(buf) % 4); g = struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bn)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bn), 0x004E4942) + bn
open(R0 + f'out/{name}.glb', 'wb').write(g); print('  wrote', len(g) >> 10, 'KB', tot, 'triangles,', len(nodes), 'parts')

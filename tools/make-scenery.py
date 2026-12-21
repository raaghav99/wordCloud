"""Shrink the downloaded scenery models for the game (preview 201).   python make-scenery.py <folder with the downloads> <out folder>

Writes scn-motel.glb, scn-train.glb, scn-driver.glb and scn-grass.glb: one mesh per material, small textures, no leftovers.
"""
import io, json, os, struct, sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import fast_simplification
from PIL import Image
from glbread import Gltf

SRC, OUT = sys.argv[1], sys.argv[2]


def merge(parts, name_of=lambda m: m['name']):
    by = {}
    for m, v, uv, f in parts:
        k = name_of(m)
        g = by.setdefault(k, dict(mat=m, v=[], uv=[], f=[], n=0))
        g['v'].append(v); g['uv'].append(uv if uv is not None else np.zeros((len(v), 2))); g['f'].append(f + g['n']); g['n'] += len(v)
    return [(g['mat'], np.concatenate(g['v']), np.concatenate(g['uv']), np.concatenate(g['f'])) for g in by.values()]


def tidy(v, uv, f):   # weld identical corners, drop unused vertices
    key = np.round(np.c_[v / (np.ptp(v) + 1e-9) * 1e5, uv * 4096]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    f = inv[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    used, f = np.unique(f, return_inverse=True)
    return v[first][used], uv[first][used], f.reshape(-1, 3)


def decimate(v, uv, f, keep):
    v, uv, f = tidy(v, uv, f)
    if keep >= 1 or len(f) < 80:
        return v, uv, f
    _, _, collapses = fast_simplification.simplify(v.astype(np.float32), f, 1 - keep, return_collapses=True)
    nv, nf, mapping = fast_simplification.replay_simplification(v.astype(np.float32), f, collapses)
    nuv = np.zeros((len(nv), 2)); nuv[mapping] = uv
    return nv.astype(float), nuv, nf.astype(np.int64)


def write(path, meshes, normals=False):
    """meshes: [(name, positions, uv, faces, rgba factor, PIL image or None, alpha mode)]"""
    blob = bytearray(); views, accs, mats, prims, images, textures = [], [], [], [], [], []

    def view(data, target=None):
        while len(blob) % 4:
            blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data), **({'target': target} if target else {})))
        blob.extend(data); return len(views) - 1

    def acc(arr, ctype, atype, target, mm=False):
        a = dict(bufferView=view(arr.tobytes(), target), componentType=ctype, count=len(arr), type=atype)
        if mm:
            a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1

    for name, v, uv, f, factor, img, alpha in meshes:
        pbr = dict(baseColorFactor=[float(x) for x in factor], metallicFactor=0.0, roughnessFactor=0.8)
        at = dict(POSITION=acc(v.astype(np.float32), 5126, 'VEC3', 34962, True))
        if normals:
            n = np.zeros_like(v); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
            _, weld = np.unique(np.round(v, 5), axis=0, return_inverse=True)
            s = np.zeros((weld.max() + 1, 3))
            for c in range(3):
                np.add.at(s, weld[f[:, c]], fn)
            n = s[weld]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
            at['NORMAL'] = acc(n.astype(np.float32), 5126, 'VEC3', 34962)
        if img is not None:
            at['TEXCOORD_0'] = acc(uv.astype(np.float32), 5126, 'VEC2', 34962)
            bio = io.BytesIO()
            if alpha == 'OPAQUE':
                img.convert('RGB').save(bio, 'JPEG', quality=82); mime = 'image/jpeg'
            else:
                img.convert('RGBA').save(bio, 'PNG', optimize=True); mime = 'image/png'
            images.append(dict(bufferView=view(bio.getvalue()), mimeType=mime)); textures.append(dict(source=len(images) - 1))
            pbr['baseColorTexture'] = dict(index=len(textures) - 1)
        ct, dt = (5123, np.uint16) if len(v) < 65536 else (5125, np.uint32)
        idx = acc(f.astype(dt).reshape(-1), ct, 'SCALAR', 34963)
        mats.append(dict(name=name, pbrMetallicRoughness=pbr, doubleSided=True, **({} if alpha == 'OPAQUE' else {'alphaMode': 'MASK', 'alphaCutoff': 0.4})))
        prims.append(dict(attributes=at, indices=idx, material=len(mats) - 1))
    while len(blob) % 4:
        blob.append(0)
    j = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(prims))))],
             nodes=[dict(mesh=i, name=mats[i]['name']) for i in range(len(prims))], meshes=[dict(primitives=[p]) for p in prims],
             materials=mats, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    if images:
        j.update(images=images, textures=textures)
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(os.path.basename(path), 'tris', sum(len(m[3]) for m in meshes), 'KB', os.path.getsize(path) // 1024)


def texture(g, m, size):
    if m['tex'] is None:
        return None
    im = g.image(m['tex']); k = size / max(im.size)
    return im if k >= 1 else im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


# ---- motel: metres, ground at y = 0, house front (the sign) towards +z ----
g = Gltf(os.path.join(SRC, 'motel.glb')); meshes = []
for m, v, uv, f in merge(g.parts()):
    if m['name'] == 'grass3d':
        continue   # its own grass tufts: the game plants its own
    v, uv, f = decimate(v, uv, f, 0.12 if m['name'].endswith('_light') else 1)
    v = (v - [0, -1225.99, 0]) * 0.00165
    meshes.append((m['name'], v, uv, f, m['factor'], texture(g, m, 512 if m['name'] == 'house' else 256), m['alpha']))
write(os.path.join(OUT, 'scn-motel.glb'), meshes)

# ---- train (engine + tender): metres, nose +x, wheels on y = 0, without the model's own rails ----
g = Gltf(os.path.join(SRC, 'train_vapeur.glb')); meshes = []
for m, v, uv, f in merge(g.parts()):
    f = f[v[f][:, :, 1].max(1) > (0.07 if m['name'] == 'METAL_auv' else 0.004)]
    if m['name'] == 'Poutre_auv' or not len(f):
        continue
    keep = 0.12 if m['name'] == 'Rouge_auv' else 0.45 if len(f) > 1500 else 1
    v, uv, f = decimate(v, uv, f, keep)
    meshes.append((m['name'], v * 2.0, uv, f, m['factor'], texture(g, m, 128), 'OPAQUE'))
write(os.path.join(OUT, 'scn-train.glb'), meshes)

# ---- driver: upper body, arms forward to the wheel; hips at the origin, facing +x ----
g = Gltf(os.path.join(SRC, 'race_driver.glb'))
names = {n.get('name', ''): i for i, n in enumerate(g.j['nodes'])}


def turn(a, b):   # rotation taking direction a to direction b
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


pose = {}
for side, sx in (('Left', 1), ('Right', -1)):
    arm = next(i for k, i in names.items() if k.startswith(side + 'Arm'))
    fore = next(i for k, i in names.items() if k.startswith(side + 'ForeArm'))
    hand = g.j['nodes'][fore]['children'][0]
    for joint, child, want in ((arm, fore, (0.15 * sx, -0.55, 0.8)), (fore, hand, (-0.25 * sx, 0.1, 1.0))):
        W = g.node_worlds(pose)
        pose[joint] = turn(W[child][:3, 3] - W[joint][:3, 3], np.array(want, float)) @ pose.get(joint, np.eye(3))
meshes = []
for m, v, uv, f in merge(g.parts(pose)):
    f = f[v[f][:, :, 1].min(1) > 0.93]   # legs are never seen
    if not len(f) or m['name'] in ('Wolf3D_Teeth', 'Wolf3D_Eye'):
        continue
    v, uv, f = tidy(v, uv, f)
    v = (v - [0, 0.98, 0])[:, [2, 1, 0]] * [1, 1, -1]   # facing +z -> facing +x
    meshes.append((m['name'], v, uv, f, m['factor'], texture(g, m, 256), 'OPAQUE'))
write(os.path.join(OUT, 'scn-driver.glb'), meshes, normals=True)

# ---- grass: one tuft of 16 blades from the pack, about 1 m tall, foot at the origin ----
g = Gltf(os.path.join(SRC, 'patch_of_grass', 'scene.gltf'))
blades = [p for p in g.parts() if p[0]['name'] == 'grass'][:16]
rng = np.random.default_rng(3); tuft = []
for k, (m, v, uv, f) in enumerate(blades):
    v, uv, f = tidy(v, uv, f)
    v = (v - [(v[:, 0].min() + v[:, 0].max()) / 2, v[:, 1].min(), (v[:, 2].min() + v[:, 2].max()) / 2]) / 12.7
    r, a = 0.42 * np.sqrt(rng.random()), rng.random() * 6.283
    v = v * [1.6, 0.7 + 0.5 * rng.random(), 1.6] + [r * np.cos(a), 0, r * np.sin(a)]
    tuft.append((m, v, uv, f))
m, v, uv, f = merge(tuft)[0]
write(os.path.join(OUT, 'scn-grass.glb'), [('grass', v, uv, f, m['factor'], texture(g, m, 128), 'OPAQUE')])

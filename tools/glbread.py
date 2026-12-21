"""Minimal glTF / GLB reader: world-space triangles per material, skins applied, spec-gloss materials understood."""
import io, json, os, struct
import numpy as np
from PIL import Image

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Gltf:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        self.dir = os.path.dirname(os.path.abspath(path))
        if raw[:4] == b'glTF':
            n = struct.unpack('<I', raw[12:16])[0]
            self.j = json.loads(raw[20:20 + n])
            self.bin = [raw[20 + n + 8:]]
        else:
            self.j = json.loads(raw)
            self.bin = [open(os.path.join(self.dir, b['uri']), 'rb').read() for b in self.j['buffers']]

    def acc(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]
        dt, nc = CT[a['componentType']], NC[a['type']]
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        size = np.dtype(dt).itemsize * nc; stride = v.get('byteStride') or size
        buf = np.frombuffer(self.bin[v.get('buffer', 0)], np.uint8, stride * (a['count'] - 1) + size, start)
        rows = np.lib.stride_tricks.as_strided(buf, (a['count'], size), (stride, 1))
        out = np.ascontiguousarray(rows).view(dt).reshape(a['count'], nc)
        if a.get('normalized'):
            out = out.astype(np.float32) / np.iinfo(dt).max
        return out

    def image(self, tex_index):
        t = self.j['textures'][tex_index]
        img = self.j['images'][t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))]
        if 'bufferView' in img:
            v = self.j['bufferViews'][img['bufferView']]; o = v.get('byteOffset', 0)
            data = self.bin[v.get('buffer', 0)][o:o + v['byteLength']]
        else:
            data = open(os.path.join(self.dir, img['uri']), 'rb').read()
        return Image.open(io.BytesIO(data))

    def material(self, i):
        m = self.j['materials'][i] if i is not None else {}
        pbr = m.get('pbrMetallicRoughness', {}); sg = m.get('extensions', {}).get('KHR_materials_pbrSpecularGlossiness')
        src = sg or pbr
        tex = src.get('diffuseTexture' if sg else 'baseColorTexture')
        return dict(name=m.get('name', str(i)), factor=src.get('diffuseFactor' if sg else 'baseColorFactor', [1, 1, 1, 1]),
                    tex=None if tex is None else tex['index'], alpha=m.get('alphaMode', 'OPAQUE'))

    def node_worlds(self, pose=None):
        nodes = self.j['nodes']; W = [None] * len(nodes); pose = pose or {}

        def local(k):
            n = nodes[k]
            if 'matrix' in n:
                M = np.array(n['matrix'], float).reshape(4, 4).T
            else:
                x, y, z, w = n.get('rotation', [0, 0, 0, 1])
                R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                              [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                              [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
                M = np.eye(4); M[:3, :3] = R * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0])
            return M

        def walk(k, P):
            W[k] = P @ local(k)
            if k in pose:   # extra rotation given in world axes, about the joint itself
                c = W[k][:3, 3].copy(); T = np.eye(4); T[:3, :3] = pose[k]; T[:3, 3] = c - pose[k] @ c
                W[k] = T @ W[k]
            for ch in nodes[k].get('children', []):
                walk(ch, W[k])
        for r in self.j['scenes'][self.j.get('scene', 0)]['nodes']:
            walk(r, np.eye(4))
        return W

    def parts(self, pose=None):
        """[(material dict, positions Nx3, uv Nx2 or None, faces Mx3)]"""
        W = self.node_worlds(pose); out = []
        for k, n in enumerate(self.j['nodes']):
            if 'mesh' not in n or W[k] is None:
                continue
            for p in self.j['meshes'][n['mesh']]['primitives']:
                if p.get('mode', 4) != 4:
                    continue
                at = p['attributes']
                v = self.acc(at['POSITION']).astype(float); vh = np.c_[v, np.ones(len(v))]
                if 'skin' in n and 'JOINTS_0' in at:
                    s = self.j['skins'][n['skin']]
                    ib = self.acc(s['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
                    JM = np.stack([W[j] @ ib[i] for i, j in enumerate(s['joints'])])
                    jt = self.acc(at['JOINTS_0']).astype(int); wt = self.acc(at['WEIGHTS_0']).astype(float)
                    wt /= np.maximum(wt.sum(1, keepdims=True), 1e-9)
                    M = (JM[jt] * wt[..., None, None]).sum(1)
                    v = np.einsum('nij,nj->ni', M, vh)[:, :3]
                else:
                    v = (vh @ W[k].T)[:, :3]
                uv = self.acc(at['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in at else None
                f = self.acc(p['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in p else np.arange(len(v)).reshape(-1, 3)
                out.append((self.material(p.get('material')), v, uv, f))
        return out

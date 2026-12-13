#!/usr/bin/env python3
"""Turn a car that is made of many single-colour parts (no texture) into a game car.

For models like the three.js "ferrari.glb" (decoded first: `npx @gltf-transform/cli copy in.glb out.glb`):
  body   = the paint (one material named like --paint-material): the game recolours it
  parts  = every other opaque part merged into ONE mesh with vertex colours (interior, chrome, lights...)
  glass  = the transparent parts merged
  w1..w4 tyres, r1..r4 rims (rim + centre + nuts), d1..d4 brake discs: each wheel its own mesh so the game can spin / steer / lose them
Everything is reduced to the triangle budgets below, turned so the nose points +x (game convention) and put on the ground.

usage: make-car-parts.py --src decoded.glb --out car.glb [--nose -z] [--paint Body_Color] [--body 12000 --parts 7000 --glass 1500]
"""
import argparse, importlib.util, json, os, struct, sys
import numpy as np
import fast_simplification

HERE = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location('make_car', os.path.join(HERE, 'make-car.py')); mc = importlib.util.module_from_spec(_s); _s.loader.exec_module(mc)

def mat4(n):
    M, T = mc.node_matrix(n); m = np.eye(4); m[:3, :3] = M; m[:3, 3] = T
    if 'matrix' in n: m = np.array(n['matrix'], float).reshape(4, 4).T
    return m

def collect(j, b):
    """-> list of dict(name, path (names from the root), material name, colour, alpha, P (world), F)"""
    out = []
    def walk(i, parent, path):
        n = j['nodes'][i]; W = parent @ mat4(n); p = path + [n.get('name', str(i))]
        if 'mesh' in n:
            for pr in j['meshes'][n['mesh']]['primitives']:
                at = pr['attributes']; P = mc.accessor(j, b, at['POSITION']).astype(np.float64)
                P = P @ W[:3, :3].T + W[:3, 3]
                N = mc.accessor(j, b, at['NORMAL']).astype(np.float64) @ np.linalg.inv(W[:3, :3]) if 'NORMAL' in at else None   # normals turn with the inverse transpose
                F = mc.accessor(j, b, pr['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in pr else np.arange(len(P)).reshape(-1, 3)
                m = j['materials'][pr['material']]; pbr = m['pbrMetallicRoughness']; col = pbr.get('baseColorFactor', [1, 1, 1, 1])
                if np.linalg.det(W[:3, :3]) < 0: F = F[:, ::-1]
                out.append(dict(name=n.get('name'), path=p, mat=m.get('name', ''), col=col[:3], alpha=col[3], P=P, F=F, N=N))
        for c in n.get('children', []): walk(c, W, p)
    for r in j['scenes'][0]['nodes']: walk(r, np.eye(4), [])
    return out

def weld(P, F, nd=5):
    key = np.round(P, nd); u, inv = np.unique(key, axis=0, return_inverse=True); F2 = inv.reshape(-1)[F.reshape(-1)].reshape(-1, 3)
    keep = (F2[:, 0] != F2[:, 1]) & (F2[:, 1] != F2[:, 2]) & (F2[:, 0] != F2[:, 2]); return u, F2[keep]

def reduce(P, F, target):
    P, F = weld(P, F)
    if len(F) > target: P, F = fast_simplification.simplify(P.astype(np.float32), F.astype(np.int32), target_reduction=1 - target / len(F)); P = P.astype(np.float64); F = F.astype(np.int64)
    return P, F

def visible_faces(pieces, rays=14, seed=3):
    """Keep only the triangles that can be seen from outside the car. Paint models carry inner layers (door panels, hidden skins) a few mm
    behind the outer skin; when the shape is simplified those poke through as dark patches. A triangle stays if any of several rays leaving
    it (along its normal and in a cone around it) escapes without hitting the paint."""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    P = np.concatenate([p['P'] for p in pieces]); N = np.concatenate([p['N'] for p in pieces]); off = np.cumsum([0] + [len(p['P']) for p in pieces])
    F = np.concatenate([p['F'] + o for p, o in zip(pieces, off)]); mesh = trimesh.Trimesh(P, F, process=False); isect = RayMeshIntersector(mesh)
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    vn = N[F].mean(1); fn = np.where(((fn * vn).sum(1) < 0)[:, None], -fn, fn)          # point along the original (outward) normal
    c = P[F].mean(1); rng = np.random.default_rng(seed); keep = np.zeros(len(F), bool)
    for k in range(rays):
        d = fn.copy()
        if k:   # a direction inside a cone (up to ~65 degrees) around the normal
            r = rng.normal(size=fn.shape); r -= (r * fn).sum(1, keepdims=True) * fn; r /= np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-12)
            t = np.tan(np.deg2rad(rng.uniform(15, 65, len(F))))[:, None]; d = fn + r * t; d /= np.linalg.norm(d, axis=1, keepdims=True)
        todo = ~keep; hit = np.zeros(len(F), bool); hit[todo] = isect.intersects_any(c[todo] + fn[todo] * 0.003, d[todo]); keep |= todo & ~hit
    out, start = [], 0
    for p in pieces: out.append(keep[start:start + len(p['F'])]); start += len(p['F'])
    return out

def orient_outward(P, F, blocker, rays=10, seed=5):
    """The simplifier does not keep the triangle direction. Turn each triangle so it faces the open air: if a ray leaving along its normal always hits
    the paint but one leaving the other way escapes, the triangle is the wrong way round."""
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    isect = RayMeshIntersector(blocker); rng = np.random.default_rng(seed)
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); c = P[F].mean(1)
    def escapes(dirn):
        ok = np.zeros(len(F), bool)
        for k in range(rays):
            d = dirn.copy()
            if k:
                r = rng.normal(size=d.shape); r -= (r * dirn).sum(1, keepdims=True) * dirn; r /= np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-12)
                d = dirn + r * np.tan(np.deg2rad(rng.uniform(15, 60, len(F))))[:, None]; d /= np.linalg.norm(d, axis=1, keepdims=True)
            todo = ~ok; hit = np.zeros(len(F), bool); hit[todo] = isect.intersects_any(c[todo] + dirn[todo] * 0.01, d[todo]); ok |= todo & ~hit
        return ok
    out, inn = escapes(fn), escapes(-fn); flip = ~out & inn
    print(f'  orientation: {int(flip.sum())} of {len(F)} triangles were facing inward and were turned'); return np.where(flip[:, None], F[:, ::-1], F)

def smooth_normals(P, F, iters):
    """area-weighted vertex normals, then averaged with the neighbours a few times: the simplified surface is a little crumpled and this calms the shading"""
    N = normals(P, F)
    for _ in range(iters):
        acc = N.copy()
        for i, j in ((0, 1), (1, 2), (2, 0)): np.add.at(acc, F[:, i], N[F[:, j]]); np.add.at(acc, F[:, j], N[F[:, i]])
        N = acc / np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-12)
    return N

def transfer_normals(P0, N0, P):   # the simplified mesh takes the smooth normal of the nearest original vertex (re-computing them from the few big triangles gives blotches)
    from scipy.spatial import cKDTree
    _, i = cKDTree(P0).query(P); N = N0[i]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

def normals(P, F):
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, F[:, k], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

def merge_pieces(pieces, target, per_colour=True):
    """merge several (P, F, colour) pieces: each is reduced in proportion to its size, then concatenated with a colour per vertex"""
    tot = sum(len(p['F']) for p in pieces) or 1; Ps, Fs, Cs, Ns, off = [], [], [], [], 0
    for p in pieces:
        t = max(12, int(target * len(p['F']) / tot)); P, F = reduce(p['P'], p['F'], t)
        Nv = transfer_normals(p['P'], p['N'], P) if p.get('N') is not None else normals(P, F)
        Ns.append(Nv); Ps.append(P); Fs.append(F + off); Cs.append(np.tile(np.array(p['col'] + [p['alpha']], np.float32), (len(P), 1))); off += len(P)
    P = np.concatenate(Ps); F = np.concatenate(Fs); return P, F, np.concatenate(Cs), np.concatenate(Ns)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--src', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--nose', default='-z', help='which model axis the nose points to: +z -z +x -x')
    ap.add_argument('--paint', default='Body_Color'); ap.add_argument('--body', type=int, default=12000); ap.add_argument('--parts', type=int, default=7000); ap.add_argument('--glass', type=int, default=1500)
    ap.add_argument('--tyre', type=int, default=600); ap.add_argument('--rim', type=int, default=900); ap.add_argument('--disc', type=int, default=250)
    ap.add_argument('--smooth', type=int, default=3, help='normal smoothing passes'); ap.add_argument('--no-orient', action='store_true', help='do not re-orient the simplified paint triangles'); ap.add_argument('--mono', action='store_true', help='the car is ONE mesh with ONE material (no colours): rebuild wheels / glass / paint from its geometry (tools/mono_split.py)'); ap.add_argument('--flip', action='store_true', help='with --mono: the nose is at the other end'); ap.add_argument('--belt', type=float, default=0.58, help='with --mono: height (share of the body height) above which the sides become glass'); ap.add_argument('--wheel-pattern', default=r'^wheel_', help='regex for the node names of the wheel groups'); ap.add_argument('--length', type=float, default=0, help='scale the car to this length in metres (0 = keep the units)'); ap.add_argument('--no-cull', action='store_true', help='keep the hidden inner layers of the paint mesh'); ap.add_argument('--drop', default='', help='comma list of node names to leave out (e.g. big interior parts)')
    a = ap.parse_args(); j, b = mc.read_glb(a.src); pieces = collect(j, b)
    if a.mono:
        sys.path.insert(0, HERE); from mono_split import mono_pieces
        pieces = mono_pieces(pieces, -1 if a.flip else 1, a.belt); a.nose = '+x'; a.paint = 'Body_Color'; a.wheel_pattern = r'^wheel_'
    drop = set(filter(None, a.drop.split(',')))
    # --- turn: nose -> +x, up stays +y ---
    sign = -1 if a.nose[0] == '-' else 1; ax = a.nose[1]
    def turn(P):
        n = P[:, 2] * sign if ax == 'z' else P[:, 0] * sign          # along the nose
        l = P[:, 0] if ax == 'z' else P[:, 2]                         # sideways
        return np.stack([n, P[:, 1], (-l * sign) if ax == 'z' else (l * sign)], 1)   # a pure turn about the up axis (never a mirror)
    # wheels: a node path containing wheel_xx
    import re
    wheel_of = lambda p: next((s for s in p['path'] if re.search(a.wheel_pattern, s)), None)
    wheels = {}; body = []; parts = []; glass = []
    for p in pieces:
        if p['name'] in drop or any(s in drop for s in p['path']): continue
        p['P'] = turn(p['P'])
        if p['N'] is not None: p['N'] = turn(p['N'])
        w = wheel_of(p)
        if w: wheels.setdefault(w, []).append(p)
        elif p['mat'].startswith(a.paint): body.append(p)
        elif p['alpha'] < 0.99: glass.append(p)
        else: parts.append(p)
    if a.length:
        kept = [p for p in pieces if p['name'] not in drop and not any(s in drop for s in p['path'])]
        L = np.ptp(np.concatenate([p['P'][:, 0] for p in kept])); k = a.length / L
        for p in pieces: p['P'] = p['P'] * k
        print(f'scaled x{k:.5f}: the car is {L:.2f} units long -> {a.length} m')
    # ground: the lowest wheel point -> y = 0; centre front-to-back on the wheelbase middle
    allw = [q['P'] for ws in wheels.values() for q in ws]; ymin = min(P[:, 1].min() for P in allw)
    xs = sorted([np.mean([q['P'][:, 0].mean() for q in ws]) for ws in wheels.values()]); xmid = (xs[0] + xs[-1]) / 2
    shift = np.array([xmid, ymin, 0.0])
    for p in pieces: p['P'] = p['P'] - shift
    o = mc.Out(); nodes, meshes, materials = [], [], []
    def add_mesh(name, P, F, mat, C=None, N=None):
        N = normals(P, F) if N is None else N
        pa = o.accessor(o.view(P.astype(np.float32).tobytes(), 34962), 5126, len(P), 'VEC3', (P.min(0), P.max(0)))
        na = o.accessor(o.view(N.astype(np.float32).tobytes(), 34962), 5126, len(P), 'VEC3')
        at = {'POSITION': pa, 'NORMAL': na}
        if C is not None: at['COLOR_0'] = o.accessor(o.view(C.astype(np.float32).tobytes(), 34962), 5126, len(P), 'VEC4')
        big = len(P) >= 65536; ia = o.accessor(o.view(F.astype(np.uint32 if big else np.uint16).reshape(-1).tobytes(), 34963), 5125 if big else 5123, F.size, 'SCALAR')
        meshes.append({'primitives': [{'attributes': at, 'indices': ia, 'material': mat}]}); nodes.append({'name': name, 'mesh': len(meshes) - 1})
    materials.append({'name': 'body', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.05, 'roughnessFactor': 0.5}})
    materials.append({'name': 'parts', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.3, 'roughnessFactor': 0.6}})
    materials.append({'name': 'glass', 'alphaMode': 'BLEND', 'pbrMetallicRoughness': {'baseColorFactor': [0.08, 0.11, 0.14, 0.5], 'metallicFactor': 0.1, 'roughnessFactor': 0.08}})
    materials.append({'name': 'tyre', 'pbrMetallicRoughness': {'baseColorFactor': [0.03, 0.03, 0.03, 1], 'metallicFactor': 0, 'roughnessFactor': 0.9}})
    materials.append({'name': 'rim', 'pbrMetallicRoughness': {'baseColorFactor': [0.75, 0.76, 0.78, 1], 'metallicFactor': 0.8, 'roughnessFactor': 0.3}})
    materials.append({'name': 'disc', 'pbrMetallicRoughness': {'baseColorFactor': [0.35, 0.35, 0.37, 1], 'metallicFactor': 0.6, 'roughnessFactor': 0.5}})
    stats = {}
    if not a.no_cull:
        for p, m in zip(body, visible_faces(body)): print(f"paint '{p['name']}': kept {m.sum()} of {len(m)} triangles (the rest are hidden inner layers)"); p['F'] = p['F'][m]
    import trimesh
    full = trimesh.Trimesh(np.concatenate([p['P'] for p in body]), np.concatenate([p['F'] + o for p, o in zip(body, np.cumsum([0] + [len(p['P']) for p in body]))]), process=False)
    P, F, _, N = merge_pieces(body, a.body); F = F if a.no_orient else orient_outward(P, F, full); N = smooth_normals(P, F, a.smooth); add_mesh('body', P, F, 0, None, N); stats['body'] = len(F)
    P, F, C, N = merge_pieces(parts, a.parts); add_mesh('parts', P, F, 1, C, N); stats['parts'] = len(F)
    if glass: P, F, C, N = merge_pieces(glass, a.glass); add_mesh('glass', P, F, 2, C, N); stats['glass'] = len(F)
    # wheel numbers: 1 front-left, 2 front-right, 3 rear-left, 4 rear-right (any order works for the game; this keeps the pairs readable)
    for i, w in enumerate(sorted(wheels, key=lambda w: (-round(np.mean([q['P'][:, 0].mean() for q in wheels[w]])), np.mean([q['P'][:, 2].mean() for q in wheels[w]]))), 1):
        ws = wheels[w]; tyre = [q for q in ws if re.search('tire|tyre', q['mat'] + ' ' + (q['name'] or ''), re.I)]; disc = [q for q in ws if re.search('brake|disc', q['name'] or '', re.I)]
        rim = [q for q in ws if q not in tyre and q not in disc]
        for nm, grp, t, mat in (('w', tyre, a.tyre, 3), ('r', rim, a.rim, 4), ('d', disc, a.disc, 5)):
            if not grp: continue
            P, F, C, N = merge_pieces(grp, t)
            if nm == 'r': add_mesh(f'r{i}', P, F, 4, C, N)
            else: add_mesh(f'{nm}{i}', P, F, mat, None, N)
        stats[f'wheel {i} ({w})'] = 'ok'
    j2 = {'asset': {'version': '2.0', 'generator': 'tools/make-car-parts.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': materials,
          'accessors': o.acc, 'bufferViews': o.bv, 'buffers': [{'byteLength': len(o.buf)}]}
    js = json.dumps(j2, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); bn = bytes(o.buf) + b'\0' * (-len(o.buf) % 4)
    glb = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(bn)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bn), 0x004E4942) + bn
    open(a.out, 'wb').write(glb)
    n_tri = sum(o.acc[m['primitives'][0]['indices']]['count'] // 3 for m in meshes)
    allP = np.concatenate([p['P'] for p in pieces if p['name'] not in drop and not any(s in drop for s in p['path'])])
    print(f'wrote {a.out}: {len(glb) // 1024} KB, {n_tri} triangles, {len(nodes)} parts; size x{np.ptp(allP[:, 0]):.2f} y{np.ptp(allP[:, 1]):.2f} z{np.ptp(allP[:, 2]):.2f}'); print(stats)

if __name__ == '__main__': main()

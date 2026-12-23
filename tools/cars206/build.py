# python -I build.py <car>: cut shell (Sculta) + drawn outlines -> parts with real materials, in the game's axes
import sys, os, json, struct, subprocess, math; sys.path.insert(0, 'D:/Cache/sculta-cars/py'); from cars import *
R0 = 'D:/Cache/sculta-cars/'; name = sys.argv[1]; S = json.load(open(R0 + f'spec/{name}.json')); W = S['wheel']
def cut():
    pos = [(sx * W['x'], z if S.get('flip') else -z, W['y']) for z in (W['front'], W['rear']) for sx in (1, -1)]; txt = f'''_b = load("car.glb")
_w = cyl({W['cut']}, {W['depth']}, 96, axis=x)
body = _b | cut(_w, at=[{','.join('(%g,%g,%g)' % p for p in pos)}])
'''
    open(R0 + f'out/{name}-cut.sculta', 'w').write(txt); r = subprocess.run(['node', R0 + 'py/sc.mjs', R0 + f'out/{name}-cut.sculta', R0 + f'out/{name}-cut.glb', '0', f'car.glb={R0}src/{name}.glb'], capture_output=True, text=True); print(r.stdout.strip()[-300:], r.stderr[-300:])
def read(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]; q = j['meshes'][0]['primitives'][0]
    def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = NC[a['type']]; return np.frombuffer(B, CT[a['componentType']], a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], c)
    return acc(q['attributes']['POSITION']).astype(float), acc(q['indices']).reshape(-1, 3).astype(int)
def weld(P, F):
    q = np.round(P / 2e-5).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); F = inv.reshape(-1)[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; return P[first], F
def comps(n, F):
    lab = np.arange(n)
    while True:
        m = lab[F].min(1); new = lab.copy(); np.minimum.at(new, F.reshape(-1), np.repeat(m, 3)); new = new[new]
        if (new == lab).all(): return lab
        lab = new
def fnorm(P, F): n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); a = np.linalg.norm(n, axis=1); return n / np.maximum(a, 1e-15)[:, None], a / 2
def curve(pts, n=8):   # Catmull-Rom through the points; a point given as [a,b,1] stays a sharp corner
    p = [(q[0], q[1]) for q in pts]; k = [len(q) > 2 for q in pts]; N = len(p); out = []
    for i in range(N):
        a, b, c, d = (np.array(p[(i + o) % N]) for o in (-1, 0, 1, 2)); m0 = (c - b) if k[i] else (c - a) / 2; m1 = (c - b) if k[(i + 1) % N] else (d - b) / 2
        for t in np.arange(n) / n: out.append((2 * t**3 - 3 * t**2 + 1) * b + (t**3 - 2 * t**2 + t) * m0 + (-2 * t**3 + 3 * t**2) * c + (t**3 - t**2) * m1)
    return np.array(out)
def sdf(poly, Q):   # > 0 inside
    d = np.full(len(Q), 1e9); ins = np.zeros(len(Q), bool)
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]; e = b - a; w = Q - a; t = np.clip((w @ e) / max(e @ e, 1e-12), 0, 1); d = np.minimum(d, np.hypot(*(w - t[:, None] * e).T))
        c = ((a[1] <= Q[:, 1]) & (b[1] > Q[:, 1])) | ((b[1] <= Q[:, 1]) & (a[1] > Q[:, 1])); x = a[0] + (Q[:, 1] - a[1]) / (e[1] if e[1] else 1e-12) * e[0]; ins ^= c & (Q[:, 0] < x)
    return np.where(ins, d, -d)
AX = {'side': (2, 1), 'top': (2, 0), 'front': (0, 1), 'rear': (0, 1)}
def field(r, P):   # signed field of one drawn region at points P (left/right symmetric)
    A = np.abs(P[:, 0]); U = np.stack([A, P[:, 1], P[:, 2]], 1); a, b = AX[r['view']]; Q = U[:, [a, b]]
    if 'ellipse' in r: cx, cy, rx, ry = r['ellipse']; f = (1 - np.hypot((Q[:, 0] - cx) / rx, (Q[:, 1] - cy) / ry)) * min(rx, ry)
    else:
        pts = r['pts']
        if r.get('half'): pts = pts + [[p[0], -p[1]] + p[2:] if r['view'] == 'top' else [-p[0], p[1]] + p[2:] for p in reversed(pts)]
        f = sdf(curve(pts), Q)
    for k, ax, s in (('xmin', 0, 1), ('xmax', 0, -1), ('ymin', 1, 1), ('ymax', 1, -1), ('zmin', 2, 1), ('zmax', 2, -1)):
        if k in r: f = np.minimum(f, s * (U[:, ax] - r[k]))
    return f - r.get('shrink', 0)
def facing(r, N, slack=0):
    s = np.ones(len(N), bool)
    for k, v in (r.get('n') or {}).items(): s &= {'x': np.abs(N[:, 0]), 'y': N[:, 1], 'z': N[:, 2], '-z': -N[:, 2], '-y': -N[:, 1]}[k] > v - slack
    return s
def refine(P, F, regs, h):   # split the edges near a drawn line until they are shorter than h (conforming)
    for _ in range(9):
        E = np.sort(F[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), axis=1); u, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.reshape(-1, 3); L = np.linalg.norm(P[u[:, 0]] - P[u[:, 1]], axis=1); near = np.zeros(len(u), bool)
        N, _ = fnorm(P, F); C = P[F].mean(1); vis = ~((N[:, 1] < -.75) & (C[:, 1] < S.get('floor', -.09)))   # not under the car, not in the wheel wells
        for z in (W['front'], W['rear']): vis &= (np.hypot(C[:, 2] - z, C[:, 1] - W['y']) > W['cut'] + .0012) | (np.abs(C[:, 0]) < W['x'] - W['depth'] / 2 - .003)
        for r in regs:
            if r.get('line'): continue   # a straight border needs no small triangles
            v = field(r, P); hit = np.zeros(len(u), bool); hit[inv[facing(r, N, .15) & vis].reshape(-1)] = True; near |= (L > r.get('h', h)) & hit & ((np.minimum(np.abs(v[u[:, 0]]), np.abs(v[u[:, 1]])) < L * 0.45) | (v[u[:, 0]] * v[u[:, 1]] < 0))
        mk = near > 0
        if not mk.any(): break
        longest = L[inv].argmax(1); mark = mk[inv]   # keep triangles well shaped: a split triangle also splits its longest edge
        for _ in range(30):
            need = mark.any(1); mk2 = mk.copy(); mk2[inv[need, longest[need]]] = True
            if (mk2 == mk).all(): break
            mk = mk2; mark = mk[inv]
        P, F = split(P, F, u, inv, mk, (P[u[:, 0]] + P[u[:, 1]]) / 2)
    return P, F
def split(P, F, u, inv, mk, mid):
    idx = -np.ones(len(u), int); idx[mk] = len(P) + np.arange(mk.sum()); P = np.concatenate([P, mid[mk]]); M = idx[inv]; c = (M >= 0).sum(1); out = [F[c == 0]]
    for r in range(3):
        a, b, d = r, (r + 1) % 3, (r + 2) % 3
        s = (c == 1) & (M[:, a] >= 0); f, m = F[s], M[s]; out += [np.stack([f[:, a], m[:, a], f[:, d]], 1), np.stack([m[:, a], f[:, b], f[:, d]], 1)]
        s = (c == 2) & (M[:, a] < 0); f, m = F[s], M[s]; out += [np.stack([f[:, d], m[:, d], m[:, b]], 1), np.stack([m[:, d], f[:, a], f[:, b]], 1), np.stack([m[:, d], f[:, b], m[:, b]], 1)]
    s = c == 3; f, m = F[s], M[s]; out += [np.stack([f[:, 0], m[:, 0], m[:, 2]], 1), np.stack([m[:, 0], f[:, 1], m[:, 1]], 1), np.stack([m[:, 2], m[:, 1], f[:, 2]], 1), m]
    return P, np.concatenate(out)
def slice_at(P, F, f):   # cut the triangles along f = 0, so the border is a clean line
    v = f(P); L = 4e-4; v = np.where(np.abs(v) < L * .25, 0, v); E = np.sort(F[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), axis=1); u, inv = np.unique(E, axis=0, return_inverse=True); a, b = v[u[:, 0]], v[u[:, 1]]; mk = a * b < 0; t = np.where(mk, a / np.where(mk, a - b, 1), .5); return split(P, F, u, inv.reshape(-1, 3), mk, P[u[:, 0]] + (P[u[:, 1]] - P[u[:, 0]]) * t[:, None])
def slice_part(P, F, f, s):   # cut only the edges of the chosen faces; their neighbours are split along with them, so no cracks
    v = f(P); v = np.where(np.abs(v) < 1e-4, 0, v); E = np.sort(F[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), axis=1); u, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.reshape(-1, 3); on = np.zeros(len(u), bool); on[inv[s].reshape(-1)] = True; a, b = v[u[:, 0]], v[u[:, 1]]; mk = on & (a * b < 0); t = np.where(mk, a / np.where(mk, a - b, 1), .5); return split(P, F, u, inv, mk, P[u[:, 0]] + (P[u[:, 1]] - P[u[:, 0]]) * t[:, None])
def creases(P, F, ang):   # edges that turn more than ang (or are open)
    N, _ = fnorm(P, F); E = np.sort(F[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), axis=1); u, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.reshape(-1); o = np.argsort(inv, kind='stable'); st = np.searchsorted(inv[o], np.arange(len(u))); two = np.bincount(inv) == 2; f1, f2 = o[st] // 3, o[np.minimum(st + 1, len(o) - 1)] // 3
    return u, ~two | ((N[f1] * N[f2]).sum(1) < math.cos(math.radians(ang)))
def smooth(P, F, it, ang):   # Taubin: takes lumps and facets out, keeps the volume; a crease is only smoothed along itself, corners stay
    u, cr = creases(P, F, ang); deg = np.bincount(u[cr].reshape(-1), minlength=len(P)); E = np.concatenate([u[cr], u[~cr]]); a, b = E[:, 0], E[:, 1]; c = np.r_[np.ones(cr.sum(), bool), np.zeros((~cr).sum(), bool)]; wa = np.where(c, deg[a] <= 2, deg[a] == 0) * 1.0; wb = np.where(c, deg[b] <= 2, deg[b] == 0) * 1.0; n = np.maximum(np.bincount(a, wa, len(P)) + np.bincount(b, wb, len(P)), 1); print('  crease points', int((deg > 0).sum()), 'corners', int((deg > 2).sum()), 'of', len(P))
    for k in range(it * 2):
        d = P[b] - P[a]; s = np.stack([np.bincount(a, d[:, q] * wa, len(P)) - np.bincount(b, d[:, q] * wb, len(P)) for q in range(3)], 1); P = P + s / n[:, None] * (.5 if k % 2 == 0 else -.526)
    return P
def dense(P, F, h):   # all edges shorter than h
    for _ in range(6):
        E = np.sort(F[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), axis=1); u, inv = np.unique(E, axis=0, return_inverse=True); mk = np.linalg.norm(P[u[:, 0]] - P[u[:, 1]], axis=1) > h
        m = (P[u[:, 0]] + P[u[:, 1]]) / 2; mk &= m[:, 1] > -.1
        for z in (W['front'], W['rear']): mk &= np.hypot(m[:, 2] - z, m[:, 1] - W['y']) > W['cut'] * .985   # wheel wells and floor stay coarse
        if not mk.any(): break
        P, F = split(P, F, u, inv.reshape(-1, 3), mk, (P[u[:, 0]] + P[u[:, 1]]) / 2)
    return P, F
def corner_normals(P, F, ang):   # smooth inside a crease angle, sharp over it
    N, A = fnorm(P, F); c = F.reshape(-1); fi = np.repeat(np.arange(len(F)), 3); e1 = P[F[:, [1, 2, 0]]] - P[F]; e2 = P[F[:, [2, 0, 1]]] - P[F]; w = np.arccos(np.clip((e1 * e2).sum(2) / np.maximum(np.linalg.norm(e1, axis=2) * np.linalg.norm(e2, axis=2), 1e-15), -1, 1)).reshape(-1)
    o = np.argsort(c, kind='stable'); st = np.searchsorted(c[o], np.arange(len(P) + 1)); out = np.zeros((len(c), 3)); cs = math.cos(math.radians(ang)); cnt = np.diff(st)
    for k in np.unique(cnt[cnt > 0]):
        vs = np.where(cnt == k)[0]; I = o[st[vs][:, None] + np.arange(k)]; n = N[fi[I]]; dot = np.einsum('vik,vjk->vij', n, n); ww = (dot > cs) * (w[I] * np.sqrt(A[fi[I]] + 1e-9))[:, None, :]; r = np.einsum('vij,vjk->vik', ww, n); out[I] = r
    return (out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-15)).reshape(-1, 3, 3)
def build():
    cut(); P, F = read(R0 + f'out/{name}-cut.glb'); P = P * [-1, 1, -1] if S.get('flip') else P; P, F = weld(P, F); lab = comps(len(P), F); mains = []
    for l in np.unique(lab):
        s = lab[F[:, 0]] == l; Q = P[F[s]].reshape(-1, 3); c = (Q.min(0) + Q.max(0)) / 2; r = max(np.ptp(Q[:, 2]), np.ptp(Q[:, 1])); wheel = any(np.hypot(c[2] - z, c[1] - W['y']) < .05 for z in (W['front'], W['rear'])) and r < .23 and abs(c[0]) > .08
        if s.sum() > 30 and not wheel: mains.append(l)
        print('  piece', s.sum(), 'tris', np.round(c, 3), 'size', np.round(np.ptp(Q, 0), 3), 'wheel' if wheel else '')
    F = F[np.isin(lab[F[:, 0]], mains)]; used = np.unique(F); mp = -np.ones(len(P), int); mp[used] = np.arange(len(used)); P, F = P[used], mp[F]
    P = smooth(P, F, 3, S.get('crease', 42)); P, F = dense(P, F, S.get('dense', .026)); P = smooth(P, F, S.get('smooth', 10), S.get('crease', 42))
    regs = S['regions']; fs = [(lambda X, r=r: field(r, X)) for r in regs]; P, F = refine(P, F, regs, S.get('h', .014))
    for r, f in zip(regs, fs):   # only the faces that look the right way are cut; the rest stays whole
        N, _ = fnorm(P, F); s = facing(r, N, .1); v = f(P); s &= (v[F].max(1) > 0) & (v[F].min(1) < 0); ring = np.zeros(len(P), bool); ring[F[s]] = True; t = ring[F].sum(1) >= 2; P, G = slice_at(P, F, f) if t.all() else slice_part(P, F, f, s)
        F = G
    N, A = fnorm(P, F); ok = A > 1e-10; F, N, A = F[ok], N[ok], A[ok]; C = P[F].mean(1); mat = np.array(['paint'] * len(F), dtype='U12')
    for r, f in zip(regs, fs):
        s = (f(C) > 0) & facing(r, N)
        mat[s] = r['mat']
    for z in (W['front'], W['rear']): mat[(np.hypot(C[:, 2] - z, C[:, 1] - W['y']) < W['cut'] + .0012) & (np.abs(C[:, 0]) > W['x'] - W['depth'] / 2 - .003)] = 'under'
    mat[(N[:, 1] < -.75) & (C[:, 1] < S.get('floor', -.09))] = 'under'
    CN = corner_normals(P, F, S.get('angle', 46)); print('  triangles', len(F), {m: int((mat == m).sum()) for m in np.unique(mat)}); np.savez(R0 + f'out/{name}.npz', P=P, F=F, CN=CN, mat=mat)
if __name__ == '__main__': build()

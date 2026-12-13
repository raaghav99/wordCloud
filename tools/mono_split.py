"""Rebuild the parts of a car that was merged into ONE mesh with ONE material (no colours, no textures).

Used by make-car-parts.py --mono. What it does:
  - finds the connected pieces of the mesh; flat planes / specks (<= 8 vertices) are thrown away
  - the 4 roundish pieces are the wheels; they give the sideways axis; the car is turned to y up, nose +x
  - each wheel is split into tyre (outer ring) and rim
  - everything else is paint, except the upper sides of the cabin (above --belt, facing sideways), which become dark glass
Pieces are returned in the same shape make-car-parts.py gets from a normal (many-material) model.
"""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


def mono_pieces(pieces, nose_sign=1, belt=0.58, max_ny=0.82, report=print):
    P0 = np.concatenate([p['P'] for p in pieces]); N0 = np.concatenate([p['N'] for p in pieces]); off = np.cumsum([0] + [len(p['P']) for p in pieces])
    F0 = np.concatenate([p['F'] + o for p, o in zip(pieces, off)])
    size = np.ptp(P0, 0).max(); nd = max(0, 3 - int(np.floor(np.log10(size))))
    u, inv = np.unique(np.round(P0, nd), axis=0, return_inverse=True); inv = inv.reshape(-1)
    Fw = inv[F0]; n = len(u); e = np.concatenate([Fw[:, [0, 1]], Fw[:, [1, 2]], Fw[:, [2, 0]]])
    nc, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
    vlab = lab[inv]; flab = vlab[F0[:, 0]]; vc = np.bincount(lab, minlength=nc)
    big = [c for c in range(nc) if vc[c] > 8]
    report(f'  mono: {nc} connected pieces, {len(big)} kept (flat planes and specks dropped)')
    lo = {c: P0[vlab == c].min(0) for c in big}; hi = {c: P0[vlab == c].max(0) for c in big}
    ext = {c: hi[c] - lo[c] for c in big}; cen = {c: (hi[c] + lo[c]) / 2 for c in big}
    body_c = max(big, key=lambda c: vc[c]); L = ext[body_c].max()
    cand = []   # wheel-like: two near-equal long sides, the third clearly shorter; 10 - 26 % of the car length
    for c in big:
        sx = np.sort(ext[c])
        if 0.10 * L < sx[2] < 0.26 * L and sx[1] > 0.88 * sx[2] and sx[0] < 0.62 * sx[2]: cand.append((c, int(np.argmin(ext[c]))))
    if not cand: raise SystemExit('no wheel-shaped pieces found: this car cannot be split automatically')
    lat = int(np.bincount([a for _, a in cand]).argmax()); cand = [c for c, a in cand if a == lat]
    groups = []   # a wheel can be several pieces (rim, tyre, brake): centres closer than a wheel
    for c in sorted(cand, key=lambda c: -vc[c]):
        for g in groups:
            if np.linalg.norm(cen[c] - cen[g[0]]) < 0.6 * ext[g[0]].max(): g.append(c); break
        else: groups.append([c])
    groups = sorted(groups, key=lambda g: -sum(vc[c] for c in g))[:4]
    if len(groups) != 4: raise SystemExit(f'found {len(groups)} wheel groups instead of 4')
    wset = set(sum(groups, [])); wc = np.array([np.mean([cen[c] for c in g], 0) for g in groups])
    rest = [c for c in big if c not in wset]; rest_pts = P0[np.isin(vlab, rest)]; span = np.ptp(rest_pts, 0)
    others = [a for a in range(3) if a != lat]; ln = max(others, key=lambda a: span[a]); up = [a for a in others if a != ln][0]
    up_sign = 1.0 if rest_pts[:, up].mean() > wc[:, up].mean() else -1.0
    ex = np.zeros(3); ex[ln] = nose_sign; ey = np.zeros(3); ey[up] = up_sign; R = np.stack([ex, ey, np.cross(ex, ey)])   # a pure turn
    report(f'  mono: sideways axis {lat}, length axis {ln}, up axis {up} (sign {up_sign:+.0f}); the nose is assumed at the {"+" if nose_sign > 0 else "-"} end of the length axis (use --flip if it is not)')
    P1 = P0 @ R.T; N1 = N0 @ R.T
    height = np.ptp(P1[np.isin(vlab, rest)][:, 1]); ymin = min(P1[vlab == c][:, 1].min() for c in wset)
    fc = P1[F0].mean(1); fn = np.cross(P1[F0[:, 1]] - P1[F0[:, 0]], P1[F0[:, 2]] - P1[F0[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    out = []

    def piece(name, path, mat, col, mask):
        F = F0[mask]
        if not len(F): return
        used = np.unique(F); rm = -np.ones(len(P1), int); rm[used] = np.arange(len(used))
        out.append(dict(name=name, path=path, mat=mat, col=col, alpha=1.0, P=P1[used].astype(np.float64), F=rm[F], N=N1[used]))

    is_wheel = np.isin(flab, list(wset))
    for i, g in enumerate(groups):
        fm = np.isin(flab, g); c = wc[i] @ R.T; rw = max(ext[x].max() for x in g) / 2
        r = np.hypot(fc[:, 0] - c[0], fc[:, 1] - c[1])   # distance from the axle seen from the side (the axle runs along z)
        tyre = fm & (r > 0.74 * rw)
        piece('tire', [f'wheel_{i + 1}'], 'tire', [0.03, 0.03, 0.03], tyre); piece('rim', [f'wheel_{i + 1}'], 'rim', [0.72, 0.74, 0.78], fm & ~tyre)
    body = ~is_wheel
    glass = body & (fc[:, 1] > ymin + belt * height) & (np.abs(fn[:, 1]) < max_ny)
    piece('glass', ['glass'], 'glass_dark', [0.02, 0.03, 0.04], glass); piece('body', ['body'], 'Body_Color', [1, 1, 1], body & ~glass)
    report(f'  mono: wheels made from {len(wset)} pieces; glass = {int(glass.sum())} of {int(body.sum())} body triangles')
    return out

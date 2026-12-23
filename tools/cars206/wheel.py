# makes one wheel with Sculta: tyre, rim, disc (centre 0, axis z in Sculta, outside = +z), metres
import subprocess, json, struct, numpy as np
R0 = 'D:/Cache/sculta-cars/'
STY = {  # spokes: list of (angle at hub, lean at the rim in metres, half width hub, half width rim)
 'ten': [(36 * k, 0, .019, .014) for k in range(10)], 'twin5': [(72 * k + s * 9, s * .022, .017, .014) for k in range(5) for s in (-1, 1)], 'y7': [(360 / 7 * k, s * .044, .017, .012) for k in range(7) for s in (-1, 1)],
 'six': [(60 * k, 0, .036, .027) for k in range(6)], 'five': [(72 * k, 0, .045, .036) for k in range(5)], 'eight': [(45 * k, 0, .026, .036) for k in range(8)], 'y5': [(72 * k, s * .062, .024, .013) for k in range(5) for s in (-1, 1)]}
def script(style, R, W, rr=None):
    h = W / 2; rr = rr or R * .765; p = lambda L: '[' + ','.join('(%.4f,%.4f)' % q for q in (L if L[0][0] == 0 else L + [L[0]])) + ']'; o = h * .72; m = rr - .010
    L = [f'tyre = revolve({p([(rr, -h * .86), (rr + .010, -h * .97), (R * .90, -h), (R * .965, -h * .93), (R * .993, -h * .8), (R, -h * .6), (R, h * .6), (R * .993, h * .8), (R * .965, h * .93), (R * .90, h), (rr + .010, h * .97), (rr, h * .86)])}, segs=56)',
         f'rimb = revolve({p([(rr - .026, -h * .8), (rr - .002, -h * .9), (rr + .003, -h * .84), (rr + .002, h * .86), (rr + .007, h * .96), (rr - .006, h * .985), (rr - .016, h * .95), (rr - .022, h * .8), (rr - .030, h * .3)])}, segs=56)',
         f'hub = revolve({p([(0, h * .1), (.062, h * .1), (.060, h * .50), (.046, h * .60), (.030, h * .62), (.027, h * .70), (0, h * .72)])}, segs=20)',
         f'disc = revolve({p([(.05, -h * .10), (rr * .84, -h * .10), (rr * .84, h * .06), (.05, h * .06)])}, segs=40)']
    def sec(x, w, y, t, lean): return '(%.4f,[%s])' % (x, ','.join('(%.4f,%.4f)' % q for q in [(lean - w, y - t), (lean + w, y - t), (lean + w * .62, y), (lean - w * .62, y)]))
    for i, (a, lean, w0, w1) in enumerate(STY[style]):   # loft along z = the spoke's length, then laid down: x' = z
        c = [sec(.030, w0, h * .50, .040, 0), sec(m * .45, (w0 + w1) / 2 * .92, h * .60, .036, lean * .35), sec(m * .8, w1, h * .74, .032, lean * .85), sec(m, w1 * 1.12, h * .84, .030, lean)]
        L.append(f's{i} = loft([{",".join(c)}]) | rot(90,0,0) | rot(0,0,{a:.3f})')
    return '\n'.join(L) + '\n'
def make(name, style, R, W, rr=None):
    open(R0 + f'out/{name}-wheel.sculta', 'w').write(script(style, R, W, rr)); r = subprocess.run(['node', R0 + 'py/sc.mjs', R0 + f'out/{name}-wheel.sculta', R0 + f'out/{name}-wheel.glb', '1'], capture_output=True, text=True)
    if r.returncode: raise SystemExit(r.stdout + r.stderr)
    b = open(R0 + f'out/{name}-wheel.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]; out = {}
    def acc(i, c, t): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; return np.frombuffer(B, t, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
    T = {5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
    def walk(k, M):
        x = j['nodes'][k]; t = np.array(x.get('translation', [0, 0, 0]), float); s = np.array(x.get('scale', [1, 1, 1]), float); q = x.get('rotation', [0, 0, 0, 1]); a, b_, c, w = q; Rm = np.array([[1 - 2 * (b_ * b_ + c * c), 2 * (a * b_ - c * w), 2 * (a * c + b_ * w)], [2 * (a * b_ + c * w), 1 - 2 * (a * a + c * c), 2 * (b_ * c - a * w)], [2 * (a * c - b_ * w), 2 * (b_ * c + a * w), 1 - 2 * (a * a + b_ * b_)]]); L = np.eye(4); L[:3, :3] = Rm * s; L[:3, 3] = t; G = M @ L
        if 'mesh' in x:
            for p in j['meshes'][x['mesh']]['primitives']:
                P = acc(p['attributes']['POSITION'], 3, np.float32) @ G[:3, :3].T + G[:3, 3]; N = acc(p['attributes']['NORMAL'], 3, np.float32) @ np.linalg.inv(G[:3, :3]); N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); F = acc(p['indices'], 1, T[j['accessors'][p['indices']]['componentType']]).reshape(-1, 3).astype(int)
                key = {'tyre': 'w', 'disc': 'd'}.get(x.get('name'), 'r'); out.setdefault(key, []).append((np.stack([P[:, 0], P[:, 1], P[:, 2]], 1), N, F))
        for c_ in x.get('children', []): walk(c_, G)
    for k in j['scenes'][0]['nodes']: walk(k, np.eye(4))
    res = {}
    for k, L in out.items(): o = np.cumsum([0] + [len(p[0]) for p in L]); res[k] = (np.concatenate([p[0] for p in L]), np.concatenate([p[1] for p in L]), np.concatenate([p[2] + o[i] for i, p in enumerate(L)]))
    return res   # glTF is y-up: the axis of the wheel is y here

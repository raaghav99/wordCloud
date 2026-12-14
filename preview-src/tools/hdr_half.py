# Halve a Radiance RGBE (new RLE) .hdr: decode -> 2x2 box filter in linear float -> re-encode with RLE scanlines.
import sys, numpy as np, re
src, dst = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read(); pos = 0
def line():
    global pos
    e = b.index(b'\n', pos); s = b[pos:e].decode('latin1'); pos = e + 1; return s
assert line().startswith('#?')
hdr = []
while True:
    l = line()
    if l == '': break
    hdr.append(l)
m = re.match(r'-Y (\d+) \+X (\d+)', line()); h, w = int(m[1]), int(m[2])
img = np.zeros((h, w, 4), np.uint8)
for y in range(h):
    assert b[pos] == 2 and b[pos+1] == 2; pos += 4
    for c in range(4):
        x = 0
        while x < w:
            n = b[pos]; pos += 1
            if n > 128:
                n -= 128; img[y, x:x+n, c] = b[pos]; pos += 1; x += n
            else:
                img[y, x:x+n, c] = np.frombuffer(b[pos:pos+n], np.uint8); pos += n; x += n
e = img[..., 3].astype(np.int32); f = np.where(e > 0, np.ldexp(1.0, e - 136), 0.0)
rgb = img[..., :3].astype(np.float64) * f[..., None]
rgb = rgb.reshape(h // 2, 2, w // 2, 2, 3).mean(axis=(1, 3)); h2, w2 = h // 2, w // 2
mx = rgb.max(axis=2); out = np.zeros((h2, w2, 4), np.uint8)
ok = mx > 1e-32
mant, ex = np.frexp(np.where(ok, mx, 1.0))
scale = np.where(ok, mant * 256.0 / np.where(ok, mx, 1.0), 0.0)
out[..., :3] = np.clip(rgb * scale[..., None], 0, 255).astype(np.uint8)
out[..., 3] = np.where(ok, ex + 128, 0).astype(np.uint8)
o = bytearray(b'#?RADIANCE\n' + '\n'.join(l for l in hdr if not l.startswith('#?')).encode() + b'\n\n' + f'-Y {h2} +X {w2}\n'.encode())
for y in range(h2):
    o += bytes([2, 2, w2 >> 8, w2 & 255])
    for c in range(4):
        row = out[y, :, c].tobytes(); x = 0
        while x < w2:
            r = 1
            while x + r < w2 and r < 127 and row[x + r] == row[x]: r += 1
            if r >= 3:
                o += bytes([128 + r, row[x]]); x += r
            else:
                s0 = x
                while x < w2 and x - s0 < 128:
                    if x + 2 < w2 and row[x] == row[x+1] == row[x+2]: break
                    x += 1
                o += bytes([x - s0]) + row[s0:x]
open(dst, 'wb').write(o)
print(w, h, '->', w2, h2, len(b), '->', len(o))

// Light car body, vertex-coloured: weld the 'body' mesh by position (ignoring UV seams), simplify it with meshoptimizer, and bake the texture's colour
// into every vertex (area-weighted, linear light). Output: header u32 [magic 'CLD2', verts, indices], float32 pos*3, uint16 linear rgb*3 + pad, uint16/uint32 indices.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier as MS } from 'meshoptimizer';
import fs from 'node:fs';
await MS.ready;
const [src, rawTex, dst, targetTris, maxErr] = [process.argv[2], process.argv[3], process.argv[4], +process.argv[5] || 3000, +process.argv[6] || 0.02];
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(src);
const prim = doc.getRoot().listNodes().find(n => n.getName() === 'body').getMesh().listPrimitives()[0];
const P = prim.getAttribute('POSITION'), T = prim.getAttribute('TEXCOORD_0'), nv = P.getCount(), pos = P.getArray(), idx = prim.getIndices().getArray();
const tb = fs.readFileSync(rawTex), TW = tb.readUInt32LE(0), TH = tb.readUInt32LE(4), tex = tb.subarray(8);
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const uvs = new Float32Array(nv * 2), e = []; for (let i = 0; i < nv; i++) { T.getElement(i, e); uvs[i * 2] = e[0]; uvs[i * 2 + 1] = e[1]; }
const sample = (u, v, out) => { const x = Math.min(TW - 1, Math.max(0, Math.floor(u * TW))), y = Math.min(TH - 1, Math.max(0, Math.floor(v * TH))), o = (y * TW + x) * 3; out[0] = lin[tex[o]]; out[1] = lin[tex[o + 1]]; out[2] = lin[tex[o + 2]]; };
// weld by position
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], pos[i * 3 + c]); mx[c] = Math.max(mx[c], pos[i * 3 + c]); }
const q = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) * 1e-5, key = new Map(), weld = new Uint32Array(nv), wpos = [];
for (let i = 0; i < nv; i++) { const k = Math.round(pos[i * 3] / q) + ',' + Math.round(pos[i * 3 + 1] / q) + ',' + Math.round(pos[i * 3 + 2] / q); let w = key.get(k); if (w === undefined) { w = wpos.length / 3; key.set(k, w); wpos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } weld[i] = w; }
const nw = wpos.length / 3, wp = new Float32Array(wpos), widx = new Uint32Array(idx.length); for (let k = 0; k < idx.length; k++) widx[k] = weld[idx[k]];
// colour of each welded vertex: for every corner of every original triangle, the texture just inside the triangle near that corner, weighted by the triangle's area
const col = new Float64Array(nw * 3), wsum = new Float64Array(nw), c3 = [0, 0, 0];
for (let t = 0; t < idx.length; t += 3) {
  const a = idx[t], b = idx[t + 1], c = idx[t + 2], A = [a, b, c];
  const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2], vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
  const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) + 1e-12;
  for (let k = 0; k < 3; k++) { const i0 = A[k], i1 = A[(k + 1) % 3], i2 = A[(k + 2) % 3];
    const u = 0.6 * uvs[i0 * 2] + 0.2 * uvs[i1 * 2] + 0.2 * uvs[i2 * 2], v = 0.6 * uvs[i0 * 2 + 1] + 0.2 * uvs[i1 * 2 + 1] + 0.2 * uvs[i2 * 2 + 1];
    sample(u, v, c3); const w = weld[i0]; col[w * 3] += c3[0] * area; col[w * 3 + 1] += c3[1] * area; col[w * 3 + 2] += c3[2] * area; wsum[w] += area; }
}
const wcol = new Float32Array(nw * 3); for (let i = 0; i < nw; i++) for (let c = 0; c < 3; c++) wcol[i * 3 + c] = Math.sqrt(Math.min(1, col[i * 3 + c] / (wsum[i] || 1)));   // (perceptual-ish: sqrt)
const CW = +process.argv[7] || 1;
const [out, err] = MS.simplifyWithAttributes(widx, wp, 3, wcol, 3, [CW, CW, CW], null, targetTris * 3, maxErr, []);
const [remap, nu] = MS.compactMesh(out);
const op = new Float32Array(nu * 3), oc = new Uint16Array(nu * 4);
for (let i = 0; i < nw; i++) { const j = remap[i]; if (j === 0xffffffff) continue; op.set(wp.subarray(i * 3, i * 3 + 3), j * 3);
  for (let c = 0; c < 3; c++) oc[j * 4 + c] = Math.round(Math.min(1, col[i * 3 + c] / (wsum[i] || 1)) * 65535); oc[j * 4 + 3] = 65535; }
const oi = nu < 65536 ? new Uint16Array(out) : out, head = new Uint32Array([0x32444c43, nu, out.length]);
const buf = Buffer.concat([head, op, oc, oi].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)));
fs.writeFileSync(dst, buf);
console.log(src.split('/').pop(), 'tris', idx.length / 3, '-> welded verts', nw, '-> tris', out.length / 3, 'verts', nu, 'error', err.toFixed(4), 'bytes', buf.length);

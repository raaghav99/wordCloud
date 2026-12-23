// Names, health bars, shots left and damage numbers: one flat canvas over the 3D picture.
import * as THREE from 'three';
export function createOverlay(canvas, cam) {
  const g = canvas.getContext('2d'), v = new THREE.Vector3(), pops = []; let k = 1; const at = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
  const text = (t, x, y, s, c, w = 3.5) => { g.font = `800 ${s}px "Trebuchet MS","Segoe UI",sans-serif`; g.lineWidth = w; g.strokeStyle = 'rgba(20,24,44,.92)'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
  return { at, pops, resize(r) { k = Math.min(r, 2); canvas.width = innerWidth * k; canvas.height = innerHeight * k; },
    pop(x, z, t, c, big) { pops.push({ x: x + (Math.random() - 0.5) * 0.8, z, t: 0.75, s: t, c, big }); if (pops.length > 24) pops.shift(); },
    clear() { pops.length = 0; g.clearRect(0, 0, canvas.width, canvas.height); },
    frame(dt, view, m, my) {
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const s = Math.max(0.8, Math.min(1.15, innerHeight / 640));
      for (const q of view) { if (q.o < 0.1) continue; const u = q.u, [x, y] = at(q.x, q.y + (u.owner ? 2.6 : 3.5), q.z), w = (u.owner ? 40 : 64) * s, h = 9 * s, L = x - w / 2, p = Math.max(0, u.hp / u.max); g.fillStyle = 'rgba(20,24,44,.88)'; g.beginPath(); g.roundRect(L - 2, y - 2, w + 4, h + 4, 5); g.fill(); g.fillStyle = q.me ? '#4fe07c' : u.team === my ? '#3f9bff' : '#ff5a4a'; g.beginPath(); g.roundRect(L, y, Math.max(3, w * p), h, 3.5); g.fill(); if (u.owner) continue;
        text(String(Math.max(0, Math.round(u.hp))), x, y + h / 2 + 0.5, 10.5 * s, '#fff', 2.5); text(u.name, x, y - 10 * s, 12 * s, q.me ? '#b9ffcf' : '#fff'); if (q.me) { const n = u.k.ammo, bw = (w - (n - 1) * 3) / n; for (let i = 0; i < n; i++) { const f = Math.max(0, Math.min(1, u.ammo - i)); g.fillStyle = 'rgba(20,24,44,.88)'; g.fillRect(L + i * (bw + 3), y + h + 4, bw, 5 * s); g.fillStyle = f >= 1 ? '#ffb02e' : '#a5762c'; g.fillRect(L + i * (bw + 3), y + h + 4, bw * f, 5 * s); } }
        if (u.gems || u.cubes) { const n = u.gems || u.cubes, X = x + w / 2 + 13 * s, Y = y + h / 2; g.fillStyle = u.gems ? '#b04dff' : '#35c556'; g.strokeStyle = 'rgba(20,24,44,.9)'; g.lineWidth = 2.5; g.save(); g.translate(X, Y); if (u.gems) g.rotate(Math.PI / 4); g.beginPath(); g.roundRect(-8 * s, -8 * s, 16 * s, 16 * s, 3); g.stroke(); g.fill(); g.restore(); text(n, X, Y + 1, 12 * s, '#fff', 3); } }
      for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t -= dt; if (p.t <= 0) { pops.splice(i, 1); continue; } const [x, y] = at(p.x, 2.2 + (0.75 - p.t) * 2.4, p.z); g.globalAlpha = Math.min(1, p.t * 4); text(p.s, x, y, (p.big ? 21 : 16) * s * (p.t > 0.65 ? 1.25 : 1), p.c); g.globalAlpha = 1; }
    } };
}

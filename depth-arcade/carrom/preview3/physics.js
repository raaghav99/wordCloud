// Carrom physics: circles on a powdered board. No page and no graphics code, so it also runs in Node (tests, computer player).
// Units: cm and seconds. x to the right, y away from the player at the bottom.
export const P = {
  HALF: 37, COIN_R: 1.55, STRIKER_R: 2.06, COIN_M: 1, STRIKER_M: 2.4, POCKET_R: 2.75, POCKET_C: 35.6, BASE_Y: 29, REACH: 25.6,
  BOUNCE: 0.92, WALL: 0.85, SLOW: 80, DRAG: 0.2, MIN_V: 26, MAX_V: 300, DT: 1 / 240,
};
export const POCKETS = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [a * P.POCKET_C, b * P.POCKET_C]);
/** power 0..1 -> striker speed. Curved: the first half of the pull is for gentle shots. */
export const speedOf = pw => P.MIN_V + (P.MAX_V - P.MIN_V) * Math.pow(Math.max(0, Math.min(1, pw)), 1.2);

export const piece = (id, kind, x, y) => ({ id, kind, x, y, vx: 0, vy: 0, spin: 0, r: kind === 's' ? P.STRIKER_R : P.COIN_R, m: kind === 's' ? P.STRIKER_M : P.COIN_M, inPlay: true });
export const clonePieces = ps => ps.map(p => ({ ...p }));
export const anyMoving = ps => ps.some(p => p.inPlay && (p.vx !== 0 || p.vy !== 0));

/** queen in the middle, six coins around it, twelve around those; ids 0..18 */
export function layout() {
  const r = P.COIN_R, eps = 0.02, ps = [piece(0, 'q', 0, 0)];
  const put = (kind, a, d) => ps.push(piece(ps.length, kind, Math.cos(a) * d, Math.sin(a) * d));
  for (let k = 0; k < 6; k++) put(k % 2 ? 'b' : 'w', Math.PI / 2 + k * Math.PI / 3, 2 * r + eps);
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 2 + k * Math.PI / 3;
    put('w', a, 4 * r + eps * 2); put('b', a + Math.PI / 6, 2 * Math.sqrt(3) * r + eps * 2);
  }
  return ps;
}

/** Moves everything by `steps` fixed steps. Returns the pieces that fell in, in order.
 *  ev.hit(strength 0..1, x, y, withStriker) and ev.wall(strength, x, y) are called for sound and effects. */
export function stepSim(ps, steps, ev) {
  const out = [], dt = P.DT, n = ps.length;
  for (let s = 0; s < steps; s++) {
    let moving = false;
    for (const p of ps) {
      if (!p.inPlay) continue;
      const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);   /* not hypot: the root is the same number in every browser, so a shot looks the same for both players */ if (sp === 0) { p.spin = 0; continue; }
      moving = true; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = Math.max(0, sp - (P.SLOW + P.DRAG * sp) * dt) / sp; p.vx *= k; p.vy *= k; p.spin *= k;
      let gone = false;
      for (const [px, py] of POCKETS) if ((p.x - px) ** 2 + (p.y - py) ** 2 < P.POCKET_R ** 2) {
        p.inPlay = false; p.fall = { vx: p.vx, vy: p.vy, px, py }; p.vx = p.vy = p.spin = 0; out.push(p); gone = true; break;
      }
      if (gone) continue;
      const lim = P.HALF - p.r;
      if (Math.abs(p.x) > lim) { p.x = Math.sign(p.x) * lim; ev?.wall?.(Math.min(1, Math.abs(p.vx) / 200), p.x, p.y); p.vx *= -P.WALL; }
      if (Math.abs(p.y) > lim) { p.y = Math.sign(p.y) * lim; ev?.wall?.(Math.min(1, Math.abs(p.vy) / 200), p.x, p.y); p.vy *= -P.WALL; }
    }
    if (!moving) break;
    for (let i = 0; i < n; i++) {
      const a = ps[i]; if (!a.inPlay) continue; let rest = a.vx === 0 && a.vy === 0;
      for (let j = i + 1; j < n; j++) {
        const b = ps[j]; if (!b.inPlay || (rest && b.vx === 0 && b.vy === 0)) continue;   // two pieces at rest cannot collide
        const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy; if (d2 >= rr * rr || d2 < 1e-9) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, over = rr - d, ma = 1 / a.m, mb = 1 / b.m, sum = ma + mb;
        a.x -= nx * over * ma / sum; a.y -= ny * over * ma / sum; b.x += nx * over * mb / sum; b.y += ny * over * mb / sum;
        const rx = b.vx - a.vx, ry = b.vy - a.vy, rv = rx * nx + ry * ny; if (rv > 0) continue;
        const J = -(1 + P.BOUNCE) * rv / sum; a.vx -= J * nx * ma; a.vy -= J * ny * ma; b.vx += J * nx * mb; b.vy += J * ny * mb; rest = false;
        const rub = (ry * nx - rx * ny) * 0.12; a.spin += rub / a.r; b.spin += rub / b.r;   // only seen, never changes a path
        ev?.hit?.(Math.min(1, -rv / 180), (a.x + b.x) / 2, (a.y + b.y) / 2, a.kind === 's' || b.kind === 's');
      }
    }
  }
  return out;
}

/** The striker's path for the aim guide: up to two bounces, stops at the first coin. */
export function predict(ps, x, y, ux, uy, len) {
  const R = P.STRIKER_R, lim = P.HALF - R, pts = [[x, y]]; let rem = len;
  for (let seg = 0; seg < 3 && rem > 0.01; seg++) {
    let tc = Infinity, coin = null;
    for (const c of ps) {
      if (!c.inPlay || c.kind === 's') continue;
      const fx = x - c.x, fy = y - c.y, rr = R + c.r, b = fx * ux + fy * uy, q = b * b - (fx * fx + fy * fy - rr * rr); if (q < 0) continue;
      const t = -b - Math.sqrt(q); if (t > 1e-3 && t < tc) { tc = t; coin = c; }
    }
    const tx = ux ? (Math.sign(ux) * lim - x) / ux : Infinity, ty = uy ? (Math.sign(uy) * lim - y) / uy : Infinity, tw = Math.min(tx, ty);
    if (coin && tc <= tw && tc <= rem) { x += ux * tc; y += uy * tc; pts.push([x, y]); return { pts, coin, x, y }; }
    const t = Math.min(tw, rem); x += ux * t; y += uy * t; pts.push([x, y]); rem -= t;
    if (t === tw) { if (tx <= ty) ux = -ux; else uy = -uy; }
  }
  return { pts, coin: null, x, y };
}

/** Puts p at (x, y), or at the nearest free spot around it. */
export function placeFree(ps, p, x, y) {
  const free = (px, py) => ps.every(o => o === p || !o.inPlay || Math.hypot(o.x - px, o.y - py) > o.r + p.r + 0.05);
  p.x = x; p.y = y; if (free(x, y)) return;
  for (let r = 0.4; r < 30; r += 0.4) for (let a = 0; a < 6.283; a += 0.35) {
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (free(px, py)) { p.x = px; p.y = py; return; }
  }
}

// Bots: only read the state and return a heading, so they can run on the host (or every client with a shared seed).
import { DIRS, key, dist, CRACK } from './sim.js';
export function botHeading(s, id, rnd, mistake = 0.08) {
  const p = s.players[id]; if (!p.alive) return p.dir;
  const others = s.players.filter(o => o.alive && o.id !== id);
  let best = p.dir, bs = -1e9;
  for (let d = 0; d < 6; d++) {
    const q = p.q + DIRS[d][0], r = p.r + DIRS[d][1], t = s.tiles.get(key(q, r));
    let sc = 0;
    if (!t) sc -= 1000;
    else {
      if (t.life >= 0 && t.life <= 2) sc -= 600;           // would vanish under us
      else if (t.life >= 0) sc -= 12 + (CR - t.life);        // already crumbling
      else sc += 8;                                          // fresh floor
      let exits = 0;                                         // can we keep going from there?
      for (let e = 0; e < 6; e++) { const n = s.tiles.get(key(q + DIRS[e][0], r + DIRS[e][1])); if (n && (n.life < 0 || n.life > 3)) exits++; }
      sc += exits * 3 + room(s, q, r) * 1.2;
      sc -= dist(q, r) * 1.5;                                // stay central
      if (d === p.dir) sc += 2;
      const o = others.find(o => o.q === q && o.r === r);
      if (o) { const beyond = s.tiles.get(key(q + DIRS[d][0], r + DIRS[d][1])); sc += beyond ? -3 : 25; }  // shove him off an edge
      for (const o2 of others) if (dist(o2.q - q, o2.r - r) === 1) sc -= (o && o.id === o2.id) ? 0 : 6;   // a rival could step there too (bounce = stand still = fall)   // do not stand next to rivals
    }
    sc += rnd() * 2;
    if (sc > bs) { bs = sc; best = d; }
  }
  if (rnd() < mistake) best = Math.floor(rnd() * 6);
  return best;
}
const CR = CRACK;

// how many distinct tiles can still be walked onto within 12 steps from (q,r), respecting crumble timers
function room(s, q, r) {
  let seen = new Set([key(q, r)]), front = [[q, r]], n = 0;
  for (let k = 1; k <= 12; k++) {
    const nx = [];
    for (const [a, b] of front) for (const d of DIRS) {
      const x = a + d[0], y = b + d[1], kk = key(x, y); if (seen.has(kk)) continue;
      const t = s.tiles.get(kk); if (!t || (t.life >= 0 && t.life - k < 2)) continue;
      seen.add(kk); nx.push([x, y]); n++;
    }
    front = nx; if (!front.length) break;
  }
  return Math.min(n, 60);
}

// Full bot decision: a heading 0..5, or 6+heading to DASH (see sim.js DASH_CD) when that would shove a rival.
// Reads only the state and uses no extra randomness beyond botHeading, so it stays deterministic and lockstep-safe.
export function botAction(s, id, rnd, mistake = 0.08) {
  const h = botHeading(s, id, rnd, mistake);
  const p = s.players[id]; if (!p.alive || p.cd > 0) return h;
  let bestD = -1, bestV = 0;
  for (let d = 0; d < 6; d++) {
    // the dash lands where we stand after the normal step along d, plus one more tile: rival on that second tile
    const q1 = p.q + DIRS[d][0], r1 = p.r + DIRS[d][1], q2 = q1 + DIRS[d][0], r2 = r1 + DIRS[d][1];
    const t1 = s.tiles.get(key(q1, r1)), t2 = s.tiles.get(key(q2, r2));
    if (!t1 || !t2) continue;
    if (t2.life >= 0 && t2.life <= 3) continue;                 // would land on a tile about to vanish
    const v = s.players.find(o => o.alive && o.id !== id && o.q === q2 && o.r === r2);
    if (!v) continue;
    const beyond = s.tiles.get(key(q2 + DIRS[d][0], r2 + DIRS[d][1]));
    const val = beyond ? 1 : 4;                                 // shoving off the edge beats a plain shove
    if (val > bestV) { bestV = val; bestD = d; }
  }
  if (bestD >= 0 && rnd() > mistake) return 6 + bestD;
  return h;
}

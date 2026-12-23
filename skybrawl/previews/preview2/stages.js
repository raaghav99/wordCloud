// The six stages. Metres; x to the right, y up; the main ground is at y = 0. solid = walls and floor, soft = thin platform (jump through from below, press down to drop).
const S = (x0, x1, top, bottom) => ({ x0, x1, top, bottom }), P = (x, y, w, mv) => ({ x, y, w, ...mv });
export const STAGES = {
  meadow: { name: 'Meadow', solid: [S(-12, 12, 0, -5)], soft: [P(-7, 3.2, 5), P(7, 3.2, 5), P(0, 6.3, 5.5)] },
  ruins: { name: 'Ruins', solid: [S(-10, 10, 0, -7)], soft: [P(-14, 1.8, 3.6), P(14, 1.8, 3.6), P(0, 3.9, 5, { ax: 6, T: 9 })] },
  canyon: { name: 'Canyon', solid: [S(-14, -2.6, 0, -9), S(2.6, 14, 0, -9)], soft: [P(0, 2.4, 4.4, { ay: 2.2, T: 7 }), P(-9, 3.2, 4.4), P(9, 3.2, 4.4)] },
  snow: { name: 'Snow', slip: 0.22, solid: [S(-11, 11, 0, -8)], soft: [P(-5.6, 3.2, 4.4), P(5.6, 3.2, 4.4)] },
  harbour: { name: 'Harbour', solid: [S(-14, 14, 0, -3), S(-2.4, 2.4, 2.2, 0)], soft: [P(-9, 3.3, 4.6), P(9, 3.3, 4.6), P(0, 6, 4.4)] },
  castle: { name: 'Castle', solid: [S(-8, 8, 0, -7), S(-15.4, -11.6, 2, -3), S(11.6, 15.4, 2, -3)], soft: [P(0, 3.6, 6)] } };
export const STAGE_IDS = Object.keys(STAGES), BLAST = { l: -26, r: 26, t: 20, b: -14 };
export function readStage(id) {
  const s = STAGES[id], solid = s.solid.map(o => ({ ...o })), inside = (x, y) => solid.some(o => x > o.x0 && x < o.x1 && y < o.top && y > o.bottom), edges = [];
  for (const o of solid) for (const side of [-1, 1]) { const x = side < 0 ? o.x0 : o.x1; if (![-0.6, -1.4, -2.1].some(d => inside(x + side * 0.6, o.top + d)) && !inside(x + side * 0.6, o.top - 2.6)) edges.push({ x, y: o.top, side }); }   // corners one can hang from
  const spawn = id === 'canyon' ? [-8, 8, -11.5, 11.5] : id === 'castle' ? [-5, 5, -13.5, 13.5] : id === 'harbour' ? [-8, 8, -4.5, 4.5] : [-7, 7, -2.6, 2.6];
  return { id, slip: s.slip || 1, solid, soft: s.soft.map(p => ({ ax: 0, ay: 0, T: 8, ...p, x0: p.x, y0: p.y, dx: 0, dy: 0 })), edges, spawn: spawn.map(x => ({ x, y: Math.max(...solid.filter(o => x > o.x0 && x < o.x1).map(o => o.top)) })) };
}

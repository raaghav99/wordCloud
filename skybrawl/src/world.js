/* ===== Sky Brawl · stages and painted backgrounds ===== */
const STAGES = [
  {
    id: 'ruins', name: 'Sunlit Ruins',
    solids: [{ x1: -450, x2: 450, y1: 0, y2: 170 }],
    softs: [{ cx: -250, w: 210, y: -190 }, { cx: 250, w: 210, y: -190 }, { cx: 0, w: 220, y: -365 }],
    spawn: [-300, 300, -120, 120], respawn: { x: 0, y: -470 }, blast: { l: -1450, r: 1450, t: -1100, b: 820 },
    sky: ['#4aa9de', '#8fd3ec', '#d9f1ee', '#fff0c9'], sun: { x: .74, y: .27, r: .55, col: '255,244,208' },
    ridges: [{ col: '#9cc9d4', base: .66, amp: .16, par: .03, f: 1.4, s: 1 }, { col: '#79b0be', base: .73, amp: .15, par: .07, f: 2.1, s: 2 }, { col: '#4f8c9c', base: .83, amp: .13, par: .13, f: 3.1, s: 3 }],
    isles: '#86b6c3', cloud: ['255,255,255', .62], amb: 'petal', haze: '255,240,205',
    rock: ['#8f8672', '#6a6355', '#3d3a36'], grass: ['#8fd45a', '#4ea03c'], stone: ['#c9bfa7', '#8d846f', '#5d5648'], glow: '120,230,255',
    music: 0
  },
  {
    id: 'dusk', name: 'Ember Isles',
    solids: [{ x1: -690, x2: -200, y1: 0, y2: 150 }, { x1: 200, x2: 690, y1: 0, y2: 150 }],
    softs: [{ cx: 0, w: 190, y: -120, amp: 190, sp: .09 }, { cx: -470, w: 200, y: -205 }, { cx: 470, w: 200, y: -205 }],
    spawn: [-500, 500, -330, 330], respawn: { x: 0, y: -470 }, blast: { l: -1500, r: 1500, t: -1100, b: 820 },
    sky: ['#1d3f55', '#9a6a62', '#f08c5e', '#ffd48c'], sun: { x: .5, y: .62, r: .7, col: '255,214,150' },
    ridges: [{ col: '#7d5c62', base: .7, amp: .15, par: .03, f: 1.3, s: 4 }, { col: '#4b4350', base: .77, amp: .14, par: .07, f: 2.0, s: 5 }, { col: '#26323f', base: .86, amp: .12, par: .13, f: 3.2, s: 6 }],
    isles: '#5e4d58', cloud: ['255,170,120', .7], amb: 'ember', haze: '255,196,130',
    rock: ['#6b5a55', '#4a3e3d', '#262124'], grass: ['#c8b45a', '#7e7a3a'], stone: ['#b8a898', '#7c6e66', '#4a403e'], glow: '255,170,90',
    music: 1
  }];

function setupStage(st) {
  for (const p of st.softs) { p.cx0 = p.cx; p.x1 = p.cx - p.w / 2; p.x2 = p.cx + p.w / 2; p.dx = 0; }
  return st;
}
function stageStep(st, t) {
  for (const p of st.softs) if (p.amp) { const nc = p.cx0 + Math.sin(t * p.sp * TAU) * p.amp; p.dx = nc - p.cx; p.cx = nc; p.x1 = nc - p.w / 2; p.x2 = nc + p.w / 2; }
}
/* seamless 1-D ridge noise, 4096 period */
const RIDGE = {};
function ridgeFn(layerSeed) {
  if (!RIDGE[layerSeed]) { let s = layerSeed * 7919 + 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; RIDGE[layerSeed] = [1, 2, 3, 5, 8, 13].map(k => ({ k, a: 1 / Math.pow(k, .9), p: r() * TAU })); }
  const w = RIDGE[layerSeed]; return u => { let v = 0, n = 0; for (const o of w) { v += Math.sin(u * o.k * TAU / 5 + o.p) * o.a; n += o.a; } return (v / n + 1) * .5; };
}

function shadowY(x, y) { const st = G.stage; let best = 1e9; for (const s of st.solids) if (x > s.x1 - 6 && x < s.x2 + 6 && s.y1 >= y - 6 && s.y1 < best) best = s.y1; for (const p of st.softs) if (x > p.x1 && x < p.x2 && p.y >= y - 6 && p.y < best) best = p.y; return best; }

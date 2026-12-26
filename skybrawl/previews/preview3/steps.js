// One picture of an online match: how many steps are computed, when my buttons are read, and how a correction glides in instead of jumping.
// Nothing is drawn here, so the network test (rooms/tests/net.test.mjs) runs exactly what players run. The same file in Sky Brawl and Brawl Arena.
/** side = name of the second direction in the rules ('y' or 'z'); far = a correction bigger than this is shown at once */
export function createSteps({ DT, DELAY, side, far }) {
  const P = 'p' + side, O = 'o' + side;
  return {
    /** G.acc = time not yet computed; views() = what is drawn: v.u the fighter, v.px.. its place one step ago, v.ox.. what is left of a correction. press() gives my buttons to the match, known() after the match may have changed its fighters */
    run(G, views, s, dt, speed, { press, known = () => {}, done = () => {} }) {
      const lag = s.sure - s.frame; G.acc += dt * speed; if (lag > 12) G.acc += DT * Math.min(6, lag - 6); let n = 0;
      while (G.acc >= DT && n++ < 9) {
        G.acc -= DT; const t0 = performance.now(), p = s.p[s.me]; if (p?.human && p.known < s.frame + DELAY) press();
        const was = new Map(); for (const v of views()) was.set(v, [v.u.x, v.u[side]]); s.redo(); known();
        for (const v of views()) { const w = was.get(v), a = w ? w[0] - v.u.x : 0, b = w ? w[1] - v.u[side] : 0; if (Math.hypot(a, b) < far) { v.ox = (v.ox || 0) + a; v[O] = (v[O] || 0) + b; } v.px = v.u.x; v[P] = v.u[side]; }
        const ok = s.advance(); known(); done(); G.stepMs = Math.max((G.stepMs || 0) * 0.99, performance.now() - t0); if (!ok) { G.acc = 0; break; }
      }
      if (n > 9) G.acc = 0; const e = Math.exp(-dt * 14); for (const v of views()) { v.ox = (v.ox || 0) * e; v[O] = (v[O] || 0) * e; }
    },
    /** where it is drawn; k = how much of the newest step has passed */
    place(v, k) { const u = v.u, j = Math.hypot(u.x - v.px, u[side] - v[P]) > 3 ? 1 : k; v.x = v.px + (u.x - v.px) * j + (v.ox || 0); v[side] = v[P] + (u[side] - v[P]) * j + (v[O] || 0); } };
}

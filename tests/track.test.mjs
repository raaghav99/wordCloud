// Track geometry (all themes) and guard rails.
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startEnv, openGame, noErrors, ROOT } from './helpers.mjs';

// HALF_W / BARRIER are not on the debug hook: read them from world.js so the tests follow the source.
const worldSrc = fs.readFileSync(path.join(ROOT, 'world.js'), 'utf8');
const HALF_W = +worldSrc.match(/export const HALF_W = (\d+(?:\.\d+)?)/)[1];
const BARRIER = HALF_W + +worldSrc.match(/export const BARRIER = HALF_W \+ (\d+(?:\.\d+)?)/)[1];

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());

describe('track geometry', () => {
  for (const t of [0, 1, 2]) {
    test(`theme ${t}: N samples, unit tangents, orthogonal normals, closed loop, sane spacing, no self-overlap`, async () => {
      const r = await g.ev((sr, t) => {
        sr.buildWorld(t);
        const { pts, tans, nors, spacing } = sr.track, N = sr.N, out = { N, counts: [pts.length, tans.length, nors.length], theme: sr.track.theme.name, idx: sr.track.idx, spacing };
        let nan = 0, badTan = 0, badNor = 0, minStep = 1e9, maxStep = 0, turnMax = 0;
        for (let i = 0; i < N; i++) {
          const p = pts[i], q = pts[(i + 1) % N], tg = tans[i], nr = nors[i];
          if (![p.x, p.z, tg.x, tg.z, nr.x, nr.z].every(Number.isFinite)) nan++;
          if (Math.abs(Math.hypot(tg.x, tg.z) - 1) > 1e-3) badTan++;
          if (Math.abs(tg.x * nr.x + tg.z * nr.z) > 1e-3) badNor++;
          const st = Math.hypot(p.x - q.x, p.z - q.z); minStep = Math.min(minStep, st); maxStep = Math.max(maxStep, st);
          const t2 = tans[(i + 1) % N]; turnMax = Math.max(turnMax, Math.abs(Math.atan2(tg.x * t2.z - tg.z * t2.x, tg.x * t2.x + tg.z * t2.z)));
        }
        out.nan = nan; out.badTan = badTan; out.badNor = badNor; out.minStep = minStep; out.maxStep = maxStep; out.turnMax = turnMax;
        out.closeGap = Math.hypot(pts[0].x - pts[N - 1].x, pts[0].z - pts[N - 1].z);
        // non-adjacent samples (more than 20 samples apart along the loop) must stay clear of each other
        let minFar = 1e9, at = null;
        for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
          if (Math.min(j - i, N - (j - i)) <= 20) continue;
          const d = Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z); if (d < minFar) { minFar = d; at = [i, j]; }
        }
        out.minFar = minFar; out.minFarAt = at;
        return out;
      }, t);
      assert.equal(r.idx, t); assert.ok(r.theme);
      assert.deepEqual(r.counts, [700, 700, 700], 'pts/tans/nors must have N=700 entries');
      assert.equal(r.nan + r.badTan + r.badNor, 0, `bad samples: nan=${r.nan} nonUnitTangent=${r.badTan} nonOrthogonalNormal=${r.badNor}`);
      assert.ok(r.closeGap <= r.maxStep * 1.5, `loop not closed: gap between last and first sample = ${r.closeGap.toFixed(2)} (max step ${r.maxStep.toFixed(2)})`);
      assert.ok(r.minStep > 0.5 * r.spacing && r.maxStep < 2 * r.spacing, `uneven spacing: step ${r.minStep.toFixed(2)}..${r.maxStep.toFixed(2)}, mean ${r.spacing.toFixed(2)}`);
      assert.ok(r.spacing > 1 && r.spacing < 6, 'track.spacing sane: ' + r.spacing);
      assert.ok(r.turnMax < 0.6, `tangent changes ${r.turnMax.toFixed(3)} rad between consecutive samples (kink)`);
      assert.ok(r.minFar >= 2 * BARRIER, `track passes itself too closely: samples ${r.minFarAt} are ${r.minFar.toFixed(1)} apart, need >= 2*BARRIER = ${2 * BARRIER} (guard rails would overlap)`);
    });
  }
});

describe('track curvature', () => {
  // The road is a ribbon of half-width HALF_W around the centre line: if the corner radius is smaller than HALF_W the inner edge folds over itself.
  for (const t of [0, 1, 2]) {
    const opts = t === 2 ? { todo: 'KNOWN BUG: theme 2 (Neon Night) has a hairpin around sample ~328 with centre-line radius ~8.7 < HALF_W (10): the inner road edge / barrier fold over. Loosen the control points near [-120,100],[-170,30] or lower the scale.' } : {};
    test(`theme ${t}: tightest corner radius is at least HALF_W (${HALF_W}) so the road ribbon does not fold`, opts, async () => {
      const r = await g.ev((sr, t) => {
        sr.buildWorld(t);
        const { tans, spacing } = sr.track, N = sr.N; let m = 0, at = 0;
        for (let i = 0; i < N; i++) { const a = tans[i], b = tans[(i + 1) % N], tu = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)); if (tu > m) { m = tu; at = i; } }
        return { radius: spacing / m, at };
      }, t);
      assert.ok(r.radius >= HALF_W, `tightest corner (around sample ${r.at}) has radius ${r.radius.toFixed(2)} < HALF_W ${HALF_W}`);
    });
  }
});

describe('guard rails', () => {
  for (const t of [0, 1, 2]) {
    test(`track ${t + 1}: cars launched outward past the barrier (both sides, many places) are put back inside and slowed`, async () => {
      await g.reset({ track: t });
      await g.race();
      const r = await g.ev((sr, B) => {
        const { player, track, N } = sr, bad = [];
        let worst = 0;
        const nearest = () => { let m = 1e9; for (const p of track.pts) m = Math.min(m, Math.hypot(player.x - p.x, player.z - p.z)); return m; };
        for (let i = 15; i < N; i += 55) for (const side of [1, -1]) {
          const p = track.pts[i], n = track.nors[i], out = B + 3;
          player.x = p.x + n.x * side * out; player.z = p.z + n.z * side * out;
          player.h = Math.atan2(-n.z * side, n.x * side);      // nose pointing outward
          player.vx = n.x * side * 45; player.vz = n.z * side * 45; player.vf = 45; player.idx = i; player.prog = i; player.hitT = 0;
          const v0 = Math.hypot(player.vx, player.vz);
          window.__tick(1, 50);
          const d = nearest(), v1 = Math.hypot(player.vx, player.vz);
          worst = Math.max(worst, d);
          if (![player.x, player.z, player.vx, player.vz, player.h].every(Number.isFinite)) bad.push(`NaN at sample ${i} side ${side}`);
          else if (d > B + 1e-6) bad.push(`sample ${i} side ${side}: ended ${d.toFixed(2)} from the centre line`);
          else if (!(v1 < v0)) bad.push(`sample ${i} side ${side}: speed not reduced (${v0} -> ${v1.toFixed(1)})`);
        }
        return { bad, worst };
      }, BARRIER);
      assert.deepEqual(r.bad, [], `barrier is at ${BARRIER}:\n` + r.bad.join('\n'));
      noErrors(g, assert);
    });
  }

  test('driving into the wall for 3 s at full throttle stays inside the barrier with finite state', async () => {
    await g.race();
    await g.place(100, { speed: 30, lat: BARRIER - 3 });
    await g.ev(sr => { const { player, track } = sr, n = track.nors[100]; player.h = Math.atan2(-n.z, n.x) - 0.15; });  // aim at the right-hand wall
    await g.down('ArrowUp');
    const r = await g.ev(sr => {
      const { player, track } = sr; let maxD = 0, nan = false;
      for (let k = 0; k < 60; k++) {
        window.__tick(1, 50);
        const i = player.idx, d = Math.hypot(player.x - track.pts[i].x, player.z - track.pts[i].z); maxD = Math.max(maxD, d);
        if (![player.x, player.z, player.vx, player.vz, player.h, player.vf].every(Number.isFinite)) nan = true;
      }
      return { maxD, nan };
    });
    assert.ok(!r.nan, 'NaN');
    assert.ok(r.maxD <= BARRIER + 1e-6, `left the barrier: ${r.maxD}`);
  });
});

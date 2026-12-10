// Babylon.js + Havok version (main2/): boots, the car drives, guard rails stop it; main1/ points at the three.js game.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startEnv, ROOT } from './helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

test('vendored Babylon / Havok files and the shared car model exist', () => {
  for (const f of ['vendor/babylon/babylon.js', 'vendor/babylon/babylonjs.loaders.min.js', 'vendor/babylon/HavokPhysics_umd.js', 'vendor/babylon/HavokPhysics.wasm', 'assets/car.glb', 'main2/game.js', 'main2/index.html'])
    assert.ok(fs.existsSync(path.join(ROOT, f)), f + ' missing');
});

test('main1/ sends visitors to the three.js game', () => {
  const html = fs.readFileSync(path.join(ROOT, 'main1/index.html'), 'utf8');
  assert.match(html, /url=\.\.\//); assert.match(html, /location\.replace\('\.\.\/'\)/);
});

test('main2: loads on every track without errors, car drives, rail holds it, no NaN', async () => {
  const page = await env.browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/GL Driver|ReadPixels/.test(m.text())) errors.push(m.text()); });
  try {
    await page.goto(env.base + '/main2/index.html#debug');
    await page.waitForFunction(() => window.__b2 && window.__b2.S.mode !== 'loading', null, { timeout: 60000 });
    for (let t = 0; t < 3; t++) {
      const r = await page.evaluate(async t => {
        const B = window.__b2; B.switchTrack(t); await new Promise(r => setTimeout(r, 300));
        const out = { pts: B.track.pts.length, mode: B.S.mode };
        B.S.mode = 'racing'; B.keys.ArrowUp = true; await new Promise(r => setTimeout(r, 2500)); B.keys.ArrowUp = false;
        const v = B.body.getLinearVelocity(); out.speed = Math.hypot(v.x, v.z);
        // fire the car at the left rail
        const i = 100, pt = B.track.pts[i], l = B.track.lefts[i];
        B.chassis.position.set(pt.x + l.x * 4, 0.27, pt.z + l.z * 4);
        B.chassis.rotationQuaternion = BABYLON.Quaternion.RotationAxis(BABYLON.Vector3.Up(), -Math.atan2(l.z, l.x));
        B.keys.ArrowUp = true; B.body.setLinearVelocity(new BABYLON.Vector3(l.x * 40, 0, l.z * 40));
        let maxd = 0; for (let k = 0; k < 30; k++) { await new Promise(r => setTimeout(r, 100)); const c = B.chassis.position; maxd = Math.max(maxd, (c.x - pt.x) * l.x + (c.z - pt.z) * l.z); }
        B.keys.ArrowUp = false; const c = B.chassis.position;
        out.maxd = maxd; out.nan = [c.x, c.y, c.z].some(Number.isNaN); return out;
      }, t);
      assert.equal(r.pts, 700, 'track ' + t); assert.ok(r.speed > 3, `track ${t}: car should accelerate (speed ${r.speed})`);
      assert.ok(r.maxd < 15.7, `track ${t}: car crossed the guard rail (${r.maxd})`); assert.equal(r.nan, false);
    }
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

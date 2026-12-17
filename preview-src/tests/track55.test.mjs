// Preview 55: Calm cam also removes the camera shake (nitro / off-track / kerb / hit).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('calm cam stops the camera shake; normal cam still shakes', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race(); await g.sim(1);
  const spread = a => Math.max(...a) - Math.min(...a);
  await g.ev(sr => { sr.settings.calm = false; });
  let a = []; for (let k = 0; k < 6; k++) { await g.ev(sr => { sr.camera.userData.hit = 1; }); await g.tick(1); a.push(await g.ev(sr => sr.camera.position.x)); }
  await g.ev(sr => { sr.settings.calm = true; });
  let b = []; for (let k = 0; k < 6; k++) { await g.ev(sr => { sr.camera.userData.hit = 1; }); await g.tick(1); b.push(await g.ev(sr => sr.camera.position.x)); }
  // with the car nearly still, the camera follows smoothly: shake adds ~±0.5 per frame, calm adds none
  assert.ok(spread(a) > spread(b), `normal ${spread(a).toFixed(3)} vs calm ${spread(b).toFixed(3)}`);
  await g.close(); await env.close();
});

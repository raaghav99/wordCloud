// Preview 42: speed unit (km/h / mph) and Calm camera (no speed zoom, no swing) in Settings; both are saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('mph switch changes the speedometer; calm camera keeps the FOV still; both persist', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  await g.down('ArrowUp'); await g.sim(6);
  const kmh = +(await g.ev(() => document.getElementById('speed').textContent.match(/\d+/)[0]));
  assert.ok(kmh > 20, 'driving ' + kmh);
  await g.ev(sr => { sr.settings.unit = 'mph'; }); await g.tick(3);
  const txt = await g.ev(() => document.getElementById('speed').textContent);
  assert.match(txt, /mph/); const mph = +txt.match(/\d+/)[0]; assert.ok(mph < kmh * 0.75 && mph > kmh * 0.4, `${mph} mph vs ${kmh} km/h`);
  await g.ev(sr => { const p = sr.player; p.vf = 45; p.vx = 45 * Math.cos(p.h); p.vz = -45 * Math.sin(p.h); }); await g.sim(0.6);
  const fovFast = await g.ev(sr => sr.camera.fov);
  await g.ev(sr => { sr.settings.calm = true; const p = sr.player; p.vf = 45; p.vx = 45 * Math.cos(p.h); p.vz = -45 * Math.sin(p.h); }); await g.sim(1.5);
  const fovCalm = await g.ev(sr => sr.camera.fov);
  assert.ok(fovCalm < fovFast - 1.5 && Math.abs(fovCalm - 54) < 0.5, `calm FOV ${fovCalm} vs ${fovFast}`);
  // the ☰ panel buttons flip and save
  await g.ev(() => { document.getElementById('calmbtn').click(); document.getElementById('unitbtn').click(); });
  const saved = await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')));
  assert.equal(saved.calm, false); assert.equal(saved.unit, 'kmh');
  await g.close(); await env.close();
});

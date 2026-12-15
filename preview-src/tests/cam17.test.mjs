// Preview 17: camera choice (Chase / Far / Bumper), and the settings that were not saved (difficulty, vibration).
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(async () => { await g.reset(); await g.ev(sr => { sr.settings.cam = 'chase'; }); });

// where the camera is, in the car's frame: back (m behind the car), up (m), side
const camPos = () => g.ev(sr => { const p = sr.player, c = sr.camera.position, fx = Math.cos(p.h), fz = -Math.sin(p.h), dx = c.x - p.x, dz = c.z - p.z;
  return { fwd: dx * fx + dz * fz, up: c.y, vis: p.mesh.visible, fov: sr.camera.fov }; });

describe('camera choice', () => {
  test('the ☰ button and the C key cycle Chase → Far → Bumper → Chase, and the choice is saved', async () => {
    const lab = () => g.ev(() => document.getElementById('cambtn').textContent);
    assert.match(await lab(), /Chase/);
    await g.ev(() => document.getElementById('cambtn').click());
    assert.match(await lab(), /Far/); assert.equal(await g.ev(sr => sr.settings.cam), 'far');
    await g.page.keyboard.press('KeyC');
    assert.match(await lab(), /Bumper/);
    assert.equal(await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')).cam), 'bumper');
    await g.page.keyboard.press('KeyC');
    assert.match(await lab(), /Chase/);
  });
  test('Far sits further back and higher than Chase', async () => {
    await g.race(); await g.place(40, { speed: 20 }); await g.sim(1.5); const a = await camPos();
    await g.ev(sr => sr.cycleCam()); await g.place(40, { speed: 20 }); await g.sim(1.5); const b = await camPos();
    assert.ok(a.fwd < -5 && b.fwd < a.fwd - 2.5, `chase ${a.fwd.toFixed(1)}, far ${b.fwd.toFixed(1)}`);
    assert.ok(b.up > a.up + 0.8, `chase ${a.up.toFixed(2)} m up, far ${b.up.toFixed(2)}`);
    assert.equal(b.vis, true);
  });
  test('Bumper: the camera rides on the nose, low, with no lag; your own car is not drawn', async () => {
    await g.ev(sr => { sr.settings.cam = 'bumper'; }); await g.race(); await g.place(40, { speed: 40 }); await g.sim(0.5);
    const c = await camPos();
    assert.ok(c.fwd > 1 && c.fwd < 2.5 && c.up < 1.3, JSON.stringify(c));
    assert.equal(c.vis, false);
    assert.equal(await g.ev(sr => sr.ais.some(a => a.mesh.visible)), true, 'the rivals are still drawn');
  });
  test('after the flag (and in the garage) your car is shown again', async () => {
    await g.ev(sr => { sr.settings.cam = 'bumper'; }); await g.race(); await g.sim(0.3);
    assert.equal((await camPos()).vis, false);
    await g.ev(sr => { sr.player.finished = true; sr.state.mode = 'finished'; }); await g.sim(0.2);
    assert.equal((await camPos()).vis, true, 'finish orbit');
    await g.reset(); await g.ev(sr => { sr.settings.cam = 'bumper'; }); await g.race(); await g.sim(0.2);
    await g.ev(sr => sr.toggleGarage(true)); await g.tick(3);
    assert.equal((await camPos()).vis, true, 'garage');
    await g.ev(sr => sr.toggleGarage(false));
  });
  test('difficulty, vibration and camera are written to the saved settings', async () => {
    await g.ev(sr => { sr.settings.diff = 'hard'; sr.settings.haptics = false; sr.cycleCam(); });
    const s = await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')));
    assert.equal(s.diff, 'hard'); assert.equal(s.haptics, false); assert.equal(s.cam, 'far');
  });
  test('no browser errors', () => noErrors(g, assert));
});

// Preview 25: touch sliders instead of arrow buttons: steering = left-right slider, gas / brake = up-down slider.
// How far you slide = how much; letting go springs back to the middle.
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1, size: { width: 900, height: 420 } }); await g.ev(() => { document.getElementById('touch').style.display = 'flex'; }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());
const box = id => g.page.locator('#' + id).boundingBox();
const drag = async (id, fx, fy) => { const b = await box(id), cx = b.x + b.width / 2, cy = b.y + b.height / 2; await g.page.mouse.move(cx, cy); await g.page.mouse.down(); await g.page.mouse.move(cx + fx * b.width / 2, cy + fy * b.height / 2); };

describe('touch sliders', () => {
  test('the arrow buttons are gone; a wide steering slider and a tall gas/brake slider are there', async () => {
    const r = await g.ev(() => ({ arrows: document.querySelectorAll('#touch button[data-k=left], #touch button[data-k=right], #touch button[data-k=gas], #touch button[data-k=brake]').length }));
    assert.equal(r.arrows, 0); const s = await box('steerpad'), t = await box('thrpad');
    assert.ok(s.width > s.height * 2, 'steering is horizontal'); assert.ok(t.height > t.width * 1.8, 'gas/brake is vertical');
  });
  test('steering: a little slide = a little steer, all the way = full lock; letting go centres it', async () => {
    await g.race(); await g.place(40, { speed: 20 });
    await drag('steerpad', -0.3, 0); const small = await g.ev(sr => sr.pad.steer);
    await g.page.mouse.move(0, 0); await g.page.mouse.up();
    await drag('steerpad', -1, 0); const full = await g.ev(sr => sr.pad.steer);
    assert.ok(small > 0.15 && small < 0.7, 'left a little: ' + small); assert.equal(full, 1, 'full left');
    await g.sim(0.5); assert.ok((await g.ev(sr => sr.player.steer)) > 0.8, 'the car steers left');
    await g.page.mouse.up(); assert.equal(await g.ev(sr => sr.pad.steer), 0, 'springs back');
    await drag('steerpad', 1, 0); assert.equal(await g.ev(sr => sr.pad.steer), -1, 'full right'); await g.page.mouse.up();
  });
  test('gas / brake: up accelerates (more up = faster), down brakes; letting go = neither', async () => {
    const run = async fy => { await g.reset(); await g.race(); await g.place(40, { speed: 0 }); await drag('thrpad', 0, fy); await g.sim(0.3); const v = await g.ev(sr => sr.player.vf); await g.page.mouse.up(); return v; };
    const half = await run(-0.45), full = await run(-1);
    assert.ok(half > 3 && full > half * 1.2, `half up ${half.toFixed(1)} m/s, full up ${full.toFixed(1)} m/s`);
    await g.reset(); await g.race(); await g.place(40, { speed: 30 }); await drag('thrpad', 0, 1); await g.sim(0.4);
    const c = await g.ev(sr => [sr.pad.thr, sr.player.braking]); assert.ok(c[0] <= -0.9 && c[1], 'down = brake ' + c);
    await g.page.mouse.up(); assert.equal(await g.ev(sr => sr.pad.thr), 0);
  });
  test('no console errors', () => { noErrors(g, assert); });
});

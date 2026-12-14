// Preview 14: race feel. Start lights, lap banner, position pop-up, garage gearing warning, vibration setting.
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => {
  env = await startEnv();
  g = await openGame(env, { track: 1, initScripts: [[() => { window.__buzz = 0; Object.defineProperty(navigator, 'vibrate', { value: () => { window.__buzz++; return true; }, configurable: true }); }, null]] });
});
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());

const cls = id => g.ev((sr, id) => document.getElementById(id).className, id);

describe('start lights', () => {
  test('red lights fill up during the countdown, turn green at GO, then go away', async () => {
    const lit = () => g.ev(() => document.querySelectorAll('#lights i.lit').length);
    await g.tick(2);   // countdown just started
    assert.match(await cls('lights'), /\bon\b/); const a = await lit();
    await g.sim(1.5); const b = await lit();
    assert.ok(a >= 1 && b > a && b <= 5, `lights ${a} -> ${b}`);
    await g.sim(1.6);   // GO
    assert.equal(await g.ev(sr => sr.state.mode), 'racing');
    assert.match(await cls('lights'), /\bgo\b/);
    await g.sim(1.2);
    assert.doesNotMatch(await cls('lights'), /\bon\b/);
  });
});

describe('lap banner', () => {
  test('a finished lap shows its time; the next faster lap shows a green minus', async () => {
    await g.race();
    await g.ev(sr => sr.lapBanner(1, 62.5, null, false));
    assert.match(await cls('lapban'), /\bon\b/);
    assert.match(await g.ev(() => document.getElementById('lapban').textContent), /LAP 1\s+1:02\.500/);
    await g.ev(sr => sr.lapBanner(2, 61.9, -0.6, true));
    const html = await g.ev(() => document.getElementById('lapban').innerHTML);
    assert.match(html, /class="good">−0\.600/); assert.match(html, /NEW BEST LAP/);
    await g.sim(3.2);
    assert.doesNotMatch(await cls('lapban'), /\bon\b/, 'the banner goes away after ~3 s');
  });
  test('crossing the line in a race shows it for real', async () => {
    await g.race();
    await g.ev(sr => { sr.player.started = true; sr.player.lapStart = sr.state.raceTime - 50; sr.player.prog = sr.N + 1; });
    await g.tick(1);
    assert.equal(await g.ev(sr => sr.player.lap), 1);
    assert.match(await g.ev(() => document.getElementById('lapban').textContent), /LAP 1/);
  });
});

describe('position pop-up', () => {
  test('moving up shows a green ▲ with the new place (after it holds for 0.4 s)', async () => {
    await g.race(); await g.place(100, { speed: 0, prog: 100 }); await g.ev(sr => { sr.player.started = true; });
    await g.ev(sr => { sr.ais.forEach(a => { a.prog = sr.player.prog + 400; }); }); await g.tick(4);
    assert.equal(await g.ev(sr => sr.rank()), 4);
    await g.ev(sr => { sr.ais.forEach(a => { a.prog = sr.player.prog - 400; }); }); await g.tick(2);
    assert.doesNotMatch(await cls('poschg'), /\bon\b/, 'not yet: it must hold 0.4 s');
    await g.ev(sr => { sr.ais.forEach(a => { a.prog = sr.player.prog - 400; }); }); await g.tick(10);
    assert.match(await cls('poschg'), /\bon\b.*\bgood\b/);
    assert.match(await g.ev(() => document.getElementById('poschg').textContent), /▲ 1st/);
  });
});

describe('garage', () => {
  test('a short final drive warns that it caps the top speed (the "stuck at ~150 km/h" case); the default does not', async () => {
    const txt = gearing => g.ev((sr, v) => { sr.build.gearing = v; sr.renderStats(); return document.getElementById('gstats').textContent; }, gearing);
    assert.match(await txt(0), /tops out at 1[45]\d km\/h/);
    assert.doesNotMatch(await txt(0.5), /tops out/);
    await g.ev(sr => { sr.toggleGarage(true); }); 
    const near = v => g.ev((sr, v) => { const i = [...document.querySelectorAll('#gopts .grow')].find(r => /Final drive/.test(r.textContent)).querySelector('input'); i.value = v; i.dispatchEvent(new Event('input')); return document.getElementById('gearwarn').textContent; }, v);
    assert.match(await near(0), /capped at 1[45]\d km\/h/, 'the warning shows right under the slider');
    assert.equal(await near(50), '');
    await g.ev(sr => sr.toggleGarage(false));
  });
});

describe('vibration setting', () => {
  test('on by default; switched off in Settings, the phone is not buzzed', async () => {
    const n0 = await g.ev(sr => { sr.buzz(20); return window.__buzz; });
    assert.ok(n0 >= 1);
    await g.ev(sr => { sr.openMenu && sr.openMenu(); document.getElementById('mlocal').click(); document.getElementById('mhapt').click(); });
    assert.equal(await g.ev(sr => sr.settings.haptics), false);
    assert.equal(await g.ev(() => document.getElementById('mhapt').textContent), 'Off');
    const n1 = await g.ev(sr => { sr.buzz(20); return window.__buzz; });
    assert.equal(n1, n0);
    await g.ev(() => document.getElementById('mhapt').click());
    assert.equal(await g.ev(sr => sr.settings.haptics), true);
  });
  test('no errors', () => noErrors(g, assert));
});

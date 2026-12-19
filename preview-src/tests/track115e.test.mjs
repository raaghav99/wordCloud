// Preview 115 final review (v190): the ☰ pause stays consistent (track / weather change, P, gamepad Start, restart), the help card holds the race,
// Online from a race vs the AI leaves that race, the computer's ☰ list scrolls, online-only ☰ buttons, the clean phone race screen
// (owner: "screen as clear as possible on a phone, buttons easy for a simple two-thumb player"), garage sliders, settings tiles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview115' ? test : test.skip;
const st = g => g.ev(sr => ({ paused: sr.isPaused(), mode: sr.state.mode, open: document.getElementById('tracks').classList.contains('open'), note: getComputedStyle(document.getElementById('hambnote')).display !== 'none', box: document.getElementById('pausebox').style.display === 'flex', help: document.getElementById('helpbox').style.display === 'flex', rt: sr.state.raceTime }));

t('☰: a track or weather change and a restart leave no stuck pause note; P and Start never leave the ☰ open under a pause', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } });
  try {
    await g.race(); await g.sim(1);
    await g.page.click('#hamb'); await g.tick(1);
    let s = await st(g); assert.deepEqual([s.paused, s.open, s.note], [true, true, true], 'the ☰ pauses with the note');
    await g.page.click('#tracks button[data-i]:not(.on)'); await g.tick(1);
    s = await st(g); assert.deepEqual([s.paused, s.open, s.note, s.mode], [false, false, false, 'countdown'], 'new track: no note, not paused');
    await g.page.click('#hamb'); await g.ev(() => document.querySelector('#tracks button[data-w="rain"]').click()); await g.tick(1);
    s = await st(g); assert.deepEqual([s.paused, s.open, s.note], [false, false, false], 'weather change: no note, not paused');
    // restart (R / 1-4 keys) with the ☰ still open: the new race waits too, and goes on once the ☰ closes
    await g.page.click('#hamb'); await g.ev(sr => sr.resetRace(0)); await g.tick(1);
    s = await st(g); assert.deepEqual([s.paused, s.open, s.note], [true, true, true], 'restart under the open ☰ stays paused');
    await g.page.click('#hamb'); await g.tick(1);
    s = await st(g); assert.deepEqual([s.paused, s.open, s.note], [false, false, false]);
    await g.race();
    // P with the ☰ open: the ☰ closes, the pause menu shows, P again resumes
    await g.page.click('#hamb'); await g.page.keyboard.press('KeyP'); await g.tick(1);
    s = await st(g); assert.deepEqual([s.paused, s.open, s.note, s.box], [true, false, false, true], 'P: pause menu, ☰ closed');
    await g.page.keyboard.press('KeyP'); await g.tick(1);
    s = await st(g); assert.deepEqual([s.paused, s.box], [false, false], 'P again resumes');
    // gamepad Start (togglePause(false)) with the ☰ open: resumes AND closes the ☰ (before: the race ran under the open ☰ and its note)
    await g.page.click('#hamb'); await g.tick(1); await g.ev(sr => sr.togglePause(false)); await g.tick(1);
    s = await st(g); assert.deepEqual([s.paused, s.open, s.note], [false, false, false]);
  } finally { await g.close(); await env.close(); }
});

t('How to play holds a race vs the AI and lets it go when closed; from the pause menu it goes back there', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } });
  try {
    await g.race(); await g.sim(1);
    await g.page.click('#hamb'); await g.page.click('#helpbtn'); await g.tick(1);
    let s = await st(g); assert.deepEqual([s.help, s.paused, s.open, s.note], [true, true, false, false], 'help shown, race held, ☰ closed');
    const t0 = s.rt; await g.sim(1); assert.equal((await st(g)).rt, t0, 'the clock stands still');
    await g.page.keyboard.press('KeyX'); await g.tick(1);
    s = await st(g); assert.deepEqual([s.help, s.paused, s.box], [false, false, false], 'closed: the race goes on');
    await g.sim(1); assert.ok((await st(g)).rt > t0, 'the clock runs again');
    await g.page.keyboard.press('KeyH'); await g.tick(1); s = await st(g); assert.deepEqual([s.help, s.paused], [true, true], 'H: help + hold');
    await g.page.mouse.click(640, 360); await g.tick(1); s = await st(g); assert.deepEqual([s.help, s.paused], [false, false], 'a tap closes and resumes');
    await g.page.keyboard.press('KeyP'); await g.page.keyboard.press('KeyH'); await g.tick(1);
    s = await st(g); assert.deepEqual([s.help, s.box], [true, true]);
    await g.page.keyboard.press('Escape'); await g.tick(1);
    s = await st(g); assert.deepEqual([s.help, s.box, s.paused], [false, true, true], 'back to the pause menu');
  } finally { await g.close(); await env.close(); }
});

t('🌐 Online from a race vs the AI ends that race first; ✕ goes to the start menu', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } });
  try {
    await g.race(); await g.sim(1);
    await g.page.click('#hamb'); await g.page.click('#onlinebtn'); await g.tick(1);
    const r = await g.ev(sr => ({ mode: sr.state.mode, panel: document.getElementById('mp').style.display, paused: sr.isPaused(), menu: document.getElementById('menu').style.display }));
    assert.deepEqual(r, { mode: 'menu', panel: 'flex', paused: false, menu: 'none' });
    await g.page.click('#mpclose'); await g.tick(1);
    assert.deepEqual(await g.ev(sr => [sr.state.mode, document.getElementById('menu').style.display]), ['menu', 'flex']);
  } finally { await g.close(); await env.close(); }
});

t('computer: the ☰ list with ⚙ Options open stays inside the screen and scrolls to 🏠 Main menu (1366x768, 1280x720)', async () => {
  const env = await startEnv();
  for (const [w, h] of [[1366, 768], [1280, 720]]) {
    const g = await openGame(env, { track: 1, size: { width: w, height: h } });
    try {
      await g.race(); await g.page.click('#hamb'); await g.page.click('#morebtn'); await g.tick(1);
      const r = await g.ev(() => { const e = document.getElementById('tracks'), b = e.getBoundingClientRect(); return { bottom: b.bottom, oy: getComputedStyle(e).overflowY, sh: e.scrollHeight, ch: e.clientHeight }; });
      assert.ok(r.bottom <= h, `panel bottom ${r.bottom} inside ${h}`); assert.equal(r.oy, 'auto');
      await g.ev(() => { const e = document.getElementById('tracks'); e.scrollTop = e.scrollHeight; });
      const m = await g.ev(() => { const b = document.getElementById('menubtn').getBoundingClientRect(); const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { inside: b.bottom <= innerHeight && b.top >= 0, hit: hit && hit.id }; });
      assert.deepEqual(m, { inside: true, hit: 'menubtn' }, `${w}x${h}: Main menu reachable`);
    } finally { await g.close(); }
  }
  await env.close();
});

t('online: the ☰ hides track, weather and pause (they do nothing there) and Online during an online race', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } });
  try {
    await g.race();
    const vis = () => g.ev(() => ({ track: [...document.querySelectorAll('#tracks button[data-i]')].some(b => b.offsetParent), pause: !!document.getElementById('pausebtn').offsetParent, online: !!document.getElementById('onlinebtn').offsetParent, menu: !!document.getElementById('menubtn').offsetParent }));
    await g.page.click('#hamb'); await g.tick(1);
    assert.deepEqual(await vis(), { track: true, pause: true, online: true, menu: true }, 'offline: all there');
    await g.page.click('#hamb');
    await g.ev(sr => { sr.mp.on = true; sr.mp.inRace = true; });
    await g.ev(() => document.getElementById('hamb').click()); await g.tick(1);
    const on = await vis();
    await g.ev(() => document.getElementById('hamb').click());
    await g.ev(sr => { sr.mp.on = false; sr.mp.inRace = false; });
    assert.deepEqual(on, { track: false, pause: false, online: false, menu: true }, 'online race: only what works');
  } finally { await g.close(); await env.close(); }
});

t('phone race screen: no Tilt / Auto pills, Reset only when stuck, every button inside the screen and clear of the speedometer', async () => {
  const env = await startEnv();
  for (const [w, h, gb] of [[640, 300, 'manual'], [740, 360, 'auto'], [844, 390, 'manual']]) {
    const g = await openGame(env, { mobile: true, size: { width: w, height: h }, seed: { 'sr:build2': { gearbox: gb } } });
    try {
      await g.race(); await g.sim(0.5);
      const lay = () => g.ev(() => {
        const R = e => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
        const btns = [...document.querySelectorAll('#touch button')].filter(e => e.checkVisibility() && e.getBoundingClientRect().width > 0).map(e => ({ id: e.id || e.dataset.k, ...R(e) }));
        return { btns, speed: R(document.getElementById('speed')), mini: R(document.getElementById('mini')), W: innerWidth, H: innerHeight };
      });
      const ov = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;
      const r = await lay();
      const ids = r.btns.map(b => b.id);
      assert.ok(!ids.includes('tiltbtn') && !ids.includes('autobtn') && !ids.includes('backbtn'), `${w}x${h}: only driving buttons: ${ids}`);
      assert.equal(ids.includes('shiftup'), gb === 'manual');
      for (const b of r.btns) assert.ok(b.l >= 0 && b.t >= 0 && b.r <= r.W + 0.5 && b.b <= r.H + 0.5, `${w}x${h} ${gb}: ${b.id} inside the screen ${JSON.stringify(b)}`);
      for (const b of r.btns) assert.ok(!ov(b, r.speed), `${w}x${h}: speedometer clear of ${b.id}`);
      assert.ok(!ov(r.speed, r.mini), `${w}x${h}: speedometer clear of the map`);
      for (let i = 0; i < r.btns.length; i++) for (let j = i + 1; j < r.btns.length; j++) assert.ok(!ov(r.btns[i], r.btns[j]), `${r.btns[i].id} / ${r.btns[j].id} do not overlap`);
      const gas = r.btns.find(b => b.id === 'gas'), right = r.btns.find(b => b.id === 'right');
      assert.ok(gas.r - gas.l >= 80 && right.r - right.l >= 80, 'gas and steering are big targets');
      // stuck (stopped after driving): the red Reset shows inside the screen; a tap puts the car back and it goes away
      await g.ev(sr => { sr.player.started = true; sr.player.dist = 100; }); await g.sim(3.2);
      const back = await g.ev(() => { const e = document.getElementById('backbtn'), b = e.getBoundingClientRect(); return { shown: e.checkVisibility(), inside: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight }; });
      assert.deepEqual(back, { shown: true, inside: true }, `${w}x${h}: Reset shows when stuck`);
      await g.page.tap('#backbtn'); await g.tick(2);
      assert.equal(await g.ev(() => document.getElementById('backbtn').checkVisibility()), false, 'gone after the reset');
      assert.ok(await g.ev(sr => sr.player.vf) > 3, 'the car rolls again');
    } finally { await g.close(); }
  }
  await env.close();
});

t('phone: minimal HUD by default; Auto accelerate and Tilt in ☰ → Options; the grid tip says tap ↺ Reset (no T key)', async () => {
  const env = await startEnv();
  const g = await openGame(env, { mobile: true, size: { width: 740, height: 360 } });
  try {
    await g.race();
    assert.equal(await g.ev(() => getComputedStyle(document.querySelector('#info .hst')).display), 'none', 'no timing tower on a phone');
    await g.page.tap('#hamb'); await g.page.tap('#morebtn'); await g.tick(1);
    assert.match(await g.ev(() => document.getElementById('hautobtn').textContent), /Auto accelerate: off/);
    assert.equal(await g.ev(() => !!document.getElementById('htiltbtn').offsetParent), true, 'tilt switch on a phone');
    await g.page.tap('#hautobtn'); await g.tick(1);
    assert.equal(await g.ev(sr => sr.settings.auto), true);
    assert.equal((await st(g)).paused, false, 'the option closes the ☰ and the race goes on');
    await g.page.tap('#hamb'); await g.tick(1);
    assert.match(await g.ev(() => document.getElementById('hautobtn').textContent), /Auto accelerate: on/);
    await g.page.tap('#hamb');
    const tips = [];
    for (let i = 0; i < 6; i++) { await g.ev(sr => sr.resetRace(0)); await g.tick(1); tips.push(await g.ev(() => document.getElementById('warn').textContent)); }
    assert.ok(!tips.some(x => /T puts you/.test(x)) && tips.some(x => /tap ↺ Reset/.test(x)), tips.join(' | '));
  } finally { await g.close(); }
  const d = await openGame(env, { track: 1, size: { width: 1280, height: 720 } });
  try { assert.deepEqual(await d.ev(() => [!!document.getElementById('htiltbtn'), !!document.getElementById('hautobtn')]), [false, true], 'computer: no tilt switch'); } finally { await d.close(); await env.close(); }
});

t('phone garage: the sliders fit their column (740x360, 844x390); settings: the whole tile switches; the garage turntable never idles', async () => {
  const env = await startEnv();
  for (const [w, h] of [[740, 360], [844, 390]]) {
    const g = await openGame(env, { mobile: true, size: { width: w, height: h } });
    try {
      await g.race(); await g.ev(sr => sr.toggleGarage(true)); await g.tick(2);
      // the panel must not scroll sideways, and every slider row (label · slider · label) ends inside the panel's visible area
      const r = await g.ev(() => { const gb = document.querySelector('#garage .gbox'), gr = gb.getBoundingClientRect(), right = gr.left + gb.clientLeft + gb.clientWidth;
        return { side: gb.scrollWidth - gb.clientWidth, rows: [...document.querySelectorAll('#gopts .sl')].map(s => { const b = s.getBoundingClientRect(), hi = s.lastElementChild.getBoundingClientRect(); return { over: s.scrollWidth - s.clientWidth, out: Math.round(Math.max(b.right, hi.right) - right) }; }) }; });
      assert.ok(r.rows.length > 0, 'sliders found');
      assert.ok(r.side <= 1, `${w}x${h}: the garage panel does not scroll sideways (${r.side} px)`);
      for (const x of r.rows) assert.ok(x.over <= 1 && x.out <= 1, `${w}x${h}: slider row fits ${JSON.stringify(r.rows)}`);
    } finally { await g.close(); }
  }
  const m = await openGame(env, { menu: true, mobile: true, size: { width: 740, height: 360 } });
  try {
    await m.ev(() => document.getElementById('mlocal').click()); await m.tick(1);
    const before = await m.ev(sr => !!sr.settings.auto);
    await m.ev(() => { const t = document.getElementById('mauto').closest('.set'); t.querySelector('div').click(); }); await m.tick(1);
    assert.equal(await m.ev(sr => !!sr.settings.auto), !before, 'a tap on the tile text switches Auto');
    assert.equal(await m.ev(() => document.getElementById('mauto').textContent), before ? 'Off' : 'On');
    await m.ev(() => document.getElementById('mgarage').click()); await m.tick(1);
    assert.deepEqual(await m.ev(sr => [sr.state.mode, sr.state.paused, sr.menuIdle(performance.now() + 120000)]), ['menu', true, false], 'garage open from the settings page: no idle stop');
  } finally { await m.close(); await env.close(); }
});

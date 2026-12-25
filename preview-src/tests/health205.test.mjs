// UI6: the car's health at a glance. UI7: what the loading screens say.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

describe('car health and loading texts', () => {
  let env; before(async () => { env = await startEnv(); }); after(async () => { await env.close(); });
  const look = g => g.ev(() => { const e = document.getElementById('carhp'), r = e.getBoundingClientRect(), hit = ['mini', 'speed', 'nitro', 'nitrolbl', 'info', 'hamb', 'touch'].flatMap(i => i === 'touch' ? [...document.querySelectorAll('#touch button')] : [document.getElementById(i)]).filter(x => { const q = x.getBoundingClientRect(); return q.width && getComputedStyle(x).visibility !== 'hidden' && q.left < r.right - 1 && q.right > r.left + 1 && q.top < r.bottom - 1 && q.bottom > r.top + 1; }).map(x => x.id || x.dataset.k);
    return { w: r.width, h: r.height, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, hit, pct: +e.querySelector('b').textContent.replace('%', ''), is: e.dataset.is, bar: new DOMMatrix(e.querySelector('i i').style.transform || 'none').a, fs: parseFloat(getComputedStyle(e.querySelector('b')).fontSize), shake: e.classList.contains('hit') }; });
  const hurt = (g, d) => g.ev((sr, d) => { sr.player.damage = d; }, d).then(() => g.sim(0.1)).then(() => look(g));
  it('UI6: whole = full and green, then yellow, then red and almost empty; it jumps at a hit and not when repaired', async () => {
    const g = await openGame(env, { size: { width: 1280, height: 720 } }); try {
      await g.race(); let s = await look(g); assert.deepEqual([s.pct, s.is, s.bar, s.shake], [100, 'good', 1, false]); assert.ok(s.w >= 140 && s.h >= 36 && s.fs >= 18, JSON.stringify(s));
      s = await hurt(g, 0.1); assert.deepEqual([s.pct, s.is, s.shake], [75, 'good', true]); assert.ok(Math.abs(s.bar - 0.75) < 0.01); s = await hurt(g, 0.2); assert.deepEqual([s.pct, s.is], [50, 'worn']); s = await hurt(g, 0.32); assert.deepEqual([s.pct, s.is], [20, 'bad']);
      s = await hurt(g, 0.4); assert.equal(s.pct, 5, 'the weakest a normal race allows'); s = await hurt(g, 0.9); assert.equal(s.pct, 5); await g.ev(sr => sr.resetRace(sr.track.idx)); await g.sim(0.2); s = await look(g); assert.equal(s.pct, 100);
    } finally { await g.close(); }
  });
  it('UI6: a real crash moves it', async () => {
    const g = await openGame(env, {}); try { await g.race(); await g.place(60, { lat: 8 }); await g.ev(sr => { const p = sr.player, n = sr.track.nors[60]; p.h = Math.atan2(-n.z, n.x); p.vx = n.x * 40; p.vz = n.z * 40; p.vf = 40; }); await g.sim(0.6); const s = await look(g); assert.ok(s.pct < 100, JSON.stringify(s)); } finally { await g.close(); }
  });
  for (const [w, h] of [[640, 300], [740, 340], [915, 412], [568, 320]]) it(`UI6: phone ${w}x${h}: big enough, on the screen, on top of nothing`, async () => {
    const g = await openGame(env, { size: { width: w, height: h }, mobile: true }); try { await g.race(); const s = await look(g); assert.ok(s.inside, JSON.stringify(s)); assert.deepEqual(s.hit, []); assert.ok(s.w >= 84 && s.h >= 30 && s.fs >= 12, JSON.stringify(s)); } finally { await g.close(); }
  });
  it('UI7: loading: cars, then tracks, no counting', async () => {
    const seen = []; const ctx = await env.browser.newContext({ viewport: { width: 640, height: 360 } }), p = await ctx.newPage(); try {
      await p.exposeFunction('__said', t => { seen.push(t); }); await p.addInitScript(() => { new MutationObserver(() => { for (const e of document.querySelectorAll('.ltxt')) if (e.textContent !== e.__t) { e.__t = e.textContent; window.__said(e.textContent); } }).observe(document, { subtree: true, childList: true, characterData: true }); });
      await p.goto(`${env.base}/index.html#debug`); await p.waitForFunction(() => window.__sr && window.__sr.state.mode === 'menu', null, { timeout: 60000 });
      assert.ok(seen.includes('Cars are loading'), seen.join('|')); assert.ok(seen.includes('Tracks are loading'), seen.join('|')); assert.ok(!seen.some(t => /\d/.test(t)), seen.join('|'));
    } finally { await ctx.close(); }
  });
});

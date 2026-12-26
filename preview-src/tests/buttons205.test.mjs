// Preview 205: how the phone's driving buttons look. Rule UI9 in ACCEPTANCE.md. (Where they are: UI5, wild205.)
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=low', mobile: true, size: { width: 844, height: 390 } }); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); }); after(() => env.close());
const all = () => g.ev(() => [...document.querySelectorAll('#touch button[data-k]')].filter(b => b.checkVisibility()).map(b => { const r = b.getBoundingClientRect(), s = getComputedStyle(b), w = b.querySelector('em'); return { k: b.dataset.k, at: [r.x, r.y, r.width, r.height].map(Math.trunc).join(), bg: s.backgroundColor, ink: s.color, icon: b.querySelector('use')?.getAttribute('href'), seen: [getComputedStyle(b.querySelector('use')).stroke, getComputedStyle(b.querySelector('use')).color], drawn: b.querySelector('svg').getBoundingClientRect().width, word: w && w.textContent, wink: w && getComputedStyle(w).color, fits: b.scrollWidth <= b.clientWidth && (!w || w.getBoundingClientRect().width < r.width - 8) }; }));
const rgba = c => { const v = c.match(/[\d.]+/g).map(Number); return v.length < 4 ? [...v, 1] : v; }, over = (c, g) => { const [r, gr, b, a] = rgba(c); return [r, gr, b].map(v => v * a + g * (1 - a)); };
const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
it('UI9: the same places and sizes as always; each button has its own picture, the four on the right a word', async () => {
  const b = await all(); assert.deepEqual(Object.fromEntries(b.map(x => [x.k, x.at])), { left: '29,296,84,84', right: '125,296,84,84', drift: '474,312,68,68', nitro: '554,312,68,68', brake: '634,296,84,84', gas: '730,296,84,84' });
  assert.equal(new Set(b.map(x => x.icon)).size, 6); assert.ok(b.every(x => x.drawn > 24 && x.fits && x.seen[0] === x.seen[1]), JSON.stringify(b)); assert.deepEqual(b.map(x => x.word), [null, null, 'DRIFT', 'NITRO', 'BRAKE', 'GAS']);
});
it('UI9: readable on white sand, grey road and at night, also while pressed', async () => {
  for (const on of [false, true]) { await g.ev((sr, on) => { for (const b of document.querySelectorAll('#touch button[data-k]')) { b.style.transition = 'none'; b.classList.toggle('on', on); } }, on); for (const x of await all()) for (const ground of [255, 128, 0]) { const bg = over(x.bg, ground), i = contrast(over(x.ink, ground), bg), w = x.word ? contrast(over(x.wink, ground), bg) : 9; assert.ok(i >= 3 && w >= 4.5, `${x.k} pressed ${on} ground ${ground}: picture ${i.toFixed(1)}, word ${w.toFixed(1)}`); } }
  await g.ev(() => { for (const b of document.querySelectorAll('#touch button[data-k]')) b.classList.remove('on'); });
});
it('UI9: the ring is the tank; empty = dim; a finger on the picture itself presses the button', async () => {
  const ring = async n => { await g.ev((sr, n) => { sr.player.nitro = n; sr.updateHud(0.016); }, n); return g.ev(() => { const r = document.querySelector('#touch .ring'); return [+r.style.getPropertyValue('--n'), r.parentNode.classList.contains('empty'), r.parentNode.checkVisibility()]; }); };
  assert.deepEqual(await ring(1), [1, false, true]); assert.deepEqual(await ring(0.5), [0.52, false, true]); assert.deepEqual(await ring(0), [0, true, true]);
  for (const k of ['left', 'right', 'drift', 'nitro', 'brake', 'gas']) assert.equal(await g.ev((sr, k) => { const b = [...document.querySelectorAll(`#touch [data-k=${k}]`)].find(q => q.checkVisibility()), r = b.querySelector('svg').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; }, k), true, k);
  noErrors(g, assert);
});

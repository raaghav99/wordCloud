// UI11: "Bug or idea". The real desk (server/desk/worker.js) with a small database in memory, first alone, then behind the real settings page.
import { describe, it, before, after } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { DatabaseSync } from 'node:sqlite'; import { register } from 'node:module';
import { startEnv, openGame } from './helpers.mjs';
register(new URL('./fixtures/cf-loader.mjs', import.meta.url)); const { default: worker, Desk, clean } = await import('../server/desk/worker.js');
function makeDesk(o = {}) {
  const db = new DatabaseSync(':memory:'), exec = (q, ...a) => { const s = db.prepare(q); if (/^\s*SELECT/i.test(q)) { const r = s.all(...a); return { toArray: () => r, one: () => r[0] }; } const r = s.run(...a); return { rowsWritten: Number(r.changes), toArray: () => [] }; };
  const d = new Desk({ storage: { sql: { exec } } }, {}); return { d, env: { OPEN: '1', DESK_KEY: 'k'.repeat(40), DESK: { idFromName: n => n, get: () => d }, ...o } };
}
const at = 'https://desk.dev', J = (path, body, h = {}) => new Request(at + path, body === undefined ? { headers: h } : { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { Origin: 'https://raaghav99.github.io', ...h } });
const ask = async (env, ...a) => { const r = await worker.fetch(J(...a), env); return { status: r.status, ...(await r.json()) }; }, KEY = { Authorization: 'Bearer ' + 'k'.repeat(40) };

describe('the desk', () => {
  it('UI11: a report comes in, is answered, and only its sender can read the answer', async () => {
    const { env } = makeDesk(), a = await ask(env, '/new', { kind: 'bug', text: 'The car falls through the bridge', track: 3, car: 'raijin', build: 'p205-545', name: 'Asha', extra: { x: 1 } }, { 'CF-Connecting-IP': 'a' }); assert.match(a.id, /^[a-z0-9]{20}$/);
    const all = (await ask(env, '/desk?open=1', undefined, KEY)).list; assert.equal(all.length, 1); assert.deepEqual(JSON.parse(all[0].facts), { device: 'other', build: 'p205-545', track: '3', car: 'raijin' }, 'only the known facts, never a name or an address');
    assert.equal((await ask(env, '/desk', { id: a.id, state: 'fixed', reply: 'In version 546' }, KEY)).ok, true); const m = (await ask(env, '/mine?ids=' + a.id)).list; assert.equal(m[0].state, 'fixed'); assert.equal(m[0].reply, 'In version 546'); assert.equal('facts' in m[0], false);
    assert.deepEqual((await ask(env, '/mine?ids=' + 'x'.repeat(20) + ',%27%20OR%201=1')).list, []); assert.equal((await ask(env, '/desk?open=1', undefined, KEY)).list.length, 0, 'answered: no longer open');
  });
  it('UI11: a report is deleted for good when its player asks, only with the key', async () => {
    const { env } = makeDesk(), [a, b] = [await ask(env, '/new', { kind: 'bug', text: 'please delete this one' }), await ask(env, '/new', { kind: 'idea', text: 'this one stays here' })];
    assert.equal((await ask(env, '/desk', { id: a.id, remove: true })).status, 401); assert.equal((await ask(env, '/desk', { id: "x' OR 1=1", remove: true }, KEY)).status, 400);
    assert.equal((await ask(env, '/desk', { id: a.id, remove: true }, KEY)).ok, true); assert.equal((await ask(env, '/desk', { id: a.id, remove: true }, KEY)).ok, false, 'already gone');
    assert.deepEqual((await ask(env, '/desk', undefined, KEY)).list.map(r => r.id), [b.id]); assert.deepEqual((await ask(env, '/mine?ids=' + a.id)).list, []);
  });
  it('UI11: strangers cannot read or answer; other sites, long, short and strange texts are refused', async () => {
    const { env } = makeDesk(), ok = { kind: 'bug', text: 'long enough text' };
    assert.equal((await ask(env, '/desk')).status, 401); assert.equal((await ask(env, '/desk', undefined, { Authorization: 'Bearer x' })).status, 401); assert.equal((await ask({ ...env, DESK_KEY: undefined }, '/desk', undefined, { Authorization: 'Bearer undefined' })).status, 401);
    let i = 0; const st = async (b, h) => (await ask(env, '/new', b, { 'CF-Connecting-IP': 'b' + i++, ...h })).status;
    assert.equal(await st(ok, { Origin: 'https://evil.dev' }), 403); assert.equal(await st(ok, { Origin: 'https://sculta-racer.evil.dev' }), 403); assert.equal(await st({ ...ok, text: 'short' }), 400); assert.equal(await st({ ...ok, text: 'x'.repeat(601) }), 400); assert.equal(await st({ ...ok, kind: 'spam' }), 400); assert.equal(await st('no json'), 400); assert.equal(await st('null'), 400); assert.equal(await st({ ...ok, text: 'x'.repeat(7000) }), 413);
    assert.equal(await st(ok), 200); assert.equal((await ask({ ...env, OPEN: '0' }, '/new', ok)).status, 503); assert.equal(clean('a\u202eb\u0000c\n\n\n\nd   e'), 'a b c\n\nd e');
  });
  it('UI11: five in ten minutes from one place, 300 a day in all; old reports are deleted', async () => {
    const { env, d } = makeDesk(), one = ip => ask(env, '/new', { kind: 'idea', text: 'a longer jump please' }, { 'CF-Connecting-IP': ip }); for (let i = 0; i < 5; i++) assert.equal((await one('c')).status, 200); assert.equal((await one('c')).status, 429); assert.equal((await one('d')).status, 200);
    const old = await d.add('bug', 'an old one', '{}', Date.now() - 130 * 86400_000); assert.equal(d.mine([old]).length, 1); for (let i = 0; i < 294; i++) await d.add('bug', 'many', '{}'); assert.equal(d.mine([old]).length, 0); assert.equal((await one('e')).status, 503);
  });
});
describe('the page in the settings', () => {
  let env, srv, d, off = false; before(async () => { env = await startEnv(); const k = makeDesk(); d = k.d;
    srv = http.createServer(async (q, r) => { if (off) return q.socket.destroy(); const c = []; for await (const x of q) c.push(x); const a = await worker.fetch(new Request('http://x' + q.url, { method: q.method, headers: q.headers, ...(c.length ? { body: Buffer.concat(c) } : {}) }), k.env); r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(Buffer.from(await a.arrayBuffer())); }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); });
  after(async () => { srv.close(); await env.close(); });
  it('UI11: write, send, read the answer; without a connection the text stays; what a player wrote is never page code', async () => {
    const g = await openGame(env, { track: 1, menu: true, size: { width: 794, height: 361 }, query: `desk=http://127.0.0.1:${srv.address().port}` }), p = g.page, msg = () => p.evaluate(() => document.querySelector('.dmsg').textContent), until = (f, a) => p.waitForFunction(f, a, { timeout: 8000, polling: 100 });
    const open = () => p.evaluate(() => { document.getElementById('msetbtn').click(); [...document.querySelectorAll('#stabs button')].find(b => b.textContent === 'Bug or idea').click(); }), send = () => p.evaluate(() => document.querySelector('.dsend').click());
    try {
      await open(); await send(); await until(() => /a little more/.test(document.querySelector('.dmsg').textContent)); await p.fill('.desk textarea', 'Car stuck <img src=x onerror=alert(1)> at the wall'); await p.keyboard.press('Space'); assert.match(await p.inputValue('.desk textarea'), /wall $/, 'the space key types');
      off = true; await send(); await until(() => /No connection/.test(document.querySelector('.dmsg').textContent)); await p.evaluate(() => document.getElementById('sclose').click()); await open(); assert.match(await p.inputValue('.desk textarea'), /Car stuck/, 'the text is still there'); off = false;
      await send(); await until(() => /Thank you/.test(document.querySelector('.dmsg').textContent)); await until(() => document.querySelectorAll('.dlist li').length === 1); assert.equal(await p.inputValue('.desk textarea'), ''); assert.equal(await p.evaluate(() => document.querySelectorAll('.dlist img').length), 0);
      const r = d.all(true)[0]; assert.equal(r.kind, 'bug'); const f = JSON.parse(r.facts); assert.ok(f.build && f.track && f.car, r.facts); d.answer(r.id, 'fixed', 'Load the page again'); await p.evaluate(() => document.getElementById('sclose').click()); await open(); await until(() => /^FixedCar stuck.*Load the page again$/.test(document.querySelector('.dlist').textContent)); assert.equal(await msg(), '');
      const w = await p.evaluate(() => { const b = document.querySelector('.dsend').getBoundingClientRect(), s = document.querySelector('.sbox').getBoundingClientRect(); return { seen: b.bottom <= s.bottom && b.height >= 40, side: document.documentElement.scrollWidth <= innerWidth }; }); assert.deepEqual(w, { seen: true, side: true }, 'Send is visible on a small phone');
      if (process.env.DESK_SHOT) await p.screenshot({ path: process.env.DESK_SHOT });
    } finally { await g.close(); }
  });
});

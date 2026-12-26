// POST /event: only known events, small, from this site, switched by LOG_EVENTS, and never more than the per-minute limit.
import test from 'node:test'; import assert from 'node:assert/strict'; import { register } from 'node:module';
register(new URL('./fixtures/cf-loader.mjs', import.meta.url)); const { makeWorker } = await import('../server/worker.js');
const w = makeWorker(() => new Response('static')), out = []; for (const k of ['log', 'error']) { const f = console[k]; console[k] = (...a) => (a[0] && a[0].src === 'game' ? out.push([k, a[0]]) : f(...a)); }
const post = (b, env = { LOG_EVENTS: '1' }, h = {}) => w.fetch(new Request('https://x.dev/event', { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: { Origin: 'https://x.dev', ...h } }), env);
test('ON14: the network events are known to the server', async () => { for (const ev of ['net_slow', 'net_race', 'car_jump']) await post({ ev, ping: 240 }); assert.equal(out.length, 3); assert.equal(out[0][1].ping, 240); out.length = 0; });
test('events: accepted, filtered, limited', async () => {
  assert.equal((await post({ ev: 'slowed_with_gas', from: 180, bad: { a: 1 } })).status, 204); assert.equal(out.length, 1); assert.equal(out[0][1].from, 180); assert.equal(out[0][1].bad, undefined);
  await post({ ev: 'js_error', msg: 'x' }); assert.equal(out[1][0], 'error');
  for (const [b, e, h] of [[{ ev: 'other' }], ['not json'], [{ ev: 'race_start' }, { LOG_EVENTS: '0' }], [{ ev: 'race_start' }, undefined, { Origin: 'https://evil.dev' }], [{ ev: 'race_start', p: 'x'.repeat(3000) }]]) assert.equal((await post(b, e, h)).status, 204);
  assert.equal(out.length, 2); for (let i = 0; i < 400; i++) await post({ ev: 'race_start' }); assert.ok(out.length <= 602 && out.length >= 290);
  assert.equal(await (await w.fetch(new Request('https://x.dev/preview/'), {})).text(), 'static');
});

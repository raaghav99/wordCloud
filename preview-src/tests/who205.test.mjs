// UI10: who is counted as a player. events.js runs here with a small stand-in for the browser.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const at = ['../events.js', '../../preview205/events.js'].map(f => new URL(f, import.meta.url)).find(f => fs.existsSync(f));   // the test copy has the preview in its root
const SRC = fs.readFileSync(at, 'utf8').replace(/^export /gm, '');
function visit({ store = {}, search = '', webdriver = false, blocked = false, day = '2026-12-27' } = {}) {
  const sent = [], L = { getItem: k => { if (blocked) throw new Error('blocked'); return store[k] ?? null; }, setItem: (k, v) => { if (blocked) throw new Error('blocked'); store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  class Day extends Date { constructor(...a) { super(...(a.length ? a : [day + 'T12:00:00Z'])); } }
  const log = new Function('location', 'navigator', 'localStorage', 'sessionStorage', 'document', 'addEventListener', 'fetch', 'Date', SRC + '\nreturn logEvent;')(
    { hostname: 'game.dev', search }, { webdriver, sendBeacon: (u, s) => { sent.push(JSON.parse(s)); return true; } }, L, { getItem: () => null, setItem() {}, removeItem() {} }, { addEventListener() {} }, () => {}, () => Promise.resolve(), Day);
  log('race_start', { car: 'raijin' }); return sent[0];
}
test('UI10: new on the first day, back on another day, the same day counts once', () => {
  const store = {}; assert.equal(visit({ store }).days, 1); assert.equal(visit({ store }).days, 1);
  assert.equal(visit({ store, day: '2026-12-28' }).days, 2); assert.equal(visit({ store, day: '2027-01-03' }).days, 3);
  store['sr:days'] = 'broken'; assert.equal(visit({ store }).days, 1);
});
test('UI10: a player is not marked; test programs and our own devices are', () => {
  const store = {}; assert.equal('test' in visit({ store }), false); assert.equal(visit({ webdriver: true }).test, true);
  assert.equal(visit({ store, search: '?mine=1' }).test, true); assert.equal(visit({ store }).test, true, 'stays marked'); assert.equal('test' in visit({ store, search: '?mine=0' }), false); assert.equal('test' in visit({ store }), false);
});
test('UI10: blocked storage: the note is still sent, with less in it; nothing in it follows a person', () => {
  const b = visit({ blocked: true }); assert.equal(b.ev, 'race_start'); assert.equal('days' in b, false);
  const store = {}, a = visit({ store }), c = visit({ store }); assert.notEqual(a.sid, c.sid); assert.deepEqual(Object.keys(a).sort(), ['build', 'car', 'days', 'ev', 'sid']);
});

// The picker of suites: nothing in the game may be without a suite, and what it leaves out must really have nothing to do with the change.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync } from 'node:fs';
import { PARTS, FILES, ALWAYS, pick, suitesOf, differ, fullList, need, remember, isGreen } from './affected.mjs';
const full = fullList(), root = new URL('../../', import.meta.url), ls = d => readdirSync(new URL(d, root));
test('every part and file of the game is in the map, and the map has no old names', () => {
  for (const f of ls('preview-src/game/')) assert.ok(PARTS[f.replace('.js', '')], `${f} is not in PARTS: add it with the suites that look at it`);
  for (const f of ls('preview205/')) assert.notEqual(suitesOf('preview205/' + f, full), null, `${f} is not in FILES`);
  for (const p of Object.keys(PARTS)) assert.ok(ls('preview-src/game/').includes(p + '.js'), p); for (const f of Object.keys(FILES)) assert.ok(ls('preview205/').includes(f), f);
});
test('every suite of the full set is chosen by something, and every name is a real suite', () => {
  const named = new Set([...ALWAYS, ...Object.values({ ...PARTS, ...FILES }).flatMap(s => s.split(' ')), ...suitesOf('server/room.js', full)]); assert.deepEqual([...named].filter(s => !full.includes(s)), []); assert.deepEqual(full.filter(s => !named.has(s)), []);
});
test('a small change runs a few suites, always with the two general ones; no change runs none', () => {
  const r = pick(['preview-src/game/51-net-watch.js'], full); assert.deepEqual([...r].sort(), ['events', 'game202', 'mp-client', 'monkey205', 'netslow205'].sort());
  assert.deepEqual(pick([], full), []); assert.deepEqual(pick(['preview205/game.js', 'preview-src/README.md'], full), []);
});
test('an unknown file or the shared test helpers mean the full set', () => { for (const f of ['preview205/new.js', 'preview-src/game/99-new.js', 'preview-src/tests/helpers.mjs']) { assert.equal(pick(['preview205/keylog.js', f], full).length, full.length, f); } });
test('the three real failures of v541 (2026-12-26) would have been found', () => {
  assert.ok(pick(['preview-src/game/33-finish-results.js'], full).includes('ko205')); assert.ok(pick(['preview205/ui.css'], full).includes('ui202')); assert.ok(pick(['preview-src/game/32-player-step.js'], full).includes('game202'));
});
test('a changed test runs itself', () => assert.deepEqual(pick(['preview-src/tests/nos205.test.mjs'], full), ['nos205']));
test('changed, new and removed files are all seen', () => assert.deepEqual(differ({ a: '1', b: '1', c: '1' }, { a: '1', b: '2', d: '1' }), ['b', 'c', 'd']));
test('every suite remembers its own last game: after a repair only the red ones and those that look at the repair run again', () => {
  const css = 'preview205/ui.css', net = 'preview-src/game/51-net-watch.js', a = { [css]: '1', [net]: '1' }, green = full.filter(s => s !== 'ko205'); let m = remember({}, a, green, full);
  assert.deepEqual(Object.keys(need(m, a, full)), ['ko205']); assert.equal(m.full, undefined);
  const b = { ...a, [css]: '2' }, n = Object.keys(need(m, b, full)); assert.ok(n.includes('ko205') && n.includes('ui202') && !n.includes('netslow205') && !n.includes('fps205'), n.join());
  m = remember(m, b, n, full); assert.deepEqual(need(m, b, full), {}); assert.equal(m.full, undefined, 'never the whole set in one run');
  assert.ok(Object.keys(need(m, { ...b, [net]: '2' }, full)).includes('netslow205')); assert.ok(need(m, a, full).ko205, 'back to the old file: it never passed with that');
  m = remember(m, b, full, full); assert.ok(m.full); assert.equal(Object.keys(m.games).length, 1, 'old games are forgotten');
});
test('red, empty or cut off logs are never green', () => { assert.ok(isGreen('ℹ pass 3\nℹ fail 0\nℹ cancelled 0')); for (const l of ['', 'ℹ pass 3\nℹ fail 1', 'ℹ pass 0\nℹ fail 0', 'ℹ pass 3', 'ℹ pass 3\nℹ fail 0\nℹ cancelled 1']) assert.ok(!isGreen(l), l); });

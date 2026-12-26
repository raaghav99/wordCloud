// ON13: bumps between two players: both feel it, equally hard, once, and the friend's car neither stops nor jumps on the screen
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import { twoGames, say } from './edge-kit.mjs';
let G; before(async () => { G = await twoGames(); }); after(() => G && G.close());
const LIMITS = {   // case: [95% and worst metres off, hardest push in all within half a second]
  'pushed from behind, both drive on': [1.7, 3.2, 21], 'keeps pushing the car in front': [1, 1.8, 24], 'hard crash into a slow car': [1.7, 3, 34], 'side by side, rubbing': [0.8, 2.2, 18],
  'into a standing car': [1.2, 2, 36], 'the crash throws one into the wall': [1.2, 2, 36],
};
for (const net of ['good', 'mobile']) for (const [name, [far, max, push]] of Object.entries(LIMITS)) { if (net === 'mobile' && !/hard|standing|behind/.test(name)) continue;
  test(`ON13: ${name} (${net})`, async () => { const r = await G.play(name, net), m = net === 'mobile' ? 1.6 : 1, [x, y] = r.felt, X = Math.hypot(x.dx, x.dz), Y = Math.hypot(y.dx, y.dz);
    assert.ok(x.t !== null && y.t !== null, 'both felt it: ' + say(r)); assert.ok(Math.abs(x.t - y.t) < 0.25, 'at the same moment: ' + say(r)); assert.ok(x.dx * y.dx + x.dz * y.dz < 0, 'opposite ways: ' + say(r)); assert.ok(X < push && Y < push, `not harder than ${push}: ${X.toFixed(1)} and ${Y.toFixed(1)}`);
    for (const v of [r.friend, r.you]) assert.ok(v.far < far * m && v.max < max * m && v.halt < 0.16 && v.back <= 2, `at most ${far * m} / ${max * m} m: ` + say(r)); }); }
for (const w of ['my', 'their']) test(`ON13: hit just as the standing car turns into a ghost (1.5 s), on ${w} screen a moment earlier: both feel it`, async () => { const [x, y] = (await G.play(`a ghost already on ${w} screen only`)).felt; assert.ok(x.t !== null && y.t !== null, say([x, y])); });
test('ON13: a crash while nothing comes through for 0.6 s is felt by both', async () => { const [x, y] = (await G.play('crash while nothing comes through for 0.6 s')).felt; assert.ok(x.t !== null && y.t !== null, say([x, y])); });
test('no errors in either game', () => assert.deepEqual(G.errors, []));

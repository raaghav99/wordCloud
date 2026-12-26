// ON12: a friend's car in every situation without a bump. Limits: metres off for 95% of the pictures and at worst; it never stands or drives backwards while the friend drives
import { test, before, after } from 'node:test'; import assert from 'node:assert/strict'; import { twoGames, say } from './edge-kit.mjs';
let G; before(async () => { G = await twoGames(); }); after(() => G && G.close());
const LIMITS = {   // case: [95%, worst, network]
  'bends': [0.6, 1.2], 'left right left right': [0.9, 1.6], 'nitro on, off': [0.7, 1.6], 'hard braking to a stop, then off again': [0.5, 1.2], 'hits the wall': [1.3, 2.6],
  'friend at 20 pictures a second': [1.6, 3], 'friend at 144 pictures a second': [1.3, 2.4], 'you at 144 pictures a second': [1.2, 2],
  'friend hangs for 0.3 s': [1, 3], 'you hang for 0.7 s': [0.6, 1.5], 'friend opens the menu, settings, P and G while driving': [0.6, 1.2],
};
for (const [name, [far, max]] of Object.entries(LIMITS)) test('ON12: ' + name, async () => { const r = (await G.play(name)).friend; assert.ok(r.n > 100 && r.far < far && r.max < max && r.halt < 0.04 && r.back === 0, `at most ${far} / ${max} m: ` + say(r)); });
// (ON15) the moment of GO comes in one message; a late one put this player's clock wrong for the whole race, and the others saw the car metres too far ahead
for (const net of ['good', 'mobile']) test(`ON15: the start reached one player 0.15 s late: both still see each other in the right place (${net})`, async () => { const r = await G.play('the start reached the friend 0.15 s late', net), [far, max] = net === 'good' ? [0.9, 1.6] : [1.6, 2.6];
  for (const [w, v] of [['the late one is seen', r.friend], ['the late one sees', r.you]]) assert.ok(v.n > 100 && v.far < far && v.max < max && v.halt < 0.04 && v.back === 0, `${w}: at most ${far} / ${max} m: ` + say(r)); });
test('ON12: put back on the track: there at once, no gliding across the road', async () => { const r = (await G.play('put back on the track')).friend; assert.ok(r.far < 2.2 && r.back <= 2 && r.halt < 0.15, say(r)); });
test('ON12: left right on mobile data', async () => { const r = (await G.play('left right left right', 'mobile')).friend; assert.ok(r.far < 1.4 && r.halt < 0.04 && r.back === 0, say(r)); });
test('no errors in either game', () => assert.deepEqual(G.errors, []));

// Preview 76 (review fix): on a short phone screen the grid tip / warnings wrap and never run under the left panel or the map.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

for (const [w, h] of [[640, 300], [740, 360]]) {
  test(`grid tip stays between the left panel and the map at ${w}x${h}`, async () => {
    const env = await startEnv();
    const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } });
    await g.sim(1.5);   // countdown: the tip is up
    const r = await g.ev(() => { const q = id => document.getElementById(id).getBoundingClientRect(); const wr = q('warn'), ir = q('info'), mr = q('mini'); return { text: document.getElementById('warn').textContent, warnL: wr.left, warnR: wr.right, infoR: ir.right, miniL: mr.left, op: getComputedStyle(document.getElementById('warn')).opacity }; });
    assert.match(r.text, /^Tip:/); assert.ok(+r.op > 0.2, 'tip visible');
    assert.ok(r.warnL >= r.infoR - 1, `tip starts after the left panel: ${JSON.stringify(r)}`);
    assert.ok(r.warnR <= r.miniL + 1, `tip ends before the map: ${JSON.stringify(r)}`);
    await g.close(); await env.close();
  });
}

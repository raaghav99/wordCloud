// Preview 73: every ⚙ option button has a tooltip (title) and keeps its visible state text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('option buttons have tooltips', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 740, height: 360 } });
  const r = await g.ev(() => ['volbtn', 'cornerbtn', 'calmbtn', 'unitbtn', 'hudbtn', 'steerbtn', 'bigbtn', 'fpsbtn', 'resetbtn'].map(id => { const b = document.getElementById(id); return [id, b.title, b.textContent]; }));
  for (const [id, t, a] of r) { assert.ok(t && t.length > 8, id + ' title'); assert.ok(a, id + ' text'); }
  await g.close(); await env.close();
});

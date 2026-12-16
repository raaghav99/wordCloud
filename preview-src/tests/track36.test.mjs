// Preview 36 (code review of 29-35): the build badge matches the page title (it said PREVIEW29 for six previews), and the pills in the phone cluster do not wrap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('badge number = title number; the ↺ Reset pill stays on one line on a phone', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } });
  const r = await g.ev(() => ({ title: document.title, badge: [...document.querySelectorAll('div')].map(d => d.textContent).find(t => /PREVIEW\d+ BUILD/i.test(t) && t.length < 40), pill: (() => { const b = document.getElementById('backbtn'); const cs = getComputedStyle(b); return { h: b.getBoundingClientRect().height, ws: cs.whiteSpace, txt: b.textContent }; })() }));
  const n = /(\d+)/.exec(r.title)?.[1]; assert.ok(n, 'title has a number: ' + r.title);
  assert.ok(new RegExp('PREVIEW' + n + ' BUILD', 'i').test(r.badge), `badge ${r.badge} vs title ${r.title}`);
  assert.equal(r.pill.ws, 'nowrap'); assert.ok(r.pill.h < 60, 'one line: ' + r.pill.h);
  await g.close(); await env.close();
});

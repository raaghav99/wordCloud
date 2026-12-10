// Sound: every engine type renders finite, non-clipping, audible output (offline render); garage engine selector persists.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

test('engine sounds: finite, below clipping, audible, deeper V8 than V6 at idle, louder when revving', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    const res = await g.page.evaluate(async () => {
      const out = {};
      for (const eng of ['v6', 'v8', 'i4t']) for (const [name, rpm, thr, spool] of [['idle', 0.1, 0, 0], ['high', 1, 1, 1]]) {
        let inst; window.AudioContext = function () { inst = new OfflineAudioContext(1, 44100 * 2, 44100); return inst; };
        const m = await import('/audio.js?t=' + Math.random());
        m.setEngine(eng); m.startAudio(); await new Promise(r => setTimeout(r, 400));
        m.updateAudio(rpm, thr, 0, false, true, 0.016, spool, 0.3);
        const d = (await inst.startRendering()).getChannelData(0); let pk = 0, s = 0, nan = 0, zc = 0;
        for (let i = 44100; i < d.length; i++) { if (Number.isNaN(d[i])) nan++; pk = Math.max(pk, Math.abs(d[i])); s += d[i] * d[i]; if ((d[i - 1] < 0) !== (d[i] < 0)) zc++; }
        out[eng + ':' + name] = { pk, rms: Math.sqrt(s / 44100), nan, zc };
      }
      return out;
    });
    for (const [k, r] of Object.entries(res)) { assert.equal(r.nan, 0, k); assert.ok(r.pk < 0.95, `${k} peak ${r.pk}`); assert.ok(r.rms > 0.005, `${k} too quiet (${r.rms})`); }
    for (const e of ['v6', 'v8', 'i4t']) assert.ok(res[e + ':high'].rms > res[e + ':idle'].rms, e + ' should be louder at full throttle');
    assert.ok(res['v8:idle'].zc < res['v6:idle'].zc, 'V8 idle should be lower pitched than V6');
  } finally { await g.close(); }
});

test('garage engine-sound selector saves the choice', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.reset();
    await g.ev(sr => sr.toggleGarage(true));
    const labels = await g.page.$$eval('#gopts .grow:nth-last-child(2) .gbtns button', bs => bs.map(b => b.textContent));
    assert.deepEqual(labels, ['V6', 'V8', '4-cyl Turbo']);
    await g.page.click('#gopts .grow:nth-last-child(2) .gbtns button:nth-child(2)');
    assert.equal(await g.ev(sr => sr.store.get('engine', null)), 'v8');
    noErrors(g, assert);
  } finally { await g.close(); }
});

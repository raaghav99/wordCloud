// Sound: the engine mix renders finite, non-clipping, audible output (offline render) and is louder when revving.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

test('engine sound: finite, below clipping, audible, louder at full throttle', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    const res = await g.page.evaluate(async () => {
      const out = {};
      for (const [name, rpm, thr, spool] of [['idle', 0.1, 0, 0], ['high', 1, 1, 1]]) {
        let inst; window.AudioContext = function () { inst = new OfflineAudioContext(1, 44100 * 2, 44100); return inst; };
        const m = await import('/audio.js?t=' + Math.random());
        m.startAudio(); m.updateAudio(rpm, thr, 0, false, true, 0.016, spool, 0.3);
        const d = (await inst.startRendering()).getChannelData(0); let pk = 0, s = 0, nan = 0;
        for (let i = 44100; i < d.length; i++) { if (Number.isNaN(d[i])) nan++; pk = Math.max(pk, Math.abs(d[i])); s += d[i] * d[i]; }
        out[name] = { pk, rms: Math.sqrt(s / 44100), nan };
      }
      return out;
    });
    for (const [k, r] of Object.entries(res)) { assert.equal(r.nan, 0, k); assert.ok(r.pk < 0.95, `${k} peak ${r.pk}`); assert.ok(r.rms > 0.005, `${k} too quiet (${r.rms})`); }
    assert.ok(res.high.rms > res.idle.rms, 'louder at full throttle');
  } finally { await g.close(); }
});

test('sampled engine asset exists, decodes, and is a ~4 s mono clip', async () => {
  const fs = await import('node:fs'), path = await import('node:path'), { ROOT } = await import('./helpers.mjs');
  const f = path.join(ROOT, 'assets/engine_auto.mp3'); assert.ok(fs.existsSync(f), 'assets/engine_auto.mp3 missing');
  const g = await openGame(env, { track: 1 });
  try {
    const dur = await g.page.evaluate(async () => { const b = await (await fetch('/assets/engine_auto.mp3')).arrayBuffer(); const a = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(b); return a.duration; });
    assert.ok(dur > 3.5 && dur < 5, 'unexpected clip length ' + dur);
  } finally { await g.close(); }
});

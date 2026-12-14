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

test('engine pitch follows rpm (firing frequency rises with revs)', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    const res = await g.page.evaluate(async () => {
      const out = [];
      for (const rpm of [0.2, 0.9]) {
        let inst; window.AudioContext = function () { inst = new OfflineAudioContext(1, 44100 * 2, 44100); return inst; };
        const m = await import('/audio.js?t=' + Math.random());
        m.startAudio(); for (let k = 0; k < 40; k++) m.updateAudio(rpm, 1, 0, false, true, 0.05, 0, 0);
        const d = (await inst.startRendering()).getChannelData(0);
        // autocorrelation peak over 40..1000 Hz lags, on the second second
        const x = d.subarray(44100, 44100 + 8192); let best = 0, lag = 0;
        for (let L = 44; L < 1100; L++) { let s = 0; for (let i = 0; i + L < x.length; i++) s += x[i] * x[i + L]; if (s > best) { best = s; lag = L; } }
        out.push(lag);
      }
      return out;
    });
    assert.ok(res[1] < res[0], `period at high rpm (${res[1]} samples) should be shorter than at low rpm (${res[0]})`);
  } finally { await g.close(); }
});

test('crash sound: finite, below clipping, audible; a hard hit is louder than a scrape', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    const res = await g.page.evaluate(async () => {
      const out = {};
      for (const [name, power] of [['soft', 0.2], ['hard', 1.6]]) {
        let inst; window.AudioContext = function () { inst = new OfflineAudioContext(1, 44100, 44100); return inst; };
        const m = await import('/audio.js?t=' + Math.random());
        m.startAudio(); m.crash(power);
        const d = (await inst.startRendering()).getChannelData(0); let pk = 0, s = 0, nan = 0;
        for (let i = 0; i < d.length; i++) { if (Number.isNaN(d[i])) nan++; pk = Math.max(pk, Math.abs(d[i])); s += d[i] * d[i]; }
        out[name] = { pk, rms: Math.sqrt(s / d.length), nan };
      }
      return out;
    });
    for (const [k, r] of Object.entries(res)) { assert.equal(r.nan, 0, k); assert.ok(r.pk < 0.95, `${k} peak ${r.pk}`); assert.ok(r.rms > 0.002, `${k} too quiet (${r.rms})`); }
    assert.ok(res.hard.rms > res.soft.rms * 1.5, `hard ${res.hard.rms} vs soft ${res.soft.rms}`);
  } finally { await g.close(); }
});

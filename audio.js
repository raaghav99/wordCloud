// Procedural sound (no audio files): ONE engine voice, modelled on a twin-turbo V6 sports car (GT-R style):
// two slightly detuned "bank" saws for the rough V6 beat, mild saturation + a metallic exhaust formant, idle lope, faint transaxle whine,
// twin turbo whistles + spool whoosh, and the turbo flutter when you lift off. Plus tyre squeal, nitro whoosh, crash.
let ac = null, master, eA, eB, eSub, eLP, eFm, fmG, dryG, eGain, lope, lopeG, whine, whineG, intakeG, sqGain, sqBP, nosGain, noiseBuf, muted = false;
// Sampled engine, cut from the supplied recording (assets/engine_auto.mp3 = 9.9 s - 14.0 s of it). It contains a full-throttle pull (A), a gear
// change (S) and a second, high-rpm pull after the shift (B). It is played as short overlapping grains whose start position follows the game's rpm.
// Automatic gearbox: gear 1 uses pull A, gears 2+ use pull B, and every gear change plays the real shift sound S. Manual / CVT use pull A only.
// Until the file loads, the synth engine plays.
const PULL_URL = new URL('./assets/engine_auto.mp3', import.meta.url).href;
const SEG = {   // file times in seconds, and the measured pitch (Hz) of each pull at file time t
  A: { t0: 0.6, t1: 2.8, f0: t => 96 + 107 * (t - 0.55) },
  B: { t0: 3.25, t1: 4.05, f0: t => 267 + 71 * (t - 3.2) },
  S: { t0: 2.85, t1: 3.25 },
};
let pull = null, sBus = null, sLP = null, useSample = false, nextGrain = 0, prevGear = 1, duckUntil = 0;
const GRAIN = 0.28, HOP = 0.14, HANN = (() => { const n = 64, c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)); return c; })();
async function loadPull() {
  try { const r = await fetch(PULL_URL); if (!r.ok) return; pull = await ac.decodeAudioData(await r.arrayBuffer()); useSample = true; nextGrain = ac.currentTime; } catch { pull = null; useSample = false; }
}
function grain(when, F, seg) {
  const S = SEG[seg], f0lo = S.f0(S.t0), f0hi = S.f0(S.t1);
  const tp = S.t0 + Math.min(1, Math.max(0, (F - f0lo) / (f0hi - f0lo))) * (S.t1 - S.t0), rate = Math.min(1.3, Math.max(0.55, F / S.f0(tp)));
  const off = Math.min(S.t1 - GRAIN * 0.5, Math.max(S.t0 - GRAIN * 0.3, tp - GRAIN / 2 + (Math.random() - 0.5) * 0.05)), real = GRAIN / rate;
  const src = ac.createBufferSource(); src.buffer = pull; src.playbackRate.value = rate;
  const g = ac.createGain(); g.gain.setValueAtTime(0, when); g.gain.setValueCurveAtTime(HANN, when, real);
  src.connect(g).connect(sBus); src.start(when, Math.max(0, off), GRAIN); src.stop(when + real + 0.02);
}
function shiftSound(up) {   // the recording's own gear-change sound
  const S = SEG.S, src = ac.createBufferSource(); src.buffer = pull; src.playbackRate.value = up ? 1 : 1.15;
  const g = ac.createGain(), t = ac.currentTime, len = (S.t1 - S.t0) / src.playbackRate.value;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55, t + 0.02); g.gain.setValueAtTime(0.55, t + len - 0.06); g.gain.linearRampToValueAtTime(0.0001, t + len);
  src.connect(g).connect(master); src.start(t, S.t0, S.t1 - S.t0); src.stop(t + len + 0.02); duckUntil = t + len;
}
let rpm = 0.2, t1 = null, t2 = null, tGain = null, tBP = null, tNoise = null, prevThr = 0, prevSpool = 0, flutterCool = 0;

export function startAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.95; master.connect(comp).connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random() * 1.5); return s; };

    // ---- V6 engine: two banks (saw + slightly detuned saw), a little sub, saturation, low-pass + exhaust formant ----
    eA = ac.createOscillator(); eA.type = 'sawtooth';
    eB = ac.createOscillator(); eB.type = 'sawtooth'; eB.detune.value = 9;
    eSub = ac.createOscillator(); eSub.type = 'square';
    const gB = ac.createGain(); gB.gain.value = 0.8; const gS = ac.createGain(); gS.gain.value = 0.12;
    const sat = ac.createWaveShaper(), cv = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 255.5 - 1; cv[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); } sat.curve = cv;
    eLP = ac.createBiquadFilter(); eLP.type = 'lowpass'; eLP.frequency.value = 600; eLP.Q.value = 0.9;
    eFm = ac.createBiquadFilter(); eFm.type = 'bandpass'; eFm.frequency.value = 1000; eFm.Q.value = 2.2; fmG = ac.createGain(); fmG.gain.value = 0.28;   // metallic exhaust rasp
    dryG = ac.createGain(); dryG.gain.value = 1;
    eGain = ac.createGain(); eGain.gain.value = 0;
    eA.connect(sat); eB.connect(gB).connect(sat); eSub.connect(gS).connect(sat);
    sat.connect(eLP); sat.connect(eFm).connect(fmG).connect(eLP);
    eLP.connect(dryG).connect(eGain).connect(master);
    eA.start(); eB.start(); eSub.start();
    // slight pitch wander so it is never a perfectly periodic synth note
    for (const [fr, cents] of [[5.3, 8], [11.7, 5]]) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = fr; lg.gain.value = cents; l.connect(lg); lg.connect(eA.detune); lg.connect(eB.detune); l.start(); }
    // lumpy idle (uneven V6 firing): slow amplitude wobble that fades as revs climb
    lope = ac.createOscillator(); lopeG = ac.createGain(); lopeG.gain.value = 0; lope.connect(lopeG).connect(eGain.gain); lope.start();
    // transaxle whine (faint, rises with rpm)
    whine = ac.createOscillator(); whine.type = 'sine'; whineG = ac.createGain(); whineG.gain.value = 0; whine.connect(whineG).connect(master); whine.start();
    // intake breath
    const ib = ac.createBiquadFilter(); ib.type = 'bandpass'; ib.frequency.value = 900; ib.Q.value = 0.7; intakeG = ac.createGain(); intakeG.gain.value = 0; loop().connect(ib).connect(intakeG).connect(master);

    // ---- twin turbo: two whistles (a little apart in pitch) + spool whoosh ----
    t1 = ac.createOscillator(); t1.type = 'sine'; t2 = ac.createOscillator(); t2.type = 'sine'; tGain = ac.createGain(); tGain.gain.value = 0;
    t1.connect(tGain); t2.connect(tGain); tGain.connect(master); t1.start(); t2.start();
    tBP = ac.createBiquadFilter(); tBP.type = 'bandpass'; tBP.frequency.value = 3500; tBP.Q.value = 2; tNoise = ac.createGain(); tNoise.gain.value = 0; loop().connect(tBP).connect(tNoise).connect(master);

    sLP = ac.createBiquadFilter(); sLP.type = 'lowpass'; sLP.frequency.value = 6000; sLP.Q.value = 0.5; sBus = ac.createGain(); sBus.gain.value = 0;
    sBus.connect(sLP).connect(master);
    loadPull();

    // ---- tyres / nitro ----
    sqBP = ac.createBiquadFilter(); sqBP.type = 'bandpass'; sqBP.frequency.value = 1800; sqBP.Q.value = 6;
    sqGain = ac.createGain(); sqGain.gain.value = 0; loop().connect(sqBP).connect(sqGain).connect(master);
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    nosGain = ac.createGain(); nosGain.gain.value = 0; loop().connect(hp).connect(nosGain).connect(master);
  } catch { ac = null; }
}
export function toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.95, ac.currentTime, 0.05); }
export function beep(f, d = 0.15) {
  if (!ac || muted) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
  o.connect(g).connect(master); o.start(t); o.stop(t + d + 0.02);
}
export function crash(power = 1) {
  if (!ac || muted) return;
  const s = ac.createBufferSource(); s.buffer = noiseBuf; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
  const g = ac.createGain(); const t = ac.currentTime; g.gain.setValueAtTime(0.35 * power, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  s.connect(lp).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + 0.45);
  const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
  og.gain.setValueAtTime(0.3 * power, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(og).connect(master); o.start(t); o.stop(t + 0.32);
}
// rpmIn: engine speed 0..1 from the game's gearbox model, spool: turbo spool 0..1
function flutter() {   // the GT-R "tu-tu-tu" turbo chatter when the throttle closes under boost
  const n = 3;
  for (let i = 0; i < n; i++) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200 - i * 250; f.Q.value = 1.4;
    const g = ac.createGain(), t = ac.currentTime + i * 0.085; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 - i * 0.02, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.07);
    src.connect(f).connect(g).connect(master); src.start(t, Math.random() * 1.5); src.stop(t + 0.1);
  }
}
export function updateAudio(rpmIn, throttle, slip, nos, active, dt, spool = 0, wind = 0, gear = 1, gearbox = 'auto') {
  if (!ac) return;
  rpm += (rpmIn - rpm) * Math.min(1, 9 * dt);
  const t = ac.currentTime, f = 58 + rpm * 200;   // main tone ~100-260 Hz: audible on phone speakers
  eA.frequency.setTargetAtTime(f, t, 0.04); eB.frequency.setTargetAtTime(f, t, 0.04); eSub.frequency.setTargetAtTime(f * 0.5, t, 0.04);
  lope.frequency.setTargetAtTime(f / 3, t, 0.1); lopeG.gain.setTargetAtTime(active && !useSample ? 0.018 * Math.max(0, 1 - rpm * 2.2) : 0, t, 0.1);
  eLP.frequency.setTargetAtTime(560 + rpm * 1700 + throttle * 600, t, 0.05); eFm.frequency.setTargetAtTime(800 + rpm * 900, t, 0.06);
  eGain.gain.setTargetAtTime(active && !useSample ? 0.05 + 0.065 * throttle + 0.02 * rpm : 0, t, 0.08);
  if (useSample) {   // sampled engine: overlapped grains following the rpm
    const F = 70 + rpm * 275;
    sBus.gain.setTargetAtTime(active ? 0.35 + 0.55 * throttle : 0, t, 0.08); sLP.frequency.setTargetAtTime(1800 + throttle * 5000 + rpm * 1500, t, 0.08);
    const auto = gearbox === 'auto';
    if (auto && active && gear !== prevGear && t > duckUntil) shiftSound(gear > prevGear);
    prevGear = gear;
    if (nextGrain < t) nextGrain = t;
    for (let n = 0; nextGrain < t + 0.12 && n < 4; n++, nextGrain += HOP) if (active && nextGrain > duckUntil) grain(nextGrain, F, auto && gear >= 2 ? 'B' : 'A');
  }
  whine.frequency.setTargetAtTime(700 + rpm * 1500, t, 0.08); whineG.gain.setTargetAtTime(active && !useSample ? 0.004 + 0.008 * rpm : 0, t, 0.1);
  intakeG.gain.setTargetAtTime(active ? throttle * rpm * 0.012 : 0, t, 0.08);
  sqGain.gain.setTargetAtTime(Math.max(0, Math.min(1, (slip - 3.5) / 8)) * 0.1, t, 0.05);
  sqBP.frequency.setTargetAtTime(1500 + slip * 55, t, 0.1);
  nosGain.gain.setTargetAtTime(nos ? 0.07 : 0, t, 0.08);
  // twin turbos
  t1.frequency.setTargetAtTime(1900 + spool * 3000, t, 0.1); t2.frequency.setTargetAtTime((1900 + spool * 3000) * 1.13, t, 0.1);
  tGain.gain.setTargetAtTime(active ? spool * Math.max(0.25, throttle) * (useSample ? 0.01 : 0.02) : 0, t, 0.1);
  tBP.frequency.setTargetAtTime(2800 + spool * 2800, t, 0.1); tNoise.gain.setTargetAtTime(active ? spool * spool * Math.max(0.2, throttle) * 0.03 : 0, t, 0.12);
  flutterCool -= dt;
  if (active && flutterCool <= 0 && prevThr > 0.7 && throttle < 0.2 && prevSpool > 0.55 && rpm > 0.35) { flutter(); flutterCool = 1.2; }
  prevThr = throttle; prevSpool = spool;
}

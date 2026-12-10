// Procedural sound: gearbox-style engine, tyre squeal, nitro whoosh, crashes. No audio files needed.
let ac = null, master, e1, e2, e3, lope, lopeG, intakeG, eLP, eGain, sqGain, sqBP, nosGain, noiseBuf, muted = false;
let rpm = 0.2, tw = null, twGain = null;

export function startAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ac.destination);
    // engine: saw + sub square through a low-pass whose cutoff rises with rpm
    // (polished: a second slightly detuned saw for body, softer filter, mild saturation for grit, idle lope, faint intake breath)
    e1 = ac.createOscillator(); e1.type = 'sawtooth'; e2 = ac.createOscillator(); e2.type = 'square';
    e3 = ac.createOscillator(); e3.type = 'sawtooth'; e3.detune.value = 11;
    eLP = ac.createBiquadFilter(); eLP.type = 'lowpass'; eLP.frequency.value = 500; eLP.Q.value = 0.8;
    const sat = ac.createWaveShaper(), cv = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 255.5 - 1; cv[i] = Math.tanh(1.8 * x) / Math.tanh(1.8); } sat.curve = cv;
    eGain = ac.createGain(); eGain.gain.value = 0;
    const g2 = ac.createGain(); g2.gain.value = 0.1; const g3 = ac.createGain(); g3.gain.value = 0.7;
    e1.connect(sat); e3.connect(g3).connect(sat); e2.connect(g2).connect(sat); sat.connect(eLP); eLP.connect(eGain).connect(master); e1.start(); e2.start(); e3.start();
    // tiny random-ish pitch wobble so the tone isn't a perfectly periodic synth note (real engines never repeat exactly)
    for (const [fr, cents] of [[5.3, 9], [11.7, 6]]) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = fr; lg.gain.value = cents; l.connect(lg); lg.connect(e1.detune); lg.connect(e3.detune); l.start(); }
    lope = ac.createOscillator(); lopeG = ac.createGain(); lopeG.gain.value = 0; lope.connect(lopeG).connect(eGain.gain); lope.start();
    // turbo whistle
    tw = ac.createOscillator(); tw.type = 'sine'; tw.frequency.value = 2000; twGain = ac.createGain(); twGain.gain.value = 0; tw.connect(twGain).connect(master); tw.start();
    // shared noise
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; };
    sqBP = ac.createBiquadFilter(); sqBP.type = 'bandpass'; sqBP.frequency.value = 1800; sqBP.Q.value = 6;
    sqGain = ac.createGain(); sqGain.gain.value = 0; loop().connect(sqBP).connect(sqGain).connect(master);
    const ib = ac.createBiquadFilter(); ib.type = 'bandpass'; ib.frequency.value = 900; ib.Q.value = 0.7; intakeG = ac.createGain(); intakeG.gain.value = 0; loop().connect(ib).connect(intakeG).connect(master);
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    nosGain = ac.createGain(); nosGain.gain.value = 0; loop().connect(hp).connect(nosGain).connect(master);
  } catch { ac = null; }
}
export function toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ac.currentTime, 0.05); }
export function beep(f, d = 0.15) {
  if (!ac || muted) return;
  const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = 0.08;
  o.connect(g).connect(master); o.start(); o.stop(ac.currentTime + d);
}
export function crash(power = 1) {
  if (!ac || muted) return;
  const s = ac.createBufferSource(); s.buffer = noiseBuf; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
  const g = ac.createGain(); const t = ac.currentTime; g.gain.setValueAtTime(0.35 * power, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  s.connect(lp).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + 0.45);
  const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
  og.gain.setValueAtTime(0.3 * power, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(og).connect(master); o.start(t); o.stop(t + 0.32);
}
// rpmIn: engine speed 0..1 from the game's gearbox model, spool: turbo spool 0..1 (0 = no turbo)
export function updateAudio(rpmIn, throttle, slip, nos, active, dt, spool = 0) {
  if (!ac) return;
  rpm += (rpmIn - rpm) * Math.min(1, 9 * dt);
  const t = ac.currentTime, f = 55 + rpm * 190;   // keep the main tone in 90-250 Hz: phone speakers can't reproduce sub-100 Hz
  e1.frequency.setTargetAtTime(f, t, 0.04); e2.frequency.setTargetAtTime(f * 0.5, t, 0.04); e3.frequency.setTargetAtTime(f, t, 0.04);
  lope.frequency.setTargetAtTime(f * 0.25, t, 0.1); lopeG.gain.setTargetAtTime(active ? 0.012 * Math.max(0, 1 - rpm * 1.5) : 0, t, 0.1);
  intakeG.gain.setTargetAtTime(active ? throttle * rpm * 0.012 : 0, t, 0.08);
  eLP.frequency.setTargetAtTime(480 + rpm * 1500 + throttle * 450, t, 0.05);
  eGain.gain.setTargetAtTime(active ? 0.05 + 0.06 * throttle + 0.02 * rpm : 0, t, 0.08);
  sqGain.gain.setTargetAtTime(Math.max(0, Math.min(1, (slip - 3.5) / 8)) * 0.1, t, 0.05);
  sqBP.frequency.setTargetAtTime(1500 + slip * 55, t, 0.1);
  nosGain.gain.setTargetAtTime(nos ? 0.07 : 0, t, 0.08);
  tw.frequency.setTargetAtTime(1800 + spool * 2200, t, 0.1);
  twGain.gain.setTargetAtTime(active ? spool * throttle * 0.014 : 0, t, 0.1);
}

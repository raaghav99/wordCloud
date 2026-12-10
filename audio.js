// Procedural sound (no audio files). Engine = source-filter model of a 4-stroke V6:
//  * SOURCE: one oscillator whose waveform is one full engine cycle (2 crank turns) of six exhaust pulses, each a short damped
//    pressure wave, with slightly uneven strength and timing per cylinder (that unevenness is what makes it sound like an engine
//    and not a synth note). Pitch follows rpm smoothly; nothing is chopped up or looped, so there is no phasing or stutter.
//  * COMBUSTION NOISE: noise gated at the firing frequency (the "rasp"), louder under load.
//  * FILTER: fixed exhaust/body resonances (they do not move with rpm, like a real exhaust), load-dependent saturation and brightness.
//  * Cycle-to-cycle roughness, idle lope, throttle cut on gear changes, exhaust crackle on lift-off, turbo whistle + flutter.
// Plus tyre squeal, nitro whoosh, crash and beeps.
let ac = null, master, noiseBuf, muted = false;
let eng, engCyc, combG, combMod, combGain, drive, satG, body, mid, rasp, eLP, eGain, rough, intakeG, sqGain, sqBP, nosGain;
let t1 = null, t2 = null, tGain = null, tBP = null, tNoise = null;
let rpm = 0.2, load = 0, prevThr = 0, prevSpool = 0, flutterCool = 0, popCool = 0, prevGear = 1, cutUntil = 0;

const CYL = 6;
// game rpm (0.14 idle .. ~1.05 limiter) -> crankshaft rpm
const crank = r => 700 + r * 7300;

// One engine cycle (720 deg) as a PeriodicWave: six damped exhaust pulses with per-cylinder variation.
function engineWave() {
  const L = 4096, x = new Float32Array(L);
  const amp = [1, 0.86, 0.95, 0.8, 0.97, 0.88], jit = [0, 0.012, -0.008, 0.01, -0.012, 0.006];
  for (let k = 0; k < CYL; k++) {
    const start = (k / CYL + jit[k] / CYL + 1) % 1;
    for (let i = 0; i < L; i++) {
      let tau = i / L - start; if (tau < 0) tau += 1;
      if (tau > 0.16) continue;
      // blowdown: a sharp positive spike, then a damped ringing pressure wave
      x[i] += amp[k] * (Math.exp(-tau / 0.012) * 1.2 + Math.exp(-tau / 0.03) * Math.sin(2 * Math.PI * tau / 0.055) * 0.9);
    }
  }
  let m = 0; for (let i = 0; i < L; i++) m += x[i]; m /= L; for (let i = 0; i < L; i++) x[i] -= m;
  const H = 160, re = new Float32Array(H), im = new Float32Array(H);
  for (let n = 1; n < H; n++) {
    let a = 0, b = 0; const w = 2 * Math.PI * n / L;
    for (let i = 0; i < L; i++) { a += x[i] * Math.cos(w * i); b += x[i] * Math.sin(w * i); }
    const roll = 1 / (1 + (n / 90) ** 2);   // gentle top roll-off: no fizzy aliasing at high rpm
    re[n] = a * roll; im[n] = b * roll;
  }
  return ac.createPeriodicWave(re, im);
}
// A narrow pulse at the firing frequency (for gating the combustion noise).
function pulseWave() {
  const H = 24, re = new Float32Array(H), im = new Float32Array(H);
  for (let n = 1; n < H; n++) re[n] = Math.exp(-((n / 9) ** 2));
  return ac.createPeriodicWave(re, im);
}

export function startAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.95; master.connect(comp).connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random() * 1.5); return s; };

    // ---- source ----
    eng = ac.createOscillator(); eng.setPeriodicWave(engineWave());
    const srcG = ac.createGain(); srcG.gain.value = 0.85;
    // cycle-to-cycle roughness: slow random wobble of level and pitch
    rough = ac.createGain(); rough.gain.value = 0.12;
    const rLP = ac.createBiquadFilter(); rLP.type = 'lowpass'; rLP.frequency.value = 25; loop().connect(rLP).connect(rough).connect(srcG.gain);
    const jLP = ac.createBiquadFilter(); jLP.type = 'lowpass'; jLP.frequency.value = 6; const jG = ac.createGain(); jG.gain.value = 60;
    loop().connect(jLP).connect(jG).connect(eng.detune);
    eng.connect(srcG);

    // combustion noise gated at the firing frequency
    combMod = ac.createOscillator(); combMod.setPeriodicWave(pulseWave());
    combG = ac.createGain(); combG.gain.value = 0;               // gate: 0 + pulse
    const cBP = ac.createBiquadFilter(); cBP.type = 'bandpass'; cBP.frequency.value = 1300; cBP.Q.value = 0.6;
    combGain = ac.createGain(); combGain.gain.value = 0.1;
    combMod.connect(combG.gain); loop().connect(cBP).connect(combG).connect(combGain);

    // ---- filter: load-dependent saturation, fixed exhaust resonances, brightness ----
    drive = ac.createGain(); drive.gain.value = 1;
    const sat = ac.createWaveShaper(), cv = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const v = i / 511.5 - 1; cv[i] = Math.tanh(1.8 * v + 0.15 * v * v) / Math.tanh(1.8); }   // slight asymmetry = even harmonics
    sat.curve = cv; sat.oversample = '2x';
    satG = ac.createGain(); satG.gain.value = 0.6;
    body = ac.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 150; body.Q.value = 1.1; body.gain.value = 6;
    mid = ac.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 520; mid.Q.value = 1.4; mid.gain.value = 4;
    rasp = ac.createBiquadFilter(); rasp.type = 'peaking'; rasp.frequency.value = 1600; rasp.Q.value = 1.6; rasp.gain.value = 2;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 45; hp.Q.value = 0.7;
    eLP = ac.createBiquadFilter(); eLP.type = 'lowpass'; eLP.frequency.value = 1200; eLP.Q.value = 0.6;
    eGain = ac.createGain(); eGain.gain.value = 0;
    srcG.connect(drive); combGain.connect(drive);
    drive.connect(sat).connect(satG).connect(hp).connect(body).connect(mid).connect(rasp).connect(eLP).connect(eGain).connect(master);
    eng.start(); combMod.start();

    // intake breath
    const ib = ac.createBiquadFilter(); ib.type = 'bandpass'; ib.frequency.value = 900; ib.Q.value = 0.7; intakeG = ac.createGain(); intakeG.gain.value = 0; loop().connect(ib).connect(intakeG).connect(master);

    // ---- turbo: two whistles + spool whoosh ----
    t1 = ac.createOscillator(); t1.type = 'sine'; t2 = ac.createOscillator(); t2.type = 'sine'; tGain = ac.createGain(); tGain.gain.value = 0;
    t1.connect(tGain); t2.connect(tGain); tGain.connect(master); t1.start(); t2.start();
    tBP = ac.createBiquadFilter(); tBP.type = 'bandpass'; tBP.frequency.value = 3500; tBP.Q.value = 2; tNoise = ac.createGain(); tNoise.gain.value = 0; loop().connect(tBP).connect(tNoise).connect(master);

    // ---- tyres / nitro ----
    sqBP = ac.createBiquadFilter(); sqBP.type = 'bandpass'; sqBP.frequency.value = 1800; sqBP.Q.value = 6;
    sqGain = ac.createGain(); sqGain.gain.value = 0; loop().connect(sqBP).connect(sqGain).connect(master);
    const nhp = ac.createBiquadFilter(); nhp.type = 'highpass'; nhp.frequency.value = 1500;
    nosGain = ac.createGain(); nosGain.gain.value = 0; loop().connect(nhp).connect(nosGain).connect(master);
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
function burst(t, f, q, peak, len) {   // short filtered noise pop
  const src = ac.createBufferSource(); src.buffer = noiseBuf; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
  src.connect(bp).connect(g).connect(master); src.start(t, Math.random() * 1.5); src.stop(t + len + 0.02);
}
function flutter() {   // turbo chatter when the throttle snaps shut under boost
  for (let i = 0; i < 3; i++) burst(ac.currentTime + i * 0.085, 2200 - i * 250, 1.4, 0.09 - i * 0.02, 0.07);
}
function crackle(n) {  // exhaust pops/crackle on overrun
  let t = ac.currentTime + 0.05;
  for (let i = 0; i < n; i++) { t += 0.03 + Math.random() * 0.12; burst(t, 500 + Math.random() * 900, 0.9, 0.05 + Math.random() * 0.08, 0.02 + Math.random() * 0.03); }
}
// rpmIn: engine speed 0..~1.05 from the game's gearbox model, throttle 0/1, spool: turbo spool 0..1
export function updateAudio(rpmIn, throttle, slip, nos, active, dt, spool = 0, wind = 0, gear = 1, gearbox = 'auto') {
  if (!ac) return;
  const t = ac.currentTime;
  rpm += (rpmIn - rpm) * Math.min(1, 10 * dt);
  // gear change: the gearbox briefly cuts the throttle
  if (gearbox !== 'cvt' && gear !== prevGear && active) cutUntil = t + (gear > prevGear ? 0.12 : 0.08);
  prevGear = gear;
  const thr = t < cutUntil ? 0 : throttle;
  load += (thr - load) * Math.min(1, 12 * dt);

  const cam = crank(rpm) / 120;             // one engine cycle (2 crank turns) per second
  eng.frequency.setTargetAtTime(cam, t, 0.03);
  combMod.frequency.setTargetAtTime(cam * CYL, t, 0.03);
  combGain.gain.setTargetAtTime(0.03 + 0.12 * load, t, 0.05);
  drive.gain.setTargetAtTime(0.8 + 1.6 * load + 0.4 * rpm, t, 0.05);      // more load = harder, raspier
  satG.gain.setTargetAtTime(0.75 - 0.25 * load, t, 0.05);
  rough.gain.setTargetAtTime(0.06 + 0.2 * Math.max(0, 1 - rpm * 3), t, 0.2);   // idle is lumpier
  eLP.frequency.setTargetAtTime(700 + rpm * 2600 + load * 2200, t, 0.05);
  rasp.gain.setTargetAtTime(1 + 5 * load, t, 0.08);
  eGain.gain.setTargetAtTime(active ? 0.16 + 0.16 * load + 0.08 * rpm : 0, t, 0.06);
  intakeG.gain.setTargetAtTime(active ? load * rpm * 0.02 : 0, t, 0.08);

  sqGain.gain.setTargetAtTime(Math.max(0, Math.min(1, (slip - 3.5) / 8)) * 0.1, t, 0.05);
  sqBP.frequency.setTargetAtTime(1500 + slip * 55, t, 0.1);
  nosGain.gain.setTargetAtTime(nos ? 0.07 : 0, t, 0.08);
  // turbo
  t1.frequency.setTargetAtTime(1900 + spool * 3000, t, 0.1); t2.frequency.setTargetAtTime((1900 + spool * 3000) * 1.13, t, 0.1);
  tGain.gain.setTargetAtTime(active ? spool * Math.max(0.25, throttle) * 0.008 : 0, t, 0.1);
  tBP.frequency.setTargetAtTime(2800 + spool * 2800, t, 0.1); tNoise.gain.setTargetAtTime(active ? spool * spool * Math.max(0.2, throttle) * 0.025 : 0, t, 0.12);

  flutterCool -= dt; popCool -= dt;
  if (active && !muted && prevThr > 0.7 && throttle < 0.2) {
    if (flutterCool <= 0 && prevSpool > 0.55 && rpm > 0.35) { flutter(); flutterCool = 1.2; }
    if (popCool <= 0 && rpm > 0.45) { crackle(3 + Math.floor(rpm * 5)); popCool = 1.5; }
  }
  prevThr = throttle; prevSpool = spool;
}

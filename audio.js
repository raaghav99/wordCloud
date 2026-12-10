// Procedural sound: gearbox-style engine, tyre squeal, nitro whoosh, crashes. No audio files needed.
let ac = null, master, e1, e2, eLP, eGain, sqGain, sqBP, nosGain, noiseBuf, muted = false;
let rpm = 0.2, gear = 1;
const GEAR_TOP = [0, 16, 28, 40, 52, 66, 100]; // speed (units/s) at the top of gears 1..6

export function startAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ac.destination);
    // engine: saw + sub square through a low-pass whose cutoff rises with rpm
    e1 = ac.createOscillator(); e1.type = 'sawtooth'; e2 = ac.createOscillator(); e2.type = 'square';
    eLP = ac.createBiquadFilter(); eLP.type = 'lowpass'; eLP.frequency.value = 500; eLP.Q.value = 1.5;
    eGain = ac.createGain(); eGain.gain.value = 0;
    const g2 = ac.createGain(); g2.gain.value = 0.5;
    e1.connect(eLP); e2.connect(g2).connect(eLP); eLP.connect(eGain).connect(master); e1.start(); e2.start();
    // shared noise
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; };
    sqBP = ac.createBiquadFilter(); sqBP.type = 'bandpass'; sqBP.frequency.value = 1800; sqBP.Q.value = 6;
    sqGain = ac.createGain(); sqGain.gain.value = 0; loop().connect(sqBP).connect(sqGain).connect(master);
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
export function currentGear() { return gear; }

// speed: |forward speed|, throttle 0..1, slip: lateral speed, nos: boolean, active: race running
export function updateAudio(speed, throttle, slip, nos, active, dt) {
  if (!ac) return;
  let g = 1; while (g < 6 && speed > GEAR_TOP[g]) g++;
  gear = g;
  const lo = GEAR_TOP[g - 1], hi = GEAR_TOP[g], r = Math.max(0, Math.min(1, (speed - lo) / (hi - lo)));
  const target = 0.16 + 0.84 * r * (0.55 + 0.45 * throttle);
  rpm += (target - rpm) * Math.min(1, 9 * dt);
  const t = ac.currentTime, f = 42 + rpm * 160;
  e1.frequency.setTargetAtTime(f, t, 0.04); e2.frequency.setTargetAtTime(f * 0.5, t, 0.04);
  eLP.frequency.setTargetAtTime(380 + rpm * 1500 + throttle * 300, t, 0.05);
  eGain.gain.setTargetAtTime(active ? 0.05 + 0.06 * throttle + 0.02 * rpm : 0, t, 0.08);
  sqGain.gain.setTargetAtTime(Math.max(0, Math.min(1, (slip - 3.5) / 8)) * 0.1, t, 0.05);
  sqBP.frequency.setTargetAtTime(1500 + slip * 55, t, 0.1);
  nosGain.gain.setTargetAtTime(nos ? 0.07 : 0, t, 0.08);
}

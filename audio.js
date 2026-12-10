// Procedural sound (no audio files): the original simple engine voice, cleaned up so it does not "flap".
// The first version used a 42 Hz saw + a 21 Hz square sub through a resonant low-pass: at low revs that is a slow, buzzy
// "brrrt". Here: the same saw-through-low-pass character, but the pitch starts higher, the sub is a smooth sine,
// a second slightly detuned saw adds body, the filter has no resonance peak, and the lowest rumble is high-passed away.
let ac = null, master, noiseBuf, muted = false;
let e1, e2, eSub, eLP, eGain, sqGain, sqBP, nosGain;
let rpm = 0.2;

export function startAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    master = ac.createGain(); master.gain.value = muted ? 0 : 1; master.connect(comp).connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random() * 1.5); return s; };

    // ---- engine: two saws (slightly detuned) + a soft sine sub, non-resonant low-pass, rumble high-pass ----
    e1 = ac.createOscillator(); e1.type = 'sawtooth';
    e2 = ac.createOscillator(); e2.type = 'sawtooth'; e2.detune.value = 7;
    eSub = ac.createOscillator(); eSub.type = 'sine';
    const g2 = ac.createGain(); g2.gain.value = 0.6; const gS = ac.createGain(); gS.gain.value = 0.25;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 65; hp.Q.value = 0.5;
    eLP = ac.createBiquadFilter(); eLP.type = 'lowpass'; eLP.frequency.value = 600; eLP.Q.value = 0.5;
    eGain = ac.createGain(); eGain.gain.value = 0;
    e1.connect(eLP); e2.connect(g2).connect(eLP); eSub.connect(gS).connect(eLP);
    eLP.connect(hp).connect(eGain).connect(master);
    e1.start(); e2.start(); eSub.start();

    // ---- tyres / nitro ----
    sqBP = ac.createBiquadFilter(); sqBP.type = 'bandpass'; sqBP.frequency.value = 1800; sqBP.Q.value = 6;
    sqGain = ac.createGain(); sqGain.gain.value = 0; loop().connect(sqBP).connect(sqGain).connect(master);
    const nhp = ac.createBiquadFilter(); nhp.type = 'highpass'; nhp.frequency.value = 1500;
    nosGain = ac.createGain(); nosGain.gain.value = 0; loop().connect(nhp).connect(nosGain).connect(master);
  } catch { ac = null; }
}
export function toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ac.currentTime, 0.05); }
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
// rpmIn: engine speed 0..~1.05 from the game's gearbox model, throttle 0/1, slip: lateral speed, nos: nitro on
export function updateAudio(rpmIn, throttle, slip, nos, active, dt) {
  if (!ac) return;
  rpm += (rpmIn - rpm) * Math.min(1, 9 * dt);
  const t = ac.currentTime, f = 75 + rpm * 185;   // ~100 Hz idle .. ~270 Hz at the limiter (no slow flapping at idle)
  e1.frequency.setTargetAtTime(f, t, 0.04); e2.frequency.setTargetAtTime(f, t, 0.04); eSub.frequency.setTargetAtTime(f * 0.5, t, 0.04);
  eLP.frequency.setTargetAtTime(450 + rpm * 1500 + throttle * 350, t, 0.05);
  eGain.gain.setTargetAtTime(active ? 0.07 + 0.07 * throttle + 0.03 * rpm : 0, t, 0.08);
  sqGain.gain.setTargetAtTime(Math.max(0, Math.min(1, (slip - 3.5) / 8)) * 0.1, t, 0.05);
  sqBP.frequency.setTargetAtTime(1500 + slip * 55, t, 0.1);
  nosGain.gain.setTargetAtTime(nos ? 0.07 : 0, t, 0.08);
}

// Procedural sound, no audio files. Engine = firing-pulse harmonic stack (V6/V8-style) through a saturator and
// exhaust/intake resonances, plus intake roar, wind, tyre squeal, turbo whistle + blow-off, exhaust pops, nitro, crash.
let ac = null, master, A = {}, noiseBuf, muted = false;
let rpm = 0.16, prevThr = 0, popT = 0, prevSpool = 0;
let wk = null, wkReady = false, engineType = 'v6', previewT = 0;

// Engine characters. cyl = firing pulses per 4-stroke cycle, bank = alternate-pulse imbalance (cross-plane V8 burble),
// pipeHz = exhaust pipe resonance, formants = [centre Hz, Q, weight] body/muffler resonances, idle/span = rpm range.
export const ENGINES = {
  v6:  { label: 'V6',        cyl: 6, bank: 0.10, jit: 0.05, pipeHz: 175, fb: 0.55, noise: 0.45, gain: 1.0, idle: 950,  span: 6200, turbo: 0,
         formants: [[210, 3.0, 1.0], [480, 3.5, 0.8], [1050, 4.0, 0.45]] },
  v8:  { label: 'V8',        cyl: 8, bank: 0.38, jit: 0.07, pipeHz: 118, fb: 0.62, noise: 0.55, gain: 1.1, idle: 800,  span: 6400, turbo: 0,
         formants: [[130, 3.0, 1.2], [310, 3.0, 1.0], [700, 3.5, 0.6]] },
  i4t: { label: '4-cyl Turbo', cyl: 4, bank: 0.06, jit: 0.04, pipeHz: 230, fb: 0.5, noise: 0.7, gain: 1.0, idle: 1000, span: 6000, turbo: 0.55,
         formants: [[260, 3.0, 0.9], [620, 4.0, 0.9], [1500, 4.0, 0.6]] },
};
export const getEngine = () => engineType;
export function setEngine(t) { if (!ENGINES[t]) return; engineType = t; if (wk) wk.port.postMessage(ENGINES[t]); }
export function previewEngine() { previewT = 2.2; }   // short automatic rev sweep, used by the garage while the race is paused

// Per-sample engine model running in an AudioWorklet: each cylinder fires a pressure pulse into an exhaust pipe (delay-line
// comb) and a few body resonances. This gives rev-dependent pulse texture that plain oscillators can't.
const WK_SRC = `
class Eng extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [
    { name: 'rpm', defaultValue: 900, minValue: 0, maxValue: 14000, automationRate: 'k-rate' },
    { name: 'thr', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    { name: 'vol', defaultValue: 0, minValue: 0, maxValue: 2, automationRate: 'k-rate' }]; }
  constructor() {
    super(); this.ph = 0; this.k = 0; this.bi = 0; this.pl = 0; this.env = 0; this.pulse = 0; this.lpE = 0; this.nl = 0; this.buf = new Float32Array(4096);
    this.set({ cyl: 6, bank: 0.1, jit: 0.05, pipeHz: 175, fb: 0.55, noise: 0.45, gain: 1, formants: [[210, 3, 1], [480, 3.5, 0.8], [1050, 4, 0.45]] });
    this.port.onmessage = e => this.set(e.data);
  }
  set(c) {
    this.c = c; this.L = Math.max(8, Math.min(4000, Math.round(sampleRate / c.pipeHz))); this.buf.fill(0);
    this.F = c.formants.map(([fc, q, g]) => ({ f: 2 * Math.sin(Math.PI * fc / sampleRate), q: 1 / q, g, lp: 0, bp: 0 }));
  }
  process(inputs, outputs, params) {
    const out = outputs[0][0], c = this.c, rpm = params.rpm[0], thr = params.thr[0], vol = params.vol[0];
    const dph = rpm / 120 / sampleRate, cyl = c.cyl, rn = Math.min(1, Math.max(0, (rpm - 800) / 6500));
    const lpA = 1 - Math.exp(-2 * Math.PI * (700 + thr * 1500 + rn * 1400) / sampleRate), nd = Math.exp(-1 / (0.0035 * sampleRate)), a0 = 0.3 + 0.9 * thr;
    for (let i = 0; i < out.length; i++) {
      this.ph += dph; if (this.ph >= 1) this.ph -= 1;
      const k = Math.floor(this.ph * cyl);
      if (k !== this.k) { this.k = k; this.pulse = (1 + (k % 2 ? c.bank : -c.bank)) * (0.86 + 0.28 * Math.random()) * a0; this.env = 1; this.ph += (Math.random() - 0.5) * c.jit / cyl; }
      let x = this.pulse; this.pulse = 0;
      const w = Math.random() * 2 - 1;
      x += w * this.env * c.noise * (0.35 + thr); this.env *= nd;
      this.lpE += lpA * (x - this.lpE);
      const d = this.buf[(this.bi - this.L + 4096) & 4095]; this.pl += 0.45 * (d - this.pl);
      const y = this.lpE * 5 + c.fb * this.pl; this.buf[this.bi] = y; this.bi = (this.bi + 1) & 4095;
      let s = y * 0.35;
      for (const F of this.F) { const hp = y - F.lp - F.q * F.bp; F.bp += F.f * hp; F.lp += F.f * F.bp; s += F.bp * F.g * 0.9; }
      this.nl += 0.25 * (w - this.nl); s += this.nl * thr * rn * 0.35;   // intake roar
      out[i] = Math.tanh(s * c.gain * 0.9) * vol;
    }
    return true;
  }
}
registerProcessor('eng', Eng);
`;
async function initWorklet() {
  try {
    if (!ac.audioWorklet) return;
    const url = URL.createObjectURL(new Blob([WK_SRC], { type: 'application/javascript' }));
    await ac.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    wk = new AudioWorkletNode(ac, 'eng', { numberOfInputs: 0, outputChannelCount: [1] });
    wk.port.postMessage(ENGINES[engineType]); wk.connect(master); wkReady = true;
  } catch { wk = null; wkReady = false; }
}

function wave(harm, evenBoost = 1.0, tilt = 0.85) {   // pulse-like spectrum: strong low harmonics, slowly decaying
  const re = new Float32Array(harm + 1), im = new Float32Array(harm + 1);
  for (let n = 1; n <= harm; n++) { const a = 1 / Math.pow(n, tilt) * (n % 2 === 0 ? evenBoost : 1); im[n] = a * Math.cos(n * 0.9); re[n] = a * Math.sin(n * 0.9); }
  return ac.createPeriodicWave(re, im);
}
const noiseSrc = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random()); return s; };
function satCurve(k) { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } return c; }

export function startAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(comp).connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); let b0 = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.97 * b0 + 0.03 * w; d[i] = w * 0.6 + b0 * 4; }   // white + a little pink-ish body

    // ----- engine core -----
    A.o1 = ac.createOscillator(); A.o1.setPeriodicWave(wave(28, 1.5, 0.8));      // main firing pulse
    A.o2 = ac.createOscillator(); A.o2.setPeriodicWave(wave(14, 1.0, 1.1));      // second bank, slightly detuned: the "beating" of a real engine
    A.o3 = ac.createOscillator(); A.o3.setPeriodicWave(wave(8, 1.0, 1.4));       // half-order rumble (cam/valvetrain lope)
    A.g2 = ac.createGain(); A.g2.gain.value = 0.7; A.g3 = ac.createGain(); A.g3.gain.value = 0.55;
    // slow random wobble on pitch: no two firing cycles are identical
    A.lfo = ac.createOscillator(); A.lfo.frequency.value = 7.3; A.lfoG = ac.createGain(); A.lfoG.gain.value = 9;   // cents
    A.lfo2 = ac.createOscillator(); A.lfo2.frequency.value = 13.1; A.lfo2G = ac.createGain(); A.lfo2G.gain.value = 5;
    A.lfo.connect(A.lfoG); A.lfo2.connect(A.lfo2G);
    for (const o of [A.o1, A.o2, A.o3]) { A.lfoG.connect(o.detune); A.lfo2G.connect(o.detune); }
    A.mix = ac.createGain();
    A.o1.connect(A.mix); A.o2.connect(A.g2).connect(A.mix); A.o3.connect(A.g3).connect(A.mix);
    A.sat = ac.createWaveShaper(); A.sat.curve = satCurve(2.2); A.sat.oversample = '2x';
    A.mix.connect(A.sat);
    // exhaust + body resonances (parallel formants)
    A.f1 = ac.createBiquadFilter(); A.f1.type = 'bandpass'; A.f1.Q.value = 2.2;
    A.f2 = ac.createBiquadFilter(); A.f2.type = 'bandpass'; A.f2.Q.value = 3.5;
    A.f3 = ac.createBiquadFilter(); A.f3.type = 'peaking'; A.f3.Q.value = 1.2; A.f3.gain.value = 5; A.f3.frequency.value = 1800;
    A.dry = ac.createGain(); A.dry.gain.value = 0.35;
    A.fm = ac.createGain();
    A.sat.connect(A.f1).connect(A.fm); A.sat.connect(A.f2).connect(A.fm); A.sat.connect(A.dry).connect(A.fm);
    A.lp = ac.createBiquadFilter(); A.lp.type = 'lowpass'; A.lp.Q.value = 0.8;
    A.eg = ac.createGain(); A.eg.gain.value = 0;
    A.fm.connect(A.f3).connect(A.lp).connect(A.eg).connect(master);
    A.o1.start(); A.o2.start(); A.o3.start(); A.lfo.start(); A.lfo2.start();

    // ----- intake roar (throttle + rpm) -----
    A.ibp = ac.createBiquadFilter(); A.ibp.type = 'bandpass'; A.ibp.Q.value = 0.9; A.ig = ac.createGain(); A.ig.gain.value = 0;
    noiseSrc().connect(A.ibp).connect(A.ig).connect(master);
    // ----- wind / road rumble -----
    A.wlp = ac.createBiquadFilter(); A.wlp.type = 'lowpass'; A.wlp.frequency.value = 500; A.wg = ac.createGain(); A.wg.gain.value = 0;
    noiseSrc().connect(A.wlp).connect(A.wg).connect(master);
    // ----- tyre squeal: two detuned resonant bands with a slow stick-slip wobble -----
    A.s1 = ac.createBiquadFilter(); A.s1.type = 'bandpass'; A.s1.Q.value = 14; A.s2 = ac.createBiquadFilter(); A.s2.type = 'bandpass'; A.s2.Q.value = 10;
    A.sg = ac.createGain(); A.sg.gain.value = 0; const sn = noiseSrc(); sn.connect(A.s1).connect(A.sg); sn.connect(A.s2).connect(A.sg); A.sg.connect(master);
    A.sw = ac.createOscillator(); A.sw.frequency.value = 23; A.swG = ac.createGain(); A.swG.gain.value = 120; A.sw.connect(A.swG).connect(A.s1.frequency); A.sw.start();
    // ----- nitro -----
    A.nhp = ac.createBiquadFilter(); A.nhp.type = 'highpass'; A.nhp.frequency.value = 1400; A.nbp = ac.createBiquadFilter(); A.nbp.type = 'peaking'; A.nbp.frequency.value = 3200; A.nbp.gain.value = 6;
    A.ng = ac.createGain(); A.ng.gain.value = 0; noiseSrc().connect(A.nhp).connect(A.nbp).connect(A.ng).connect(master);
    // ----- turbo whistle -----
    A.tw = ac.createOscillator(); A.tw.type = 'sine'; A.tw.frequency.value = 1800; A.tw2 = ac.createOscillator(); A.tw2.type = 'sine'; A.tw2.frequency.value = 3600;
    A.twg = ac.createGain(); A.twg.gain.value = 0; A.tw.connect(A.twg); A.tw2.connect(A.twg); A.twg.connect(master); A.tw.start(); A.tw2.start();
    A.tbp = ac.createBiquadFilter(); A.tbp.type = 'bandpass'; A.tbp.Q.value = 2.5; A.tbp.frequency.value = 4500; A.tng = ac.createGain(); A.tng.gain.value = 0;   // compressor "whoosh"
    noiseSrc().connect(A.tbp).connect(A.tng).connect(master);
    initWorklet();
  } catch { ac = null; }
}
export function toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ac.currentTime, 0.05); }

function burst(type, freq, q, len, vol, when = 0) {   // short filtered noise burst
  const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(), t = ac.currentTime + when; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 2); s.stop(t + len + 0.05);
}
export function beep(f, d = 0.15) {   // soft UI tone with an envelope (no clicks)
  if (!ac || muted) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
  o.connect(g).connect(master); o.start(t); o.stop(t + d + 0.02);
}
export function crash(power = 1) {   // body thump + crunch + metallic rattle
  if (!ac || muted) return;
  const t = ac.currentTime;
  burst('lowpass', 700, 0.7, 0.45, 0.5 * power); burst('bandpass', 2400, 1.2, 0.18, 0.18 * power); burst('highpass', 4500, 0.7, 0.35, 0.08 * power, 0.04);
  const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.28);
  g.gain.setValueAtTime(0.4 * power, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.34); o.connect(g).connect(master); o.start(t); o.stop(t + 0.36);
  for (const [fr, dl] of [[1450, 0.02], [2100, 0.05], [3300, 0.09]]) {   // metal ping
    const p = ac.createOscillator(), pg = ac.createGain(); p.frequency.value = fr * (0.95 + Math.random() * 0.1);
    pg.gain.setValueAtTime(0.0001, t + dl); pg.gain.exponentialRampToValueAtTime(0.03 * power, t + dl + 0.005); pg.gain.exponentialRampToValueAtTime(0.0005, t + dl + 0.25);
    p.connect(pg).connect(master); p.start(t + dl); p.stop(t + dl + 0.3);
  }
}

// rpmIn: engine speed 0..1 from the game's gearbox model, spool: turbo spool 0..1 (0 = no turbo), wind: road speed 0..1
export function updateAudio(rpmIn, throttle, slip, nos, active, dt, spool = 0, wind = 0) {
  if (!ac) return;
  if (previewT > 0) { previewT -= dt; const u = 1 - previewT / 2.2; rpmIn = 0.16 + 0.84 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.5) * (u > 0.8 ? 1 - (u - 0.8) * 3 : 1); throttle = u < 0.8 ? 1 : 0.1; active = true; spool = Math.max(spool, ENGINES[engineType].turbo ? Math.min(1, u * 1.4) : 0); }
  rpm += (rpmIn - rpm) * Math.min(1, 10 * dt);
  const t = ac.currentTime, tc = 0.035, f = 36 + rpm * 270, load = throttle;
  A.o1.frequency.setTargetAtTime(f, t, tc); A.o2.frequency.setTargetAtTime(f * 1.004, t, tc); A.o3.frequency.setTargetAtTime(f * 0.5, t, tc);
  A.g3.gain.setTargetAtTime(0.75 - 0.4 * rpm + 0.2 * load, t, 0.1);
  A.mix.gain.setTargetAtTime(0.5 + 0.9 * load, t, 0.05);              // harder on throttle -> more saturation/grit
  A.f1.frequency.setTargetAtTime(160 + rpm * 420, t, 0.06); A.f2.frequency.setTargetAtTime(520 + rpm * 1100, t, 0.06);
  A.dry.gain.setTargetAtTime(0.25 + 0.35 * load, t, 0.05);
  A.lp.frequency.setTargetAtTime(500 + rpm * 2600 + load * 1900, t, 0.05);
  if (wkReady) {   // worklet engine replaces the oscillator fallback
    const E = ENGINES[engineType], P = wk.parameters;
    P.get('rpm').setTargetAtTime(E.idle + rpm * E.span, t, 0.02); P.get('thr').setTargetAtTime(load, t, 0.03);
    P.get('vol').setTargetAtTime(active ? 0.2 + 0.05 * load : 0, t, 0.06); A.eg.gain.setTargetAtTime(0, t, 0.05);
  } else A.eg.gain.setTargetAtTime(active ? 0.16 + 0.1 * load + 0.04 * rpm : 0, t, 0.07);
  A.ibp.frequency.setTargetAtTime(500 + rpm * 1700, t, 0.08);
  A.ig.gain.setTargetAtTime(active ? load * (0.012 + 0.05 * rpm * rpm) : 0, t, 0.06);
  A.wlp.frequency.setTargetAtTime(300 + wind * 1800, t, 0.12);
  A.wg.gain.setTargetAtTime(active ? Math.min(1, wind) ** 1.6 * 0.09 : 0, t, 0.15);
  const sq = Math.max(0, Math.min(1, (slip - 3.5) / 8));
  A.s1.frequency.setTargetAtTime(1500 + slip * 55, t, 0.1); A.s2.frequency.setTargetAtTime(2300 + slip * 70, t, 0.1);
  A.sg.gain.setTargetAtTime(active ? sq * 0.12 : 0, t, 0.05);
  A.ng.gain.setTargetAtTime(nos && active ? 0.08 : 0, t, 0.08);
  A.tw.frequency.setTargetAtTime(1700 + spool * 2600, t, 0.1); A.tw2.frequency.setTargetAtTime(3400 + spool * 5200, t, 0.1);
  A.twg.gain.setTargetAtTime(active ? spool * Math.max(0.25, load) * 0.045 : 0, t, 0.1);
  A.tbp.frequency.setTargetAtTime(3000 + spool * 3500, t, 0.1); A.tng.gain.setTargetAtTime(active ? spool * spool * Math.max(0.2, load) * 0.05 : 0, t, 0.12);

  // lifting off at high revs: exhaust pops / crackle; closing the throttle on a spooled turbo: blow-off hiss
  popT -= dt;
  if (active && popT <= 0 && prevThr > 0.6 && throttle < 0.2 && rpm > 0.55) { const n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) burst('bandpass', 180 + Math.random() * 500, 1.5, 0.07, 0.22, i * (0.05 + Math.random() * 0.09)); popT = 0.6; }
  if (active && spool > 0.45 && prevSpool - spool > 0.0 && prevThr > 0.6 && throttle < 0.2) burst('highpass', 3000, 0.6, 0.55, 0.14);
  prevThr = throttle; prevSpool = spool;
}

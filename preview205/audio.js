// Procedural sound (no audio files). Engine: a twin-turbo V6 in the style of a GT-R, as a source-filter model.
//  * SOURCE: one oscillator whose waveform is a full engine cycle (2 crank turns) of six uneven, damped exhaust pulses;
//    pitch follows rpm smoothly (about 1450 rpm idle .. 7100 rpm redline). Combustion noise is gated at the firing frequency.
//  * FILTER: fixed exhaust resonances, load-dependent saturation and brightness, muffled like a stock turbo car.
//  * GT-R character: twin turbo whistle + intake whoosh that follow the spool, transaxle gear whine, a dual-clutch "brap"
//    on upshifts (short ignition cut), and compressor-surge flutter ("chu-chu-chu") when you lift off under boost.
// Tuning knobs are in CFG below. Plus tyre squeal, nitro whoosh, crash and beeps.
let ac = null, master, noiseBuf, muted = false;
let eng, engCyc, combG, combMod, combGain, drive, satG, body, mid, rasp, eLP, eGain, rough, intakeG, sqGain, sqBP, nosGain;
let t1 = null, t2 = null, tGain = null, tBP = null, tNoise = null;
let rpm = 0.2, load = 0, prevThr = 0, prevSpool = 0, flutterCool = 0, popCool = 0, prevGear = 1, cutUntil = 0;

const CYL = 6;
const CFG = {"exLP": 0.75, "rasp": 3, "comb": 0.7, "bass": 7, "intake": 1.5, "whine": 0.006, "whistle": 0.016, "whoosh": 0.035, "flutter": 0.1, "brap": 0.1, "pops": 0};
let whineO, whineG2;
let galeG, galeF, whisG, whisF, galeV = 0;   // (205) beyond the normal top speed (No limit): air that beats on the car, and a thin whistle
let windG, windBP;   // (201) air rushing past: louder and higher with speed
// 'cruise' rises when the throttle is held but the revs stop climbing (top speed): the engine then sounds settled, not floored
let cruise = 0, lastIn = 0.2, rise = 0, limNext = 0;
// game rpm (0.14 idle .. ~1.05 limiter) -> crankshaft rpm
const crank = r => 400 + r * 6700;   // ~1450 rpm idle .. 7100 rpm redline

// (204) every car has its own engine: cylinders, how unevenly they fire (the burble of a big V8), revs, brightness, bass, turbo and gear whine
const ENGINES = {
  racer: { cyl: 8, uneven: 0.12, rev: 1.05, bright: 1.05, bass: 6, turbo: 0.5 }, muscle: { cyl: 8, uneven: 0.55, rev: 0.82, bright: 0.85, bass: 10, turbo: 0 }, stallion: { cyl: 8, uneven: 0.48, rev: 0.88, bright: 0.92, bass: 9, turbo: 0 },
  aurora: { cyl: 8, uneven: 0.2, rev: 1.05, bright: 1.05, bass: 7, turbo: 1.1 }, vortex: { cyl: 12, uneven: 0.08, rev: 0.98, bright: 1.25, bass: 5, turbo: 0 }, lemans: { cyl: 8, uneven: 0.42, rev: 0.9, bright: 0.95, bass: 9, turbo: 0 },
  rosso: { cyl: 8, uneven: 0.1, rev: 1.02, bright: 1.1, bass: 6, turbo: 1.6 }, azure: { cyl: 6, uneven: 0.16, rev: 1.08, bright: 1.05, bass: 6, turbo: 0.7 }, proto: { cyl: 8, uneven: 0.02, rev: 1.12, bright: 1.45, bass: 3, turbo: 0 },
  toro: { cyl: 12, uneven: 0.12, rev: 1.04, bright: 1.3, bass: 5, turbo: 0 }, ion: { cyl: 10, uneven: 0.05, rev: 1.2, bright: 1.35, bass: 3, turbo: 0.2 }, apex: { cyl: 6, uneven: 0.05, rev: 1.2, bright: 1.25, bass: 5, turbo: 0 },
  kaze: { cyl: 4, uneven: 0.1, rev: 1.12, bright: 1.1, bass: 6, turbo: 0 }, raijin: { cyl: 6, uneven: 0.18, rev: 1, bright: 1, bass: 7, turbo: 1.2 }, royale: { cyl: 16, uneven: 0.2, rev: 0.86, bright: 0.95, bass: 9, turbo: 1.5 }, ember: { cyl: 4, uneven: 0.12, rev: 1.05, bright: 1.1, bass: 6, turbo: 0.8 },
};
const V6 = { cyl: CYL, uneven: 0.18, rev: 1, bright: 1, bass: CFG.bass, turbo: 1 };
let E = V6, engId = '', wantId = '';
const waves = new Map();   // one wave per kind of engine, kept
const waveOf = e => { const k = e.cyl + ':' + e.uneven; if (!waves.has(k)) waves.set(k, engineWave(e.cyl, e.uneven)); return waves.get(k); };
/** The player's engine (car id). */
export function setEngine(id) {
  wantId = id; if (!ac || id === engId) return;
  engId = id; E = ENGINES[id] || V6; eng.setPeriodicWave(waveOf(E)); body.gain.setTargetAtTime(E.bass, ac.currentTime, 0.1);
}
// One engine cycle (720 deg) as a PeriodicWave: one damped exhaust pulse per cylinder, with variation from cylinder to cylinder.
function engineWave(CYL = 6, uneven = 0.18) {
  const L = 2048, x = new Float32Array(L), S = Float32Array.from({ length: L }, (_, i) => Math.sin(2 * Math.PI * i / L)), wd = Math.min(1.25, 6 / CYL);
  const amp = [1, 0.3, 0.75, 0.0, 0.85, 0.35, 0.8, 0.1, 0.95, 0.2, 0.7, 0.05, 0.9, 0.4, 0.8, 0.15].map(v => 1 - uneven * (1 - v)), jit = [0, 0.5, -0.35, 0.4, -0.5, 0.25, 0.1, -0.4, 0.3, -0.15, 0.45, -0.3, 0.2, -0.45, 0.35, -0.1].map(v => v * uneven * 0.4);
  for (let k = 0; k < CYL; k++) {
    const start = (k / CYL + jit[k] / CYL + 1) % 1;
    for (let i = 0; i < L; i++) {
      let tau = i / L - start; if (tau < 0) tau += 1; tau /= wd;
      if (tau > 0.16) continue;
      // blowdown: a sharp positive spike, then a damped ringing pressure wave
      x[i] += amp[k] * (Math.exp(-tau / 0.012) * 1.2 + Math.exp(-tau / 0.03) * Math.sin(2 * Math.PI * tau / 0.055) * 0.9);
    }
  }
  let m = 0; for (let i = 0; i < L; i++) m += x[i]; m /= L; for (let i = 0; i < L; i++) x[i] -= m;
  const H = 160, re = new Float32Array(H), im = new Float32Array(H);
  for (let n = 1; n < H; n++) {
    let a = 0, b = 0;
    for (let i = 0, j = 0; i < L; i++, j = (j + n) & (L - 1)) { a += x[i] * S[(j + L / 4) & (L - 1)]; b += x[i] * S[j]; }   // (a sine table: 70 ms -> 2 ms, no hitch when a race starts)
    a *= 2; b *= 2;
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
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }   // 'suspended' or (iOS, after a call / lock) 'interrupted'
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.95 * vol; 
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;   // (204) hard crashes never crackle
    master.connect(comp).connect(lim).connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // (204) the place around the car: a short, dull echo off walls and hills. Bangs, engine and rivals go into it a little.
    fxBus = ac.createGain(); fxBus.connect(master);
    { const n = Math.floor(ac.sampleRate * 0.8), ir = ac.createBuffer(1, n, ac.sampleRate), q = ir.getChannelData(0); let lpv = 0;
      for (let i = 0; i < n; i++) { const s = i / ac.sampleRate, a = 0.12 + 0.5 * Math.exp(-s * 6); lpv += ((Math.random() * 2 - 1) - lpv) * a; q[i] = s < 0.018 ? 0 : lpv * Math.exp(-s * 7.5); }
      const cv = ac.createConvolver(); cv.buffer = ir; echoIn = ac.createGain(); echoIn.gain.value = 0.22; const out = ac.createGain(); out.gain.value = 0.9; fxBus.connect(echoIn); echoIn.connect(cv).connect(out).connect(master); }
    const loop = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random() * 1.5); return s; };

    // ---- source ----
    eng = ac.createOscillator(); eng.setPeriodicWave(waveOf(V6));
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
    body = ac.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 150; body.Q.value = 1.1; body.gain.value = CFG.bass;
    mid = ac.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 520; mid.Q.value = 1.4; mid.gain.value = 4;
    rasp = ac.createBiquadFilter(); rasp.type = 'peaking'; rasp.frequency.value = 1600; rasp.Q.value = 1.6; rasp.gain.value = 2;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 45; hp.Q.value = 0.7;
    eLP = ac.createBiquadFilter(); eLP.type = 'lowpass'; eLP.frequency.value = 1200; eLP.Q.value = 0.6;
    eGain = ac.createGain(); eGain.gain.value = 0;
    srcG.connect(drive); combGain.connect(drive);
    drive.connect(sat).connect(satG).connect(hp).connect(body).connect(mid).connect(rasp).connect(eLP).connect(eGain).connect(fxBus);
    eng.start(); combMod.start();

    windG = ac.createGain(); windG.gain.value = 0; windBP = ac.createBiquadFilter(); windBP.type = 'bandpass'; windBP.frequency.value = 500; windBP.Q.value = 0.5; loop().connect(windBP).connect(windG).connect(master);
    galeG = ac.createGain(); galeG.gain.value = 0; galeF = ac.createBiquadFilter(); galeF.type = 'lowpass'; galeF.frequency.value = 160; galeF.Q.value = 0.9;
    { const beat = ac.createGain(); beat.gain.value = 0.65; for (const [f, d] of [[3.1, 0.22], [7.7, 0.13]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = d; o.connect(g).connect(beat.gain); o.start(); } loop().connect(galeF).connect(beat).connect(galeG).connect(master); }
    whisG = ac.createGain(); whisG.gain.value = 0; whisF = ac.createBiquadFilter(); whisF.type = 'bandpass'; whisF.frequency.value = 2400; whisF.Q.value = 9; loop().connect(whisF).connect(whisG).connect(master);
    whineO = ac.createOscillator(); whineO.type = 'triangle'; whineG2 = ac.createGain(); whineG2.gain.value = 0; whineO.connect(whineG2).connect(master); whineO.start();
    // intake breath
    const ib = ac.createBiquadFilter(); ib.type = 'bandpass'; ib.frequency.value = 900; ib.Q.value = 0.7; intakeG = ac.createGain(); intakeG.gain.value = 0; loop().connect(ib).connect(intakeG).connect(master);

    // ---- turbo: two whistles + spool whoosh ----
    t1 = ac.createOscillator(); t1.type = 'sine'; t2 = ac.createOscillator(); t2.type = 'sine'; tGain = ac.createGain(); tGain.gain.value = 0;
    t1.connect(tGain); t2.connect(tGain); { const w = ac.createOscillator(), wg = ac.createGain(); w.frequency.value = 7; wg.gain.value = 18; w.connect(wg); wg.connect(t1.detune); wg.connect(t2.detune); w.start(); } tGain.connect(master); t1.start(); t2.start();
    tBP = ac.createBiquadFilter(); tBP.type = 'bandpass'; tBP.frequency.value = 3500; tBP.Q.value = 2; tNoise = ac.createGain(); tNoise.gain.value = 0; loop().connect(tBP).connect(tNoise).connect(master);

    // ---- tyres / nitro ----
    sqBP = ac.createBiquadFilter(); sqBP.type = 'bandpass'; sqBP.frequency.value = 1800; sqBP.Q.value = 6;
    sqGain = ac.createGain(); sqGain.gain.value = 0; loop().connect(sqBP).connect(sqGain).connect(master);
    // (204) the screech itself: noise through two narrow, wandering resonances (rubber sticking and slipping)
    scrG = ac.createGain(); scrG.gain.value = 0; scr = [820, 1240].map((f, k) => { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 26; const g = ac.createGain(); g.gain.value = k ? 2.2 : 3.2; loop().connect(b).connect(g).connect(scrG); return b; }); scrG.connect(fxBus);
    // road roar (tarmac), a deeper rattle on grass and gravel, and the rumble strip of a kerb
    roadF = ac.createBiquadFilter(); roadF.type = 'lowpass'; roadF.frequency.value = 220; roadF.Q.value = 0.5; roadG = ac.createGain(); roadG.gain.value = 0; loop().connect(roadF).connect(roadG).connect(master);
    dirtF = ac.createBiquadFilter(); dirtF.type = 'bandpass'; dirtF.frequency.value = 340; dirtF.Q.value = 0.7; dirtG = ac.createGain(); dirtG.gain.value = 0; loop().connect(dirtF).connect(dirtG).connect(master);
    { const am = ac.createGain(); am.gain.value = 0; dirtAm = am; const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 14; loop().connect(l).connect(am).connect(dirtG.gain); }
    kerbO = ac.createOscillator(); kerbO.type = 'sawtooth'; kerbO.frequency.value = 30; const kl = ac.createBiquadFilter(); kl.type = 'lowpass'; kl.frequency.value = 260; kerbG = ac.createGain(); kerbG.gain.value = 0; kerbO.connect(kl).connect(kerbG).connect(master); kerbO.start();
    // the two nearest rivals: an engine each, placed left / right, with the pitch drop as they go by
    riv = [0, 1].map(() => { const o = ac.createOscillator(); o.setPeriodicWave(waveOf(V6)); const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 900; const g = ac.createGain(); g.gain.value = 0; const p = ac.createStereoPanner ? ac.createStereoPanner() : null; o.connect(l).connect(g); if (p) g.connect(p).connect(fxBus); else g.connect(fxBus); o.start(); return { o, l, g, p, key: '', id: null }; });
    // (205) a crowd (noise in the range of voices, uneven like shouting) and the sea (deep noise that swells), both placed left / right
    { const pan = () => ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(), am = (rate, depth, to) => { const l = ac.createBiquadFilter(), d = ac.createGain(); l.type = 'lowpass'; l.frequency.value = rate; d.gain.value = depth; loop().connect(l).connect(d).connect(to.gain); };
      crowdG = ac.createGain(); crowdG.gain.value = 0; crowdP = pan(); const body = ac.createGain(); body.gain.value = 0.7; am(5, 3.5, body);
      for (const [f, q, k] of [[480, 1.6, 1], [980, 2.2, 0.75], [1750, 2.5, 0.3]]) { const b = ac.createBiquadFilter(), g = ac.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = k; loop().connect(b).connect(g).connect(body); if (f === 1750) crowdHi = g; }
      body.connect(crowdG).connect(crowdP).connect(fxBus);
      seaG = ac.createGain(); seaG.gain.value = 0; seaP = pan(); const sl = ac.createBiquadFilter(), sw = ac.createGain(), o = ac.createOscillator(), od = ac.createGain(); sl.type = 'lowpass'; sl.frequency.value = 700; sw.gain.value = 0.6; o.frequency.value = 0.13; od.gain.value = 0.38; o.connect(od).connect(sw.gain); o.start(); loop().connect(sl).connect(sw).connect(seaG).connect(seaP).connect(master); }
    const nhp = ac.createBiquadFilter(); nhp.type = 'highpass'; nhp.frequency.value = 1500;
    nosGain = ac.createGain(); nosGain.gain.value = 0; loop().connect(nhp).connect(nosGain).connect(master);
    engId = ''; if (wantId) setEngine(wantId);
  } catch { ac = null; }
}
let crowdG, crowdP, crowdHi, seaG, seaP;
let fxBus, echoIn, scrG, scr = [], roadF, roadG, dirtF, dirtG, dirtAm, kerbO, kerbG, riv = [];
/** (204) what the tyres run on. sp: m/s, off: on grass / gravel, kerb: on a kerb, slip: how much the tyres slide */
export function updateRoad(sp, off, kerb, slip, on) {
  if (!ac || !roadG) return;
  const t = ac.currentTime, v = on ? Math.min(1, sp / 80) : 0, k = Math.max(0, Math.min(1, (slip - 4) / 9)) * (off ? 0.12 : 1) * (on ? 1 : 0);
  roadG.gain.setTargetAtTime(off ? v * 0.12 : v * 0.4, t, 0.12); roadF.frequency.setTargetAtTime(140 + v * 420, t, 0.12);
  dirtG.gain.setTargetAtTime(off ? 0.12 + v * 0.3 : 0, t, 0.06); dirtAm.gain.setTargetAtTime(off ? v * 1.6 : 0, t, 0.06); dirtF.frequency.setTargetAtTime(240 + v * 320, t, 0.1);
  kerbG.gain.setTargetAtTime(kerb && sp > 6 ? 0.1 + v * 0.14 : 0, t, 0.025); kerbO.frequency.setTargetAtTime(Math.max(8, Math.min(75, sp * 0.95)), t, 0.04);
  scrG.gain.setTargetAtTime(k * 0.34, t, 0.05); const w = Math.sin(t * 7.3) * 30 + Math.sin(t * 17.9) * 18; scr[0].frequency.setTargetAtTime(760 + slip * 14 + w, t, 0.05); scr[1].frequency.setTargetAtTime(1180 + slip * 20 - w * 1.4, t, 0.05);
}
/** (205) what is around the road: crowd and sea 0..1 (how near), their side -1..1, cheer 0..1 (they shout more when somebody drifts or fights) */
export function updatePlace(crowd, crowdPan, cheer, sea, seaPan) {
  if (!ac || !crowdG) return; const t = ac.currentTime;
  crowdG.gain.setTargetAtTime(crowd * (0.55 + 0.45 * cheer), t, 0.25); crowdHi.gain.setTargetAtTime(0.25 + 0.8 * cheer, t, 0.3); if (crowdP.pan) crowdP.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, crowdPan)), t, 0.15);
  seaG.gain.setTargetAtTime(sea * 0.35, t, 0.5); if (seaP.pan) seaP.pan.setTargetAtTime(Math.max(-0.7, Math.min(0.7, seaPan)), t, 0.3);
}
/** (204) nearest rivals, at most two: [{ id, car, d (m), pan (-1..1), sp (m/s), vr (m/s, > 0 = coming closer) }] */
export function updateRivals(list, on) {
  if (!ac || !riv.length) return;
  const t = ac.currentTime;
  for (const v of riv) if (!on || !list.some(r => r.id === v.id)) v.id = null;
  for (const r of on ? list : []) { let v = riv.find(q => q.id === r.id); if (!v) { v = riv.find(q => q.id === null); if (!v) continue; v.id = r.id; }
    const e = ENGINES[r.car] || V6, key = e.cyl + ':' + e.uneven; if (v.key !== key) { v.key = key; v.o.setPeriodicWave(waveOf(e)); }
    const gears = [0, 16, 27, 39, 52, 67, 200], g = Math.max(1, gears.findIndex(q => r.sp < q)), rv = 0.45 + 0.5 * Math.min(1, (r.sp - gears[g - 1]) / Math.min(22, gears[g] - gears[g - 1]));   // a gearbox of its own
    v.o.frequency.setTargetAtTime(crank(rv) * e.rev / 120 * 343 / (343 - Math.max(-90, Math.min(90, r.vr))), t, 0.06);
    v.l.frequency.setTargetAtTime(500 + 2600 * e.bright / (1 + r.d / 14), t, 0.08); v.g.gain.setTargetAtTime(0.6 / (1 + (r.d / 7) ** 1.5), t, 0.08); if (v.p) v.p.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, r.pan)), t, 0.06); }
  for (const v of riv) if (v.id === null) v.g.gain.setTargetAtTime(0, t, 0.15);
}
/** For tests: how hot the fire sounds (0 = silent) and whether its nodes exist */
export const fireState = () => ({ v: fireV, made: !!fireG });
/** For tests: loudness at the output over the last ~40 ms { rms, peak } */
let probeN = null;
export function probe() { if (!ac) return null; if (!probeN) { probeN = ac.createAnalyser(); probeN.fftSize = 4096; master.connect(probeN); } const b = new Float32Array(4096); probeN.getFloatTimeDomainData(b); let s = 0, p = 0; for (const x of b) { s += x * x; p = Math.max(p, Math.abs(x)); } const f = new Float32Array(2048); probeN.getFloatFrequencyData(f); return { rms: Math.sqrt(s / 4096), peak: p, f, hz: ac.sampleRate / 4096 }; }
export function pauseAudio(on) { if (!ac) return; try { (on ? ac.suspend() : ac.resume())?.catch?.(() => {}); } catch {} }
// (preview 52, idea 23) overall volume steps (1 / 0.55 / 0.3), applied to the master gain
let vol = 1;
export function setVolume(v) { vol = v; if (master && !muted) master.gain.setTargetAtTime(0.95 * vol, ac.currentTime, 0.05); }
export const getVolume = () => vol;
export function setMuted(m) { muted = !!m; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.95 * vol, ac.currentTime, 0.05); }
export function toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.95 * vol, ac.currentTime, 0.05); }
export function beep(f, d = 0.15) {
  if (!ac || muted) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
  o.connect(g).connect(master); o.start(t); o.stop(t + d + 0.02);
}
// (preview 83, idea 81) a short arpeggio "stinger" (a small chord played note by note): GO! and the finish; follows mute and the volume
export let stingerCount = 0;
export function stinger(notes = [523, 659, 784], gap = 0.07) {
  stingerCount++;
  if (!ac || muted) return;
  const t0 = ac.currentTime;
  notes.forEach((f, k) => {
    const o = ac.createOscillator(), g = ac.createGain(), t = t0 + k * gap;
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.28);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.3);
  });
}
export function crash(power = 1) {
  // a layered impact (instead of one boomy noise burst): sharp click + metal crunch + body thud + a short ring + falling debris
  if (!ac || muted) return;
  const p = Math.max(0.15, Math.min(1.6, power)), t = ac.currentTime + 0.005, r = 0.9 + Math.random() * 0.2;   // r: every crash a little different
  burst(t, 3200 * r, 0.7, 0.30 * p, 0.03);                         // 1 the first bright click of contact
  burst(t, 700 * r, 0.9, 0.40 * p, 0.14 + 0.06 * p);               // 2 crunch (low part lasts longer)
  burst(t + 0.012, 1700 * r, 1.4, 0.26 * p, 0.11);
  const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sine';   // 3 body thud: a sine falling in pitch
  o.frequency.setValueAtTime(130 * r, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
  og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.5 * p, t + 0.008); og.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  o.connect(og).connect(fxBus); o.start(t); o.stop(t + 0.3);
  if (p > 0.5) for (const [f, a] of [[430 * r, 0.07], [1170 * r, 0.045]]) {   // 4 a short metal ring on harder hits
    const m = ac.createOscillator(), mg = ac.createGain(); m.type = 'triangle'; m.frequency.value = f;
    mg.gain.setValueAtTime(0.0001, t + 0.004); mg.gain.exponentialRampToValueAtTime(a * p, t + 0.012); mg.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
    m.connect(mg).connect(fxBus); m.start(t); m.stop(t + 0.4);
  }
  if (p > 0.75) for (let i = 0; i < 9; i++) burst(t + 0.04 + Math.random() * 0.45, 5200 + Math.random() * 4200, 14, 0.10 * p * Math.random(), 0.05);   // (204) glass
  const n = Math.round(2 + 6 * Math.min(1, p));                   // 5 bits of debris landing
  for (let i = 0; i < n; i++) burst(t + 0.05 + Math.random() * 0.3, 3500 + Math.random() * 3500, 2, 0.04 + Math.random() * 0.05, 0.02);
}
function burst(t, f, q, peak, len) {   // short filtered noise pop
  const src = ac.createBufferSource(); src.buffer = noiseBuf; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
  src.connect(bp).connect(g).connect(fxBus); src.start(t, Math.random() * 1.5); src.stop(t + len + 0.02);
}
function flutter() {   // compressor surge chatter when the throttle snaps shut under boost: chu-chu-chu-chu
  const n = 7; for (let i = 0; i < n; i++) burst(ac.currentTime + 0.03 + i * 0.065, 2600 - i * 160, 1.1, CFG.flutter * Math.pow(0.78, i), 0.055);
}
function brap() {      // dual-clutch upshift: ignition cut burst
  const t = ac.currentTime; burst(t, 420, 0.8, CFG.brap, 0.05); burst(t + 0.03, 900, 0.9, CFG.brap * 0.6, 0.04);
}
function crackle(n) {  // exhaust pops/crackle on overrun
  let t = ac.currentTime + 0.05;
  for (let i = 0; i < n; i++) { t += 0.03 + Math.random() * 0.12; burst(t, 500 + Math.random() * 900, 0.9, 0.05 + Math.random() * 0.08, 0.02 + Math.random() * 0.03); }
}
export function backfire(power = 1) {   // (201) a hard exhaust bang followed by a few pops
  if (!ac || muted) return;
  const t = ac.currentTime + 0.005;
  burst(t, 260, 0.7, 0.34 * power, 0.09); burst(t + 0.004, 1800, 0.8, 0.14 * power, 0.03);
  crackle(2 + Math.floor(Math.random() * 3));
}
// (205) THE CAR BURNS: a deep fluttering roar with crackling in it. v = 0 .. 1 how hot; the nodes are made when it burns for the first time and stay silent afterwards
let fireG = null, fireF, fireV = 0, fireNext = 0;
export function fireSound(v) {
  if (!ac || (!fireG && !v)) return; const t = ac.currentTime;
  if (!fireG) {
    const src = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random() * 1.5); return s; }, flick = ac.createGain(); flick.gain.value = 0.7;
    fireG = ac.createGain(); fireG.gain.value = 0; fireF = ac.createBiquadFilter(); fireF.type = 'lowpass'; fireF.frequency.value = 420; fireF.Q.value = 0.8;
    const slow = src(), sl = ac.createBiquadFilter(), sg = ac.createGain(); slow.playbackRate.value = 0.05; sl.type = 'lowpass'; sl.frequency.value = 11; sg.gain.value = 5; slow.connect(sl).connect(sg).connect(flick.gain);   // the flutter: very slow noise moves the loudness, so it never repeats like a beat
    src().connect(fireF).connect(flick).connect(fireG).connect(master);
  }
  if (v !== fireV) { fireG.gain.setTargetAtTime(v ? 0.34 + 0.4 * v : 0, t, v ? 0.12 : 0.3); fireF.frequency.setTargetAtTime(360 + 520 * v, t, 0.2); fireV = v; }
  if (v && !muted && t > fireNext) { fireNext = t + 0.03 + Math.random() * 0.13; burst(t + 0.01, 1500 + Math.random() * 3200, 3, (0.05 + 0.1 * Math.random()) * (0.6 + 0.4 * v), 0.012 + Math.random() * 0.02); }
}
// (205) A RIVAL FLIES OFF: air rushes past, and a slide whistle goes up and comes down again like in a cartoon. pan -1 .. 1, air = seconds until it lands
export function flyAway(pan = 0, air = 3) {
  if (!ac || muted) return; const t = ac.currentTime + 0.01, len = Math.max(1.2, Math.min(4, air)), P = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); if (P.pan) { P.pan.setValueAtTime(Math.max(-0.6, Math.min(0.6, pan * 0.4)), t); P.pan.linearRampToValueAtTime(Math.max(-0.8, Math.min(0.8, pan)), t + len); } P.connect(fxBus);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1900, t + 0.35); f.frequency.exponentialRampToValueAtTime(420, t + 1.1);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.22); g.gain.exponentialRampToValueAtTime(0.001, t + 1.15); s.connect(f).connect(g).connect(P); s.start(t); s.stop(t + 1.2);
  const o = ac.createOscillator(), v = ac.createOscillator(), vg = ac.createGain(), og = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(1250, t + len * 0.45); o.frequency.exponentialRampToValueAtTime(330, t + len); v.frequency.value = 6.5; vg.gain.value = 16; v.connect(vg).connect(o.frequency);
  og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.11, t + 0.25); og.gain.setValueAtTime(0.11, t + len * 0.8); og.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(og).connect(P); o.start(t); v.start(t); o.stop(t + len + 0.05); v.stop(t + len + 0.05); o.onended = () => P.disconnect();
}
// (205) CONCRETE BREAKS: a dull blow, grinding, then stones that patter down. d = how deep the wall went in (0.1 .. 0.8 m)
export function wallBreak(d = 0.4) {
  if (!ac || muted) return; const t = ac.currentTime + 0.005, p = Math.min(1, 0.35 + d);
  const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(85, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.3); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6 * p, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4); o.connect(g).connect(fxBus); o.start(t); o.stop(t + 0.42);
  burst(t + 0.01, 330, 0.6, 0.4 * p, 0.32); for (let i = 0; i < 5; i++) burst(t + 0.03 + i * 0.045 + Math.random() * 0.02, 600 + Math.random() * 700, 1.6, 0.22 * p, 0.06);
  for (let i = 0, n = Math.round(5 + 16 * d); i < n; i++) burst(t + 0.18 + Math.pow(Math.random(), 1.3) * 0.95, 850 + Math.random() * 1500, 5, (0.07 + 0.12 * Math.random()) * p, 0.018 + Math.random() * 0.02);
}
// (205) a tumbleweed under the car: dry twigs snapping
export function twigs() { if (!ac || muted) return; const t = ac.currentTime + 0.005; for (let i = 0; i < 9; i++) burst(t + Math.pow(Math.random(), 1.5) * 0.22, 1400 + Math.random() * 3000, 4, 0.06 + 0.10 * Math.random(), 0.012 + Math.random() * 0.02); burst(t, 420, 0.8, 0.10, 0.08); }
// rpmIn: engine speed 0..~1.05 from the game's gearbox model, throttle 0/1, spool: turbo spool 0..1
export function updateAudio(rpmIn, throttle, slip, nos, active, dt, spool = 0, wind = 0, gear = 1, gearbox = 'auto') {
  if (!ac) return;
  const t = ac.currentTime;
  rpm += (rpmIn - rpm) * Math.min(1, 10 * dt);
  if (windG) { const w = active ? Math.max(0, (Math.min(1, wind) - 0.2) / 0.8) : 0; windG.gain.setTargetAtTime(w * w * 0.34, t, 0.15); windBP.frequency.setTargetAtTime(350 + w * 1400, t, 0.15);
    const g = active && wind > 1 ? 1 - Math.exp(-(wind - 1) * 1.6) : 0;   // 0 at the normal top speed, 0.8 at twice that; never more than 1
    if (g || galeV) { galeV = g; galeG.gain.setTargetAtTime(g * 1.5, t, 0.2); galeF.frequency.setTargetAtTime(150 + g * 260, t, 0.2); whisG.gain.setTargetAtTime(g * g * 0.7, t, 0.25); whisF.frequency.setTargetAtTime(2100 + g * 1500, t, 0.25); } }
  // --- steady top speed: the car is no longer pulling, so the engine stops sounding like it is straining ---
  rise += ((rpmIn - lastIn) / Math.max(dt, 1e-3) - rise) * Math.min(1, 3 * dt); lastIn = rpmIn;
  const steady = throttle > 0.5 && rpm > 0.45 && Math.abs(rise) < 0.03;
  cruise = Math.max(0, Math.min(1, cruise + (steady ? dt / 2.5 : -dt / 0.4)));
  // rev limiter (manual gearbox stuck at the redline): bounce off it instead of holding one note
  if (active && throttle > 0.5 && rpmIn >= 0.99 && t >= limNext) { cutUntil = t + 0.05; limNext = t + 0.1 + Math.random() * 0.04; }
  // gear change: the gearbox briefly cuts the throttle
  if (gearbox !== 'cvt' && gear !== prevGear && active) { cutUntil = t + (gear > prevGear ? 0.09 : 0.07); if (gear > prevGear && CFG.brap > 0 && throttle > 0.5) brap(); }
  prevGear = gear;
  const thr = t < cutUntil ? 0 : throttle;
  load += (thr - load) * Math.min(1, (t < cutUntil ? 25 : 12) * dt);
  const ld = load * (1 - 0.65 * cruise);                         // perceived load: lighter once the car is no longer pulling

  const cam = crank(rpm) * E.rev / 120;             // one engine cycle (2 crank turns) per second
  eng.frequency.setTargetAtTime(cam, t, 0.03);
  combMod.frequency.setTargetAtTime(cam * E.cyl, t, 0.03);
  combGain.gain.setTargetAtTime((0.03 + 0.12 * ld) * CFG.comb, t, 0.05);
  drive.gain.setTargetAtTime(0.8 + 1.6 * ld + 0.4 * rpm, t, 0.05);      // more load = harder, raspier
  satG.gain.setTargetAtTime(0.75 - 0.25 * ld, t, 0.05);
  rough.gain.setTargetAtTime(0.06 + 0.2 * Math.max(0, 1 - rpm * 3), t, 0.2);   // idle is lumpier
  eLP.frequency.setTargetAtTime((700 + rpm * 2600 + ld * 2200) * CFG.exLP * E.bright, t, 0.05);
  rasp.gain.setTargetAtTime(1 + CFG.rasp * ld * rpm, t, 0.08);
  eGain.gain.setTargetAtTime(active ? (0.16 + 0.16 * ld + 0.08 * rpm) * (1 - 0.15 * cruise) : 0, t, active && eGain.gain.value < 0.05 ? 0.25 : 0.06);   // soft fade-in when the race starts, no thump
  intakeG.gain.setTargetAtTime(active ? ld * rpm * 0.02 * CFG.intake : 0, t, 0.08);
  whineO.frequency.setTargetAtTime(380 + rpm * 1500, t, 0.05); whineG2.gain.setTargetAtTime(active ? CFG.whine * (0.3 + rpm) * (0.5 + 0.5 * ld) : 0, t, 0.08);

  sqGain.gain.setTargetAtTime(Math.max(0, Math.min(1, (slip - 3.5) / 8)) * 0.045, t, 0.05);
  sqBP.frequency.setTargetAtTime(1500 + slip * 55, t, 0.1);
  nosGain.gain.setTargetAtTime(nos ? 0.07 : 0, t, 0.08);
  // turbo
  const tf = 1500 + spool * (2500 + 1500 * rpm); t1.frequency.setTargetAtTime(tf, t, 0.12); t2.frequency.setTargetAtTime(tf * 1.07, t, 0.12);
  tGain.gain.setTargetAtTime(active ? spool * spool * Math.max(0.2, throttle) * CFG.whistle * E.turbo * (1 - 0.6 * cruise) : 0, t, 0.1);
  tBP.frequency.setTargetAtTime(2800 + spool * 2800, t, 0.1); tNoise.gain.setTargetAtTime(active ? spool * spool * Math.max(0.15, throttle) * CFG.whoosh * E.turbo * (1 - 0.4 * cruise) : 0, t, 0.12);

  flutterCool -= dt; popCool -= dt;
  if (active && !muted && prevThr > 0.7 && throttle < 0.2) {
    if (CFG.flutter > 0 && E.turbo > 0.3 && flutterCool <= 0 && prevSpool > 0.5 && rpm > 0.3) { flutter(); flutterCool = 1.2; }
    if (CFG.pops && popCool <= 0 && rpm > 0.45) { crackle(CFG.pops + Math.floor(rpm * 3)); popCool = 1.5; }
  }
  prevThr = throttle; prevSpool = spool;
}

// ---------- menu music: a small looping synth racing tune (A minor: Am - F - C - G), made in Web Audio, no files ----------
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const ROOTS = [45, 41, 48, 43];
const BASS = [0, null, 0, null, 12, null, 0, null, 0, null, 0, null, 12, null, 7, null];
const LEAD = [
  [69, null, 72, null, 76, null, 74, 72, 69, null, null, 67, 69, null, null, null],
  [65, null, 69, null, 72, null, 74, 72, 69, null, null, 67, 65, null, null, null],
  [67, null, 72, null, 76, null, 79, 76, 74, null, 72, null, 74, null, null, null],
  [71, null, 74, null, 79, null, 77, 76, 74, null, null, 72, 71, null, 74, null]];
const STEP = 60 / 126 / 4;   // sixteenth notes at 126 bpm
let musicG = null, musicOn = false, musicTimer = null, mNext = 0, mStep = 0;
function tone(type, f, t, len, vol, cut) {
  const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
  o.type = type; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = cut;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(lp).connect(g).connect(musicG); o.start(t); o.stop(t + len + 0.02);
}
function hit(t, f0, f1, len, vol) {   // kick drum: a fast pitch drop
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(musicG); o.start(t); o.stop(t + len + 0.02);
}
function noiseHit(t, type, f, len, vol) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.frequency.value = f;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(fl).connect(g).connect(musicG); s.start(t, Math.random()); s.stop(t + len + 0.02);
}
function musicStep(k, t) {
  const bar = Math.floor(k / 16) % 4, s = k % 16, root = ROOTS[bar];
  if (BASS[s] != null) tone('sawtooth', mtof(root + BASS[s]), t, STEP * 1.8, 0.16, 700);
  const n = LEAD[bar][s]; if (n != null) tone('square', mtof(n), t, STEP * 2.6, 0.05, 2400);
  if (s % 4 === 0) hit(t, 130, 45, 0.16, 0.5);
  if (s === 4 || s === 12) noiseHit(t, 'bandpass', 1800, 0.12, 0.18);
  if (s % 4 === 2) noiseHit(t, 'highpass', 7000, 0.04, 0.08);
}
/** Menu music on/off (fades in and out). Needs startAudio() first (browsers only allow sound after a tap/click). */
export function setMusic(on) {
  if (!ac || on === musicOn) return;
  musicOn = on;
  if (!musicG) { musicG = ac.createGain(); musicG.gain.value = 0; musicG.connect(master); }
  const t = ac.currentTime;
  musicG.gain.cancelScheduledValues(t); musicG.gain.setTargetAtTime(on ? 0.55 : 0, t, on ? 0.4 : 0.25);
  if (on) {
    clearTimeout(musicTimer); musicTimer = null;
    mNext = t + 0.05; mStep = 0;
    const tick = () => { if (!musicOn) return; while (mNext < ac.currentTime + 0.15) { musicStep(mStep++, mNext); mNext += STEP; } musicTimer = setTimeout(tick, 30); };
    tick();
  } else { clearTimeout(musicTimer); musicTimer = null; }
}
export const musicPlaying = () => musicOn;

// ---------- race music: soft background while racing (chill synthwave, 96 bpm), made in Web Audio, no files ----------
// Warm detuned pad chords with a slow filter swell, a plucked arpeggio with a tape-style echo, a round sub bass and light
// drums. 8 bars: Am9 - Fmaj9 - Cmaj9 - G6 - Am9 - Fmaj9 - Dm9 - Esus4/E. Mixed low, under the engine.
const R_STEP = 60 / 96 / 4;
const R_CHORDS = [[57, 60, 64, 67, 71], [53, 57, 60, 64, 67], [48, 52, 55, 59, 62], [55, 59, 62, 64, 69],
  [57, 60, 64, 67, 71], [53, 57, 60, 64, 67], [50, 53, 57, 60, 64], [52, 57, 59, 64, 68]];
const R_ARP = [[0, 2, 4, 3, 1, 3, 2, 4], [0, 3, 2, 4, 1, 4, 3, 2]];   // chord-tone order of the plucks, two patterns
let raceG = null, raceBus = null, raceOn = false, raceTimer = null, rNext = 0, rStep = 0;
function raceInit() {
  raceG = ac.createGain(); raceG.gain.value = 0; raceG.connect(master);
  raceBus = ac.createGain(); raceBus.connect(raceG);
  const d = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter(), wet = ac.createGain();   // echo
  d.delayTime.value = R_STEP * 3; fb.gain.value = 0.38; lp.type = 'lowpass'; lp.frequency.value = 2200; wet.gain.value = 0.5;
  raceBus.connect(d); d.connect(lp).connect(fb).connect(d); lp.connect(wet).connect(raceG);
}
function rVoice(type, f, t, a, len, vol, cut, out = raceBus, detune = 0) {
  const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
  o.type = type; o.frequency.value = f; o.detune.value = detune; lp.type = 'lowpass'; lp.frequency.value = cut;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  o.connect(lp).connect(g).connect(out); o.start(t); o.stop(t + len + 0.05);
  return lp;
}
function racePad(t, notes, len) {
  for (const n of notes.slice(0, 4)) for (const dt of [-8, 8]) {
    const lp = rVoice('sawtooth', mtof(n), t, 0.7, len, 0.018, 500, raceG, dt);
    lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(1400, t + len * 0.5); lp.frequency.linearRampToValueAtTime(600, t + len);   // slow swell
  }
}
function raceStep(k, t) {
  const bar = Math.floor(k / 16) % 8, s = k % 16, ch = R_CHORDS[bar], root = ch[0];
  if (s === 0) racePad(t, ch, R_STEP * 16 + 0.3);
  if (s % 2 === 0) { const pat = R_ARP[Math.floor(k / 128) % 2], n = ch[pat[(s / 2) % 8]] + 12; rVoice('triangle', mtof(n), t, 0.004, 0.45, 0.05, 3200); rVoice('sine', mtof(n + 12), t, 0.004, 0.25, 0.015, 5000); }
  if (s === 0 || s === 7 || s === 10) rVoice('sine', mtof(root - 12), t, 0.01, R_STEP * (s === 0 ? 6 : 3), 0.13, 400, raceG);
  if (s === 0 || s === 8) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18); g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g).connect(raceG); o.start(t); o.stop(t + 0.25); }
  if (s === 4 || s === 12) { const sn = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); sn.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.8; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); sn.connect(f).connect(g).connect(raceG); sn.start(t, Math.random()); sn.stop(t + 0.2); }
  if (s % 2 === 1) { const h = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); h.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 8000; g.gain.setValueAtTime(s % 4 === 3 ? 0.025 : 0.012, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); h.connect(f).connect(g).connect(raceG); h.start(t, Math.random()); h.stop(t + 0.06); }
}
/** Race music on/off (slow fade). Needs startAudio() first. */
export function setRaceMusic(on) {
  if (!ac || on === raceOn) return;
  raceOn = on;
  if (!raceG) raceInit();
  const t = ac.currentTime;
  raceG.gain.cancelScheduledValues(t); raceG.gain.setTargetAtTime(on ? 0.5 : 0, t, on ? 1.2 : 0.5);
  if (on) {
    clearTimeout(raceTimer); rNext = t + 0.05; rStep = 0;
    const tick = () => { if (!raceOn) return; while (rNext < ac.currentTime + 0.2) { raceStep(rStep++, rNext); rNext += R_STEP; } raceTimer = setTimeout(tick, 40); };
    tick();
  } else { clearTimeout(raceTimer); raceTimer = null; }
}
export const raceMusicPlaying = () => raceOn;
// (preview 39, idea 12) RAIN ON THE ROOF: a soft, steady hiss of filtered noise while it rains and the car is on the road (the game switches it with the weather)
let rainOn = false, rainG = null, hissG = null, hissF = null, hissV = -1;
/** (205) tyres on a wet road: a wide hiss that rises with the speed (m/s) */
export function wetTyres(sp) { if (!ac || !hissG) return; const v = Math.min(1, sp / 80); if (Math.abs(v - hissV) < 0.01) return; hissV = v; hissG.gain.setTargetAtTime(v * 0.13, ac.currentTime, 0.12); hissF.frequency.setTargetAtTime(900 + v * 2600, ac.currentTime, 0.12); }
/** (205) thunder; near 0..1: a crack right above you, or a long low roll far away */
export function thunder(near = 0.5) {
  if (!ac || muted) return; const t = ac.currentTime + 0.01, len = 3.2 + (1 - near) * 2.2;
  const s = ac.createBufferSource(), lp = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = 0.5; lp.type = 'lowpass'; lp.Q.value = 0.8;
  lp.frequency.setValueAtTime(240 + near * 900, t); lp.frequency.exponentialRampToValueAtTime(70, t + len);
  g.gain.setValueAtTime(0.0001, t); let at = t; const top = 0.55 + near * 0.5; g.gain.exponentialRampToValueAtTime(top, t + 0.05 + (1 - near) * 0.35);
  for (let k = 1; k < 6; k++) { at = t + len * k / 6; g.gain.linearRampToValueAtTime(Math.max(0.0005, top * (1 - k / 6) * (0.45 + Math.random() * 0.75)), at); }   // it rolls: louder and softer again
  g.gain.exponentialRampToValueAtTime(0.0004, t + len); s.connect(lp).connect(g).connect(master); s.start(t, Math.random() * 1.2); s.stop(t + len + 0.05); s.onended = () => { g.disconnect(); };
  if (near > 0.55) for (let i = 0; i < 5; i++) burst(t + Math.random() * 0.16, 900 + Math.random() * 2600, 0.8, 0.22 * near, 0.09);
}
export function setRain(on) {
  if (!ac || on === rainOn) return;
  rainOn = on;
  if (!rainG && on) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    rainG = ac.createGain(); rainG.gain.value = 0; s.connect(hp); hp.connect(lp); lp.connect(rainG); rainG.connect(master);
    const low = ac.createBiquadFilter(); low.type = 'bandpass'; low.frequency.value = 420; low.Q.value = 0.4; const lg = ac.createGain(); lg.gain.value = 1.5; s.connect(low); low.connect(lg); lg.connect(rainG);   // (205) the body of heavy rain, not only its hiss
    hissF = ac.createBiquadFilter(); hissF.type = 'bandpass'; hissF.Q.value = 0.5; hissF.frequency.value = 900; hissG = ac.createGain(); hissG.gain.value = 0; s.connect(hissF); hissF.connect(hissG); hissG.connect(master); s.start(0, Math.random() * 1.5);
  }
  if (rainG) { const t = ac.currentTime; rainG.gain.cancelScheduledValues(t); rainG.gain.setTargetAtTime(on ? 0.06 : 0, t, on ? 0.8 : 0.4); }
}
export const rainPlaying = () => rainOn;

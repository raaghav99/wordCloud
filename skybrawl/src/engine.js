'use strict';
/* ===== Sky Brawl · utils, audio, input ===== */
const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sgn = v => v < 0 ? -1 : 1;
const qs = new URLSearchParams(location.search);
let seed = (+qs.get('seed') || (Date.now() & 0xffffff)) >>> 0;
function rng() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const rr = (a, b) => a + rng() * (b - a);
const vr = (a, b) => a + Math.random() * (b - a);   // visual-only randomness
const $ = id => document.getElementById(id);
const COARSE = matchMedia('(pointer:coarse)').matches;

/* ---------- audio: small synth, no files ---------- */
const A = {
  ctx: null, master: null, muted: localStorage.getItem('sb_mute') === '1', music: null, step: 0, next: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    this.ctx = new C(); this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(this.ctx.destination);
    const n = this.ctx.sampleRate * 1; this.nb = this.ctx.createBuffer(1, n, this.ctx.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.startMusic();
  },
  setMute(m) { this.muted = m; localStorage.setItem('sb_mute', m ? '1' : '0'); if (this.master) this.master.gain.value = m ? 0 : 0.8; },
  tone(f0, f1, dur, type = 'sine', vol = .2, delay = 0, dest) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.master); o.start(t); o.stop(t + dur + .02);
  },
  noise(dur, vol, f0, f1, q = 1, type = 'bandpass', delay = 0, dest) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.nb; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest || this.master); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  },
  swing(h) { this.noise(h ? .2 : .12, h ? .32 : .22, h ? 700 : 1400, h ? 3000 : 5000, 1.2); },
  hit(p) { this.tone(190 + 40 * Math.random(), 45, .16 + p * .14, 'sine', .6); this.noise(.07 + p * .1, .55, 2600, 300, .8, 'lowpass'); this.tone(900 + 600 * p, 300, .05, 'square', .09); if (p > .5) this.tone(80, 30, .4, 'sine', .7); },
  special() { this.tone(110, 400, .5, 'sawtooth', .22); this.tone(660, 1320, .3, 'triangle', .14); this.noise(.5, .3, 400, 4000, 1); },
  jump() { this.tone(300, 620, .13, 'triangle', .14); },
  djump() { this.tone(420, 900, .15, 'triangle', .15); this.noise(.1, .1, 4000, 8000, 1); },
  land() { this.noise(.08, .18, 500, 150, .9, 'lowpass'); },
  dodge() { this.noise(.18, .2, 600, 2600, 1.5); },
  ko() { this.tone(220, 40, .8, 'sawtooth', .22); this.noise(.9, .6, 1600, 60, .6, 'lowpass'); this.tone(80, 30, 1, 'sine', .6); },
  ui() { this.tone(520, 780, .08, 'triangle', .14); },
  count(go) { this.tone(go ? 880 : 520, go ? 880 : 520, go ? .4 : .14, 'square', .1); },
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, .4, 'triangle', .16, i * .12)); },
  startMusic() {
    this.next = this.ctx.currentTime + .1; this.step = 0;
    this.mg = this.ctx.createGain(); this.mg.gain.value = .16; this.mg.connect(this.master);
    setInterval(() => this.sched(), 60);
  },
  sched() {
    const c = this.ctx; if (!c || !this.musicOn) { if (c) this.next = Math.max(this.next, c.currentTime); return; }
    const spb = 60 / 118 / 4;   // 16th
    while (this.next < c.currentTime + .25) {
      const s = this.step, t = this.next - c.currentTime, bar = (s >> 4) & 3, st = s & 15;
      const root = [110, 98, 87.31, 98][bar];
      if (st % 4 === 0) { this.tone(130, 45, .16, 'sine', .5, t, this.mg); }
      if (st % 4 === 2) this.noise(.04, .12, 7000, 9000, 1, 'highpass', t, this.mg);
      if (st === 4 || st === 12) this.noise(.12, .22, 1800, 900, .8, 'bandpass', t, this.mg);
      if (st % 2 === 0) this.tone(root * (st % 8 === 6 ? 1.5 : 1), root * .98, spb * 1.8, 'triangle', .3, t, this.mg);
      if (st === 0) [1, 1.25, 1.5].forEach(m => this.tone(root * 2 * m, root * 2 * m, spb * 14, 'sine', .07, t, this.mg));
      const arp = [0, 2, 4, 7, 4, 2][(s >> 1) % 6]; if (st % 2 === 1) this.tone(root * 4 * Math.pow(2, [0, 2, 4, 7, 9][arp % 5] / 12 + (arp > 4 ? 1 : 0)), root * 4, .11, 'square', .035, t, this.mg);
      this.next += spb; this.step++;
    }
  }
};

/* ---------- input ---------- */
const keys = Object.create(null), pressed = Object.create(null);
const KEYMAPS = [
  { l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', jump: 'Space', atk: 'KeyJ', heavy: 'KeyK', dodge: 'KeyL', special: 'KeyI' },
  { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown', jump: 'Enter', atk: 'Comma', heavy: 'Period', dodge: 'Slash', special: 'ShiftRight' }];
addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Slash') e.preventDefault();
  if (!e.repeat) pressed[e.code] = true; keys[e.code] = true; A.init();
  if (e.code === 'Escape' || e.code === 'KeyP') UI.togglePause();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (G.mode === 'fight') UI.pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'fight') UI.pause(); });

const touchIn = { x: 0, y: 0, jump: false, q: { jump: false, atk: false, heavy: false, dodge: false, special: false } };
const padPrev = [{}, {}, {}, {}];
function pollPad(i) {
  const gp = (navigator.getGamepads ? navigator.getGamepads() : [])[i]; if (!gp) return null;
  const b = k => gp.buttons[k] && gp.buttons[k].pressed, ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  let x = Math.abs(ax) > .22 ? ax : 0, y = Math.abs(ay) > .3 ? ay : 0;
  if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1;
  const cur = { jump: b(0) || b(4), atk: b(2), heavy: b(3), special: b(1), dodge: b(5) || b(6) || b(7) };
  const pp = padPrev[i], out = { x, y, jump: cur.jump, e: {} };
  for (const k in cur) out.e[k] = cur[k] && !pp[k]; padPrev[i] = cur; return out;
}

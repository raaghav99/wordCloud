// Tiny WebAudio synth (no audio files, so nothing to license). Browsers need a user gesture first: unlock() is called from taps/keys.
let ctx = null, muted = false;
try { muted = localStorage.getItem('crumble:mute') === '1'; } catch { }
export const isMuted = () => muted;
export function setMuted(m) { muted = !!m; try { localStorage.setItem('crumble:mute', m ? '1' : '0'); } catch { } }
export function unlock() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); } if (ctx.state === 'suspended') ctx.resume(); }
function tone(f0, f1, dur, type = 'sine', vol = 0.15, delay = 0) {
  if (!ctx || muted) return; const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.12, hp = 600) {
  if (!ctx || muted) return; const n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
  s.connect(f).connect(g).connect(ctx.destination); s.start();
}
export const sfx = {
  step: () => tone(260, 200, 0.06, 'triangle', 0.07),
  crumble: () => noise(0.18, 0.06, 900),
  shove: () => { tone(140, 50, 0.18, 'square', 0.16); noise(0.1, 0.1, 300); },
  dash: () => { tone(300, 900, 0.14, 'sawtooth', 0.07); noise(0.12, 0.07, 1800); },
  fall: () => tone(520, 90, 0.5, 'sine', 0.14),
  beep: hi => tone(hi ? 880 : 520, hi ? 880 : 520, 0.14, 'square', 0.08),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.14, i * 0.12)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, f * 0.98, 0.25, 'triangle', 0.12, i * 0.14)),
};

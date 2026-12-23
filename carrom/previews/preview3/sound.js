// Recorded sounds (CREDITS.txt). If a file is missing or the browser has no sound, the game simply stays quiet.
const FILES = { coin: 4, strike: 3, wall: 3, pocket: 3, tap: 1, win: 1, turn: 1 };
let ctx = null, out = null, muted = false; const bufs = {}, last = {}; export const played = {};
export function initSound() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  out = ctx.createGain(); out.gain.value = muted ? 0 : 0.9; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 6; out.connect(lim); lim.connect(ctx.destination);
  for (const [n, k] of Object.entries(FILES)) for (let i = 1; i <= k; i++) fetch(`snd/${n}${i}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => ctx.decodeAudioData(b)).then(b => { (bufs[n] ||= []).push(b); }).catch(() => {});
}
export function setMute(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.9; }
/** strength 0..1, x = place on the board in cm (heard left or right) */
export function play(name, strength = 1, x = 0) {
  played[name] = (played[name] || 0) + 1; const now = performance.now(); if (!ctx || muted || !bufs[name] || strength < 0.02 || now - (last[name] || 0) < 22) return; last[name] = now;
  const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner?.(); s.buffer = bufs[name][Math.random() * bufs[name].length | 0]; s.playbackRate.value = 0.96 + Math.random() * 0.08; g.gain.value = Math.pow(strength, 1.3);
  s.connect(g); if (p) { p.pan.value = Math.max(-0.6, Math.min(0.6, x / 60)); g.connect(p); p.connect(out); } else g.connect(out); s.start();
}

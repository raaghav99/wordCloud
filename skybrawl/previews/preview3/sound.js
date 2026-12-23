// Recorded and arcade sounds (CREDITS.txt). A missing file or a browser without sound only means silence.
const FILES = { swing: 2, hit: 4, big: 2, bolt: 2, bigbolt: 1, orb: 2, skull: 2, slam: 1, dash: 1, vanish: 1, storm: 1, summon: 1, boom: 2, burst: 2, wall: 2, jump: 2, land: 1, bump: 1, take: 1, apple: 1, fall: 2, ready: 1, count: 1, go: 1, win: 1, lose: 1, tap: 1, no: 1, back: 1, metal: 3, punch: 3, heavy: 3, arrow: 1, sig: 2, full: 1, ice: 1 };
let ctx = null, out = null, muted = false; const bufs = {}, last = {}; export const played = {};
export function initSound() { if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8; const l = ctx.createDynamicsCompressor(); l.threshold.value = -12; l.ratio.value = 8; out.connect(l); l.connect(ctx.destination); for (const [n, k] of Object.entries(FILES)) for (let i = 1; i <= k; i++) fetch(`snd/${n}${i}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => ctx.decodeAudioData(b)).then(b => { (bufs[n] ||= []).push(b); }).catch(() => {}); }
export function setMute(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.8; }
/** v = loudness 0..1, dx = metres right of the player (heard on that side, quieter when far) */
export function play(n, v = 1, dx = 0, far = 0, rate = 1) { played[n] = (played[n] || 0) + 1; const now = performance.now(); if (!ctx || muted || !bufs[n] || now - (last[n] || 0) < 35) return; const g0 = v * Math.max(0, 1 - far / 60); if (g0 < 0.03) return; last[n] = now; const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner?.(); s.buffer = bufs[n][Math.random() * bufs[n].length | 0]; s.playbackRate.value = rate * (0.95 + Math.random() * 0.1); g.gain.value = g0; s.connect(g); if (p) { p.pan.value = Math.max(-0.7, Math.min(0.7, dx / 16)); g.connect(p); p.connect(out); } else g.connect(out); s.start(); }
/** a deep thud under strong blows, made here */
export function thump(v = 1, hz = 95) { if (!ctx || muted) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(hz * 1.6, t); o.frequency.exponentialRampToValueAtTime(hz * 0.4, t + 0.18); g.gain.setValueAtTime(0.7 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.26); }
// music: one piece at a time, streamed, softer than the blows
let song = null, name = '', want = true, armed = false; const LOUD = 0.34;
export function music(n) { name = n; if (!want || !armed || (song && song.dataset.n === n)) { if (song && song.dataset.n === n && want && armed) song.play().catch(() => {}); return; } song?.pause(); song = new Audio(`snd/${n}.mp3`); song.dataset.n = n; song.loop = true; song.volume = LOUD; song.play().catch(() => {}); }
export function musicOn(v) { want = v; if (!v) song?.pause(); else if (name) music(name); }
export function armMusic() { if (!armed) { armed = true; if (name) music(name); } }
/** a little faster when somebody is on the last life */
export function hurry(v) { if (song) song.playbackRate = v ? 1.07 : 1; }
export function duck(v) { if (song) song.volume = LOUD * v; }
export function hush(v) { if (!song) return; if (v) song.pause(); else if (want && armed) song.play().catch(() => {}); }

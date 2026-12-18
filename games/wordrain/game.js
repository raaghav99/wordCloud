const SHORT = 'CAT DOG SUN MOON STAR TREE FISH BIRD CAKE RAIN WIND SNOW FIRE LAKE ROCK SAND WAVE LEAF BOOK DOOR HAND MILK GOLD JUMP KING LION BEAR FROG DUCK PLUM CORN RICE SOUP BELL DRUM KITE CLOUD STORM RIVER HOUSE MOUSE PLANT SMILE TIGER BREAD CLOCK'.split(' ');
const LONG = 'ADVENTURE MOUNTAIN ELEPHANT KEYBOARD BUTTERFLY CHOCOLATE UNIVERSE TREASURE LIGHTNING DINOSAUR UMBRELLA PLATFORM RAINBOW SANDWICH TELESCOPE VOLCANO WATERFALL FIREWORKS GALAXY NOTEBOOK ORCHESTRA PINEAPPLE QUESTION SKELETON TORNADO LANTERN MAGNIFY HORIZON'.split(' ');
const S = { w: [], lock: null, score: 0, lives: 5, t: 0, nx: 1, mode: 'short', over: false, fx: [], combo: 0, typed: 0, wrong: 0 };
function startGame(m) { S.mode = m; S.w = []; S.lock = null; S.score = 0; S.lives = 5; S.t = 0; S.nx = 0.5; S.over = false; S.fx = []; S.combo = 0; S.typed = 0; S.wrong = 0; }
function spawn() { const list = S.mode === 'long' ? LONG : SHORT, used = new Set(S.w.map(w => w.s[0])); let s, tries = 0; do { s = list[Math.floor(G.rnd() * list.length)]; tries++; } while ((used.has(s[0]) || S.w.some(w => w.s === s)) && tries < 40); const x = 80 + G.rnd() * (W - 240); S.w.push({ s, x, y: -10, i: 0, sp: (S.mode === 'long' ? 16 : 24) + Math.min(40, S.t * 0.5) + G.rnd() * 10 }); }
function key(ch) { if (S.over || !/^[A-Z]$/.test(ch)) return false; S.typed++; if (S.lock && S.lock.i < S.lock.s.length && S.lock.s[S.lock.i] === ch) { S.lock.i++; beep(500 + S.lock.i * 40, 0.04, 'square', 0.07); if (S.lock.i >= S.lock.s.length) { S.score += S.lock.s.length * 10 + S.combo * 2; S.combo++; S.fx.push({ x: S.lock.x, y: S.lock.y, t: 0, txt: '+' + S.lock.s.length * 10 }); S.w = S.w.filter(w => w !== S.lock); S.lock = null; beep(900, 0.1, 'triangle', 0.12); } return true; }
  if (!S.lock) { const c = S.w.filter(w => w.s[0] === ch).sort((a, b) => b.y - a.y)[0]; if (c) { S.lock = c; c.i = 1; if (c.s.length === 1) key(''); beep(520, 0.04, 'square', 0.07); return true; } }
  S.combo = 0; S.wrong++; beep(130, 0.06, 'sawtooth', 0.08); return false; }
window.__game_def = {
  start: startGame, get S() { return S; }, key,
  update(dt) { S.t += dt; S.fx.forEach(f => f.t += dt); S.fx = S.fx.filter(f => f.t < 0.7); if (S.over) return; S.nx -= dt; if (S.nx <= 0) { spawn(); S.nx = Math.max(0.9, 2.6 - S.t * 0.025) * (S.mode === 'long' ? 1.4 : 1); }
    for (const w of S.w) { w.y += w.sp * dt; if (w.y > H - 120) { w.dead = true; S.lives--; S.combo = 0; if (S.lock === w) S.lock = null; beep(110, 0.3, 'sawtooth', 0.16, -30); } } S.w = S.w.filter(w => !w.dead);
    if (S.lives <= 0) { S.over = true; const b = G.best(S.mode, S.score); setTimeout(() => G.end('The storm won', `<p>Score <b>${S.score}</b></p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`), 600); } },
  onKey(c) { const m = /^Key([A-Z])$/.exec(c); if (m) key(m[1]); },
  onPointer(t, x, y) { if (t !== 'down') return; for (const k of KB()) if (x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h) key(k.c); },
  draw(g) { g.fillStyle = '#101a2e'; g.fillRect(0, 0, W, H); g.fillStyle = '#1b2d4d'; g.fillRect(0, H - 118, W, 118);
    for (const w of S.w) { g.font = '800 30px ui-monospace,monospace'; g.textAlign = 'left'; const tw = g.measureText(w.s).width; g.fillStyle = w === S.lock ? '#ffd23f33' : '#ffffff14'; g.beginPath(); g.roundRect(w.x - 8, w.y - 30, tw + 16, 42, 10); g.fill(); g.fillStyle = '#6dff8a'; g.fillText(w.s.slice(0, w.i), w.x, w.y); const dw = g.measureText(w.s.slice(0, w.i)).width; g.fillStyle = '#fff'; g.fillText(w.s.slice(w.i), w.x + dw, w.y); }
    for (const f of S.fx) { g.globalAlpha = 1 - f.t / 0.7; g.fillStyle = '#ffd23f'; g.font = '900 28px system-ui'; g.textAlign = 'left'; g.fillText(f.txt, f.x, f.y - f.t * 50); g.globalAlpha = 1; }
    for (const k of KB()) { g.fillStyle = '#34415a'; g.beginPath(); g.roundRect(k.x, k.y, k.w, k.h, 5); g.fill(); g.fillStyle = '#fff'; g.font = '700 14px system-ui'; g.textAlign = 'center'; g.fillText(k.c, k.x + k.w / 2, k.y + 19); }
    g.fillStyle = '#fff'; g.font = '800 22px system-ui'; g.textAlign = 'left'; g.fillText('Score ' + S.score, 24, 36); g.textAlign = 'center'; g.fillText(S.combo > 1 ? 'Combo x' + S.combo : '', W / 2, 36); g.textAlign = 'right'; g.fillText('♥'.repeat(S.lives), W - 90, 36); },
  menu() { },
};
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
function KB() { const out = []; ROWS.forEach((r, ri) => [...r].forEach((c, i) => out.push({ c, x: W / 2 - r.length * 21 + i * 42 + 2, y: H - 112 + ri * 34, w: 38, h: 30 }))); return out; }

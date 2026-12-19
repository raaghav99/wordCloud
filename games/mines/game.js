const CFG = { easy: [9, 9, 10], med: [12, 12, 24], hard: [16, 12, 38] };
const S = { w: 9, h: 9, m: 10, cells: [], placed: false, time: 0, run: false, over: false, flagMode: false, down: null, lost: -1, mode: 'easy', flags: 0 };
let CS = 40; const  OX = () => W / 2 - S.w * CS / 2, OY = 56;
function startGame(m) { const c = CFG[m]; S.mode = m; S.w = c[0]; S.h = c[1]; S.m = c[2]; CS = Math.min(52, Math.floor(480 / S.h), Math.floor(820 / S.w)); S.cells = Array.from({ length: S.w * S.h }, () => ({ mine: false, open: false, flag: false, n: 0 })); S.placed = false; S.time = 0; S.run = false; S.over = false; S.lost = -1; S.flags = 0; S.flagMode = false; S.down = null; }
const nb = i => { const x = i % S.w, y = (i / S.w) | 0, o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < S.w && b < S.h) o.push(b * S.w + a); } return o; };
function place(safe) { const ban = new Set([safe, ...nb(safe)]); let k = 0; while (k < S.m) { const i = Math.floor(G.rnd() * S.cells.length); if (ban.has(i) || S.cells[i].mine) continue; S.cells[i].mine = true; k++; } S.cells.forEach((c, i) => { c.n = nb(i).filter(j => S.cells[j].mine).length; }); S.placed = true; }
function reveal(i) { const c = S.cells[i]; if (S.over || c.flag) return; if (!S.placed) { place(i); S.run = true; }
  if (c.open) { if (c.n && nb(i).filter(j => S.cells[j].flag).length === c.n) nb(i).forEach(j => { if (!S.cells[j].open && !S.cells[j].flag) open(j); }); return; } open(i); check(); }
function open(i) { const st = [i]; while (st.length) { const j = st.pop(), c = S.cells[j]; if (c.open || c.flag) continue; c.open = true; if (c.mine) { lose(j); return; } if (!c.n) nb(j).forEach(k => st.push(k)); } }
function flag(i) { const c = S.cells[i]; if (S.over || c.open) return; c.flag = !c.flag; S.flags += c.flag ? 1 : -1; beep(500, 0.04, 'square', 0.07); }
function check() { if (S.over) return; if (S.cells.every(c => c.mine || c.open)) { S.over = true; S.run = false; beep(880, 0.3, 'triangle', 0.15); const b = G.best(S.mode, -Math.round(S.time * 10)); setTimeout(() => G.end('Cleared!', `<p>Time <b>${S.time.toFixed(1)}</b> s</p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + (-b.best / 10).toFixed(1) + ' s'}</p>`), 700); } }
function lose(j) { S.over = true; S.run = false; S.lost = j; S.cells.forEach(c => { if (c.mine) c.open = true; }); beep(90, 0.5, 'sawtooth', 0.2, -40); setTimeout(() => G.end('BOOM!', `<p>You hit a mine after ${S.time.toFixed(1)} s</p><p class="rec">${G.rec(false)}</p>`), 1100); }
const cellAt = (x, y) => { const cx = Math.floor((x - OX()) / CS), cy = Math.floor((y - OY) / CS); return cx >= 0 && cy >= 0 && cx < S.w && cy < S.h ? cy * S.w + cx : -1; };
const BTN = { x: W - 120, y: H - 70, w: 100, h: 50 };
window.__game_def = {
  start: startGame, get S() { return S; }, reveal, flag, place,
  update(dt) { if (S.run) S.time += dt; if (S.down && !S.down.done && S.time >= 0 && performance.now() - S.down.t > 420) { S.down.done = true; if (S.down.i >= 0) flag(S.down.i); } },
  onKey(c) { if (c === 'KeyF') S.flagMode = !S.flagMode; },
  onPointer(t, x, y) { if (t === 'down') { if (x >= BTN.x && x <= BTN.x + BTN.w && y >= BTN.y && y <= BTN.y + BTN.h) { S.flagMode = !S.flagMode; S.down = null; return; } S.down = { i: cellAt(x, y), t: performance.now(), done: false }; }
    else if (t === 'up' && S.down) { const d = S.down; S.down = null; if (d.done || d.i < 0) return; if (S.flagMode) flag(d.i); else reveal(d.i); } },
  draw(g) { g.fillStyle = '#1b2430'; g.fillRect(0, 0, W, H); if (!S.cells.length) return; const ox = OX();
    const COLS = ['', '#4dd2ff', '#6dff8a', '#ff6b6b', '#b18cff', '#ffa94d', '#4dffd2', '#fff', '#aaa'];
    S.cells.forEach((c, i) => { const x = ox + (i % S.w) * CS, y = OY + ((i / S.w) | 0) * CS; g.fillStyle = c.open ? (c.mine ? (i === S.lost ? '#ff3b3b' : '#6a2b2b') : '#2c3a4c') : '#4a6a8f'; g.beginPath(); g.roundRect(x + 1, y + 1, CS - 2, CS - 2, 6); g.fill();
      if (c.open && c.mine) { g.fillStyle = '#111'; g.beginPath(); g.arc(x + CS / 2, y + CS / 2, 9, 0, 7); g.fill(); } else if (c.open && c.n) { g.fillStyle = COLS[c.n]; g.font = '900 24px system-ui'; g.textAlign = 'center'; g.fillText(c.n, x + CS / 2, y + CS / 2 + 8); } else if (c.flag) { g.fillStyle = '#ff4d4d'; g.beginPath(); g.moveTo(x + 14, y + 10); g.lineTo(x + 30, y + 17); g.lineTo(x + 14, y + 24); g.fill(); g.fillStyle = '#fff'; g.fillRect(x + 13, y + 10, 3, 22); } });
    g.fillStyle = '#fff'; g.font = '800 22px system-ui'; g.textAlign = 'left'; g.fillText('💣 ' + (S.m - S.flags), 30, 38); g.textAlign = 'right'; g.fillText(S.time.toFixed(1) + ' s', W - 150, 38);
    g.fillStyle = S.flagMode ? '#ff4d4d' : '#33465c'; g.beginPath(); g.roundRect(BTN.x, BTN.y, BTN.w, BTN.h, 12); g.fill(); g.fillStyle = '#fff'; g.font = '800 18px system-ui'; g.textAlign = 'center'; g.fillText(S.flagMode ? '🚩 ON' : '🚩 flag', BTN.x + BTN.w / 2, BTN.y + 31); },
  menu() { },
};

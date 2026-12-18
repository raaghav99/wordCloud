const S = { pos: 0, vel: 0, sc: [0, 0], mode: 'easy', over: false, pause: 0, msg: '', last: [-1, -1], bt: 0, tapT: [0, 0], t: 0, rate: 0 };
function startGame(m) { S.mode = m; S.sc = [0, 0]; S.over = false; S.last = [-1, -1]; round(); }
function round() { S.pos = 0; S.vel = 0; S.pause = 1.2; S.msg = 'Get ready…'; S.bt = 0; S.tapT = [0, 0]; }
function pull(p) { if (S.over || S.pause > 0) return; S.vel += (p === 0 ? -1 : 1) * 38; S.tapT[p] = 0.12; beep(p ? 300 : 360, 0.03, 'square', 0.05); }
function key(p, k) { if (S.last[p] === k) return false; S.last[p] = k; pull(p); return true; }
function score(w) { S.sc[w]++; S.msg = (w === 0 ? (S.mode === '2p' ? 'Player 1' : 'You') : (S.mode === '2p' ? 'Player 2' : 'Bot')) + ' wins the round!'; beep(w ? 300 : 700, 0.25, 'triangle', 0.14); if (S.sc[w] >= 2) { S.over = true; setTimeout(() => { const two = S.mode === '2p'; G.end(two ? 'Player ' + (w + 1) + ' wins!' : w === 0 ? 'You win!' : 'Bot wins', `<p>${S.sc[0]} – ${S.sc[1]}</p><p class="rec">${G.rec(two || w === 0)}</p>`); }, 900); } else { S.pause = 1.8; S.rd = true; } }
window.__game_def = {
  start: startGame, get S() { return S; }, pull, key, score,
  update(dt) { S.t += dt; S.tapT = S.tapT.map(v => Math.max(0, v - dt)); if (S.over) return; if (S.pause > 0) { S.pause -= dt; if (S.pause <= 0 && S.rd) { S.rd = false; round(); S.pause = 0.01; } return; }
    if (S.mode !== '2p') { S.bt -= dt; const rate = S.mode === 'hard' ? 7.5 : 5; if (S.bt <= 0) { S.bt = (1 / rate) * (0.8 + Math.random() * 0.4); pull(1); } }
    S.vel *= Math.pow(0.25, dt); S.pos += S.vel * dt; if (S.pos <= -100) { S.pos = -100; score(0); } else if (S.pos >= 100) { S.pos = 100; score(1); } },
  onKey(c) { const m = { KeyA: [0, 'a'], KeyS: [0, 's'], KeyK: [1, 'k'], KeyL: [1, 'l'] }[c]; if (!m) return; if (S.mode !== '2p' && m[0] === 1) { key(0, m[1]); return; } key(m[0], m[1]); },
  onPointer(t, x) { if (t !== 'down') return; pull(S.mode === '2p' ? (x < W / 2 ? 0 : 1) : 0); },
  draw(g) { g.fillStyle = '#2a2118'; g.fillRect(0, 0, W, H); const cx = W / 2, y = 300, px = cx + S.pos * 3.4;
    g.fillStyle = '#ff6b8a22'; g.fillRect(0, 0, cx - 340, H); g.fillStyle = '#4dd2ff22'; g.fillRect(cx + 340, 0, cx - 340, H); g.strokeStyle = '#fff6'; g.lineWidth = 3; g.setLineDash([8, 8]); g.beginPath(); g.moveTo(cx - 340, 100); g.lineTo(cx - 340, H - 60); g.moveTo(cx + 340, 100); g.lineTo(cx + 340, H - 60); g.moveTo(cx, 100); g.lineTo(cx, H - 60); g.stroke(); g.setLineDash([]);
    g.strokeStyle = '#c8a46a'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(80, y); g.lineTo(W - 80, y); g.stroke(); g.fillStyle = '#e63946'; g.beginPath(); g.moveTo(px, y - 8); g.lineTo(px, y - 70); g.lineTo(px + 44, y - 50); g.lineTo(px, y - 34); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(px, y, 12, 0, 7); g.fill();
    const lean = [S.tapT[0] > 0 ? 6 : 0, S.tapT[1] > 0 ? 6 : 0]; const fig = (x, c, dir, l) => { g.fillStyle = c; g.beginPath(); g.arc(x, y - 50, 18, 0, 7); g.fill(); g.fillRect(x - 14, y - 32, 28, 40); g.strokeStyle = c; g.lineWidth = 8; g.beginPath(); g.moveTo(x, y - 20); g.lineTo(x + dir * (30 - l), y - 4); g.stroke(); }; fig(cx - 300 + S.pos * 1.2, '#ff6b8a', 1, lean[0]); fig(cx + 300 + S.pos * 1.2, '#4dd2ff', -1, lean[1]);
    g.fillStyle = '#fff'; g.font = '900 48px system-ui'; g.textAlign = 'center'; g.fillText(`${S.sc[0]}  –  ${S.sc[1]}`, cx, 70); if (S.pause > 0 || S.rd) { g.fillStyle = '#ffd23f'; g.font = '900 34px system-ui'; g.fillText(S.msg, cx, H - 90); } g.fillStyle = '#fff9'; g.font = '700 16px system-ui'; g.fillText(S.mode === '2p' ? 'P1: A,S alternately · P2: K,L alternately' : 'Alternate A and S (or tap) as fast as you can!', cx, H - 24); },
  menu() { },
};

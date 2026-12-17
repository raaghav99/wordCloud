const LANES = 4, LW = 110, OX = (W - LANES * LW) / 2, HIT_Y = H - 90, FALL = 1.5, COLS = ['#ff4d6d', '#ffd23f', '#6bf178', '#2ec4ff'], LEN = 44;
const KEYMAP = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
const S = { notes: [], t: 0, bpm: 120, score: 0, combo: 0, maxCombo: 0, perfect: 0, good: 0, miss: 0, total: 0, fx: [], flash: [0, 0, 0, 0], lastBeat: -1, over: false, level: 'easy', fb: '' };
function makeChart(level, rnd) { const beat = 60 / S.bpm, notes = []; const dens = level === 'hard' ? 0.8 : 0.5; let lane = 1; for (let b = 4; b * beat < LEN; b += 0.5) { const strong = Math.abs(b % 1) < 1e-6; if (!strong && level === 'easy') continue; if (rnd() > (strong ? dens + 0.3 : dens * 0.55)) continue; lane = rnd() < 0.5 ? (lane + (rnd() < 0.5 ? 1 : 3)) % LANES : Math.floor(rnd() * LANES); notes.push({ t: b * beat, lane, hit: false, miss: false }); if (level === 'hard' && strong && rnd() < 0.18) { notes.push({ t: b * beat, lane: (lane + 2) % LANES, hit: false, miss: false }); } } return notes; }
function startGame(m) { S.level = m; S.bpm = m === 'hard' ? 132 : 112; S.notes = makeChart(m, G.rnd); S.t = -2; S.score = S.combo = S.maxCombo = S.perfect = S.good = S.miss = 0; S.total = S.notes.length; S.fx = []; S.lastBeat = -1; S.over = false; S.fb = ''; }
function press(l) { if (S.over) return; S.flash[l] = 1; let best = null; for (const n of S.notes) if (!n.hit && !n.miss && n.lane === l) { const d = Math.abs(n.t - S.t); if (d < 0.17 && (!best || d < Math.abs(best.t - S.t))) best = n; }
  if (!best) { beep(120, 0.05, 'square', 0.05); return; } const d = Math.abs(best.t - S.t); best.hit = true; const perfect = d < 0.075; if (perfect) { S.perfect++; S.score += 100 + S.combo * 2; S.fb = 'PERFECT'; } else { S.good++; S.score += 50 + S.combo; S.fb = 'GOOD'; } S.combo++; S.maxCombo = Math.max(S.maxCombo, S.combo); S.fx.push({ l, t: 0, p: perfect });
  beep([523, 587, 659, 784][l] * (perfect ? 2 : 1), 0.1, 'triangle', 0.14); }
window.__game_def = {
  start: startGame, get S() { return S; }, press,
  update(dt) { const pt = S.t; S.t += dt; const beat = 60 / S.bpm; for (let i = 0; i < 4; i++) S.flash[i] = Math.max(0, S.flash[i] - dt * 6); const bi = Math.floor(S.t / beat); if (bi !== S.lastBeat && S.t >= 0) { S.lastBeat = bi; beep(bi % 4 === 0 ? 70 : 50, 0.09, 'sine', bi % 4 === 0 ? 0.22 : 0.12, -20); if (bi % 2) beep(2600, 0.02, 'square', 0.015); }
    for (const n of S.notes) if (!n.hit && !n.miss && S.t - n.t > 0.17) { n.miss = true; S.miss++; S.combo = 0; S.fb = 'MISS'; }
    for (const f of S.fx) f.t += dt; S.fx = S.fx.filter(f => f.t < 0.4);
    if (!S.over && S.t > LEN + 1.5) { S.over = true; const acc = S.total ? Math.round(100 * (S.perfect + S.good * 0.6) / S.total) : 0; const b = G.best(S.level, S.score); G.end(acc >= 90 ? 'Amazing!' : acc >= 70 ? 'Nice run!' : 'Keep practising', `<p><b>${S.score}</b> points · accuracy ${acc}%</p><p>Perfect ${S.perfect} · Good ${S.good} · Miss ${S.miss} · Max combo ${S.maxCombo}</p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`); } },
  onKey(c) { if (c in KEYMAP) press(KEYMAP[c]); },
  onPointer(t, x) { if (t !== 'down') return; const l = Math.floor((x - OX) / LW); if (l >= 0 && l < LANES) press(l); },
  draw(g) { g.fillStyle = '#0c0720'; g.fillRect(0, 0, W, H); const beat = 60 / S.bpm, pulse = (S.t / beat) % 1;
    for (let l = 0; l < LANES; l++) { g.fillStyle = `rgba(255,255,255,${0.04 + S.flash[l] * 0.18})`; g.fillRect(OX + l * LW, 0, LW - 4, H); g.fillStyle = COLS[l] + '55'; g.fillRect(OX + l * LW, HIT_Y - 4, LW - 4, 8); g.fillStyle = '#fff'; g.font = '800 20px system-ui'; g.textAlign = 'center'; g.fillText('DFJK'[l], OX + l * LW + LW / 2 - 2, HIT_Y + 44); }
    g.strokeStyle = `rgba(255,255,255,${0.2 + (1 - pulse) * 0.25})`; g.lineWidth = 3; g.beginPath(); g.moveTo(OX, HIT_Y); g.lineTo(OX + LANES * LW - 4, HIT_Y); g.stroke();
    for (const n of S.notes) { if (n.hit) continue; const y = HIT_Y - (n.t - S.t) / FALL * (HIT_Y + 20); if (y < -30 || y > H + 30) continue; g.globalAlpha = n.miss ? 0.25 : 1; g.fillStyle = COLS[n.lane]; g.beginPath(); g.roundRect(OX + n.lane * LW + 8, y - 14, LW - 20, 28, 9); g.fill(); g.fillStyle = '#ffffff55'; g.fillRect(OX + n.lane * LW + 14, y - 10, LW - 32, 6); g.globalAlpha = 1; }
    for (const f of S.fx) { g.strokeStyle = COLS[f.l]; g.globalAlpha = 1 - f.t / 0.4; g.lineWidth = 4; g.beginPath(); g.arc(OX + f.l * LW + LW / 2 - 2, HIT_Y, 20 + f.t * 120, 0, 7); g.stroke(); g.globalAlpha = 1; }
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '900 34px system-ui'; g.fillText(S.score, 24, 50); g.font = '700 16px system-ui'; g.fillStyle = '#fff9'; g.fillText('Combo ' + S.combo, 24, 76);
    g.textAlign = 'center'; if (S.fb) { g.fillStyle = S.fb === 'MISS' ? '#ff6b6b' : S.fb === 'PERFECT' ? '#ffd23f' : '#9ff'; g.font = '900 28px system-ui'; g.fillText(S.fb, W / 2 - 2, 200); }
    if (S.t < 0) { g.fillStyle = '#fff'; g.font = '900 60px system-ui'; g.fillText(Math.ceil(-S.t), W / 2, H / 2); }
    g.fillStyle = '#ffffff22'; g.fillRect(OX, 8, LANES * LW - 4, 6); g.fillStyle = '#ffd23f'; g.fillRect(OX, 8, Math.max(0, Math.min(1, S.t / LEN)) * (LANES * LW - 4), 6); },
  menu() { const b = G.getBest('easy'), h = G.getBest('hard'); document.getElementById('bestline').textContent = (b || h) ? `Best: Easy ${b ?? '-'} · Hard ${h ?? '-'}` : ''; },
};

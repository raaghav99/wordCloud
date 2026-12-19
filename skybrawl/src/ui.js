/* ===== Sky Brawl · menus, touch controls, main loop ===== */
const OPT_KEY = 'sb_opts_v1';
const DEF = { char: 0, n: 3, mode: 'solo', lvl: 1, stage: 0, stocks: 3 };
let opts = Object.assign({}, DEF, JSON.parse(localStorage.getItem(OPT_KEY) || '{}'));
if (COARSE) opts.mode = 'solo';
const UI = {
  seg(id, items, key) {
    const el = $(id); el.innerHTML = '';
    items.forEach(([v, label]) => { const b = document.createElement('button'); b.textContent = label; b.className = opts[key] === v ? 'on' : ''; b.onclick = () => { opts[key] = v; save(); [...el.children].forEach(c => c.classList.remove('on')); b.classList.add('on'); A.init(); A.ui(); if (key === 'stage') demoStage(); }; el.appendChild(b); });
  },
  buildMenu() {
    if (!PORT.length) makePortraits();
    const box = $('chars'); box.innerHTML = '';
    CHARS.forEach((c, i) => {
      const d = document.createElement('div'); d.className = 'cc' + (opts.char === i ? ' on' : ''); const cv = document.createElement('canvas'); cv.width = 240; cv.height = 320; d.appendChild(cv);
      const g = cv.getContext('2d'); const sh = g.createRadialGradient(120, 306, 4, 120, 306, 70); sh.addColorStop(0, 'rgba(0,0,0,.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.beginPath(); g.ellipse(120, 306, 70, 12, 0, 0, TAU); g.fill(); if (PORT[i]) g.drawImage(PORT[i], 0, 0);
      d.insertAdjacentHTML('beforeend', `<b>${c.name}</b><i>${c.title}</i><div class="st">${['Power', 'Speed', 'Reach', 'Weight'].map((n, k) => `${n}<s><u style="width:${c.stats[k] * 20}%"></u></s>`).join('')}</div>`);
      d.onclick = () => { opts.char = i; save(); [...box.children].forEach(x => x.classList.remove('on')); d.classList.add('on'); A.init(); A.ui(); };
      box.appendChild(d);
    });
    UI.seg('o-n', [[2, '2'], [3, '3'], [4, '4']], 'n'); UI.seg('o-mode', [['solo', '1 Player'], ['2p', '2 Players']], 'mode');
    UI.seg('o-lvl', LV.map((l, i) => [i, l.n[0] + l.n.slice(1).toLowerCase()]), 'lvl'); UI.seg('o-stage', STAGES.map((s, i) => [i, s.name]), 'stage'); UI.seg('o-stocks', [[1, '1'], [3, '3'], [5, '5']], 'stocks');
    if (COARSE) $('r-mode').classList.add('hide');
    $('keyhelp').innerHTML = COARSE ? 'Left thumb: move · hold <b>up/down</b> while attacking for up/down moves. Right: <b>JUMP</b> (tap twice = double jump), <b>ATTACK</b> (tap 3&times; = combo), <b>HEAVY</b>, <b>DODGE</b>, and <b>SPECIAL</b> when its meter is full.' :
      '<kbd>A</kbd><kbd>D</kbd> move · <kbd>W</kbd>/<kbd>S</kbd> aim up/down (<kbd>S</kbd> drops through platforms) · <kbd>Space</kbd> jump (twice = double jump) · <kbd>J</kbd> attack · <kbd>K</kbd> heavy · <kbd>L</kbd> dodge · <kbd>I</kbd> special (full meter).<br><b>Combos:</b> tap attack up to 3&times; on a hit · heavy-up launches, then jump + attack to juggle · jump/dodge cancel on hit.<br>Player 2: arrows · <kbd>Enter</kbd> jump · <kbd>,</kbd> attack · <kbd>.</kbd> heavy · <kbd>/</kbd> dodge · <kbd>R-Shift</kbd> special. Gamepads work too.';
  },
  begin() {
    A.init(); A.musicOn = true; A.ui(); save();
    $('menu').classList.add('hide'); $('result').classList.add('hide'); $('pause').classList.add('hide'); $('hudbtns').classList.remove('hide'); if (COARSE) $('touch').classList.remove('hide');
    startMatch(Object.assign({}, opts)); cam.init = null; lastCount = 99;
  },
  toMenu() { $('result').classList.add('hide'); $('pause').classList.add('hide'); $('hudbtns').classList.add('hide'); $('touch').classList.add('hide'); $('menu').classList.remove('hide'); demoStage(); },
  pause() { if (G.mode !== 'fight' && G.mode !== 'intro') return; G.prev = G.mode; G.mode = 'paused'; $('pause').classList.remove('hide'); },
  resume() { if (G.mode !== 'paused') return; G.mode = G.prev; $('pause').classList.add('hide'); last = performance.now(); },
  togglePause() { if (G.mode === 'paused') UI.resume(); else UI.pause(); },
  showResult() {
    const fs = G.fighters.slice().sort((a, b) => b.stocks - a.stocks || b.dealt - a.dealt), w = G.winner, me = G.fighters.find(f => f.human === 0);
    const human = G.fighters.some(f => f.human >= 0), won = w && w.human >= 0;
    $('r-title').textContent = !human ? w.ch.name.toUpperCase() + ' WINS' : won ? (G.opts.mode === '2p' ? 'P' + (w.human + 1) + ' WINS!' : 'VICTORY!') : 'DEFEATED';
    $('r-sub').textContent = human && !won ? w.name === 'CPU' ? 'A bot ' + w.ch.name + ' took the crown. Rematch?' : '' : 'Last one standing on the ruins.';
    $('r-stats').style.gridTemplateColumns = `repeat(${fs.length},1fr)`;
    $('r-stats').innerHTML = fs.map((f, i) => `<div class="${f.human === 0 ? 'me' : ''}"><em style="color:${PCOL[f.slot]}">${i + 1}</em><b>${f.name} ${f.ch.name}</b><span>${f.kos} KO · ${f.dealt} dmg</span></div>`).join('');
    setTimeout(() => $('result').classList.remove('hide'), 450); $('hudbtns').classList.add('hide'); $('touch').classList.add('hide');
  }
};
function save() { localStorage.setItem(OPT_KEY, JSON.stringify(opts)); }
function demoStage() { startMatch({ demo: true, char: rngPick(), n: 2, mode: 'solo', lvl: 2, stage: opts.stage, stocks: 99 }); cam.init = null; }
function rngPick() { return Math.floor(Math.random() * 4); }

/* buttons */
$('go').onclick = () => UI.begin();
$('bpause').onclick = () => UI.togglePause(); $('p-res').onclick = () => UI.resume(); $('p-re').onclick = () => { $('pause').classList.add('hide'); UI.begin(); }; $('p-menu').onclick = () => UI.toMenu();
$('r-again').onclick = () => UI.begin(); $('r-menu').onclick = () => UI.toMenu();
const bm = $('bmute'); const setMuteIcon = () => bm.textContent = A.muted ? '🔇' : '🔊'; setMuteIcon(); bm.onclick = () => { A.init(); A.setMute(!A.muted); setMuteIcon(); };
$('bfs').onclick = () => { const d = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else if (d.requestFullscreen) { d.requestFullscreen().then(() => { try { screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } }).catch(() => { }); } };
if (!document.documentElement.requestFullscreen) $('bfs').classList.add('hide');
addEventListener('keydown', e => { if (!$('menu').classList.contains('hide') && (e.code === 'Enter' || e.code === 'Space') && e.target === document.body) { e.preventDefault(); UI.begin(); } });

/* touch controls: floating stick + buttons */
(function () {
  const zone = $('zone'), base = $('stickbase'), knob = $('stickknob'), hint = $('sthint'); let sid = null, ox = 0, oy = 0; const R = 54;
  function mv(e) { let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; } knob.style.left = ox + dx + 'px'; knob.style.top = oy + dy + 'px'; const f = v => { const a = Math.abs(v) / R; return a < .22 ? 0 : Math.sign(v) * Math.min(1, (a - .22) / .6); }; touchIn.x = f(dx); touchIn.y = f(dy); }
  zone.addEventListener('pointerdown', e => { if (sid !== null) return; e.preventDefault(); sid = e.pointerId; try { zone.setPointerCapture(sid); } catch (_) { } ox = e.clientX; oy = e.clientY; base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.classList.remove('hide'); knob.classList.remove('hide'); hint.classList.add('hide'); mv(e); A.init(); });
  zone.addEventListener('pointermove', e => { if (e.pointerId === sid) mv(e); });
  const up = e => { if (e.pointerId !== sid) return; sid = null; touchIn.x = touchIn.y = 0; base.classList.add('hide'); knob.classList.add('hide'); hint.classList.remove('hide'); };
  zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
  document.querySelectorAll('#touch .tb').forEach(b => {
    const k = b.dataset.k; b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) { } b.classList.add('on'); touchIn.q[k] = true; if (k === 'jump') touchIn.jump = true; A.init(); });
    const off = () => { b.classList.remove('on'); if (k === 'jump') touchIn.jump = false; }; b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
  });
  addEventListener('contextmenu', e => e.preventDefault());
})();

/* main loop */
const cv = $('c'), g2 = cv.getContext('2d'); let CW = 0, CH = 0, DPR = 1, last = performance.now(), acc = 0, lastCount = 99; const STEP = 1 / 120;
function resize() { DPR = Math.min(window.devicePixelRatio || 1, 2); CW = innerWidth; CH = innerHeight; cv.width = Math.round(CW * DPR); cv.height = Math.round(CH * DPR); }
addEventListener('resize', resize); resize();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(.05, (now - last) / 1000); last = now;
  const m = G.mode;
  if (m === 'intro' || m === 'fight' || m === 'demo' || m === 'over') {
    if (m === 'intro' || m === 'fight') pollInputs();
    if (G.slowT > 0) { G.slowT -= dt; if (G.slowT <= 0) G.slow = 1; }
    acc += dt * G.slow; let n = 0; while (acc >= STEP && n++ < 20) { worldStep(STEP); acc -= STEP; }
    if (m === 'intro') { G.count -= dt; const c = Math.ceil(G.count - .6); if (c !== lastCount && c > 0 && c <= 3) { lastCount = c; A.count(false); } if (G.count <= .6) { G.mode = 'fight'; A.count(true); for (const f of G.fighters) f.state = 'free'; } }
    else if (m === 'fight' && G.count > 0) G.count -= dt;
  }
  render(g2, CW, CH, G.mode === 'paused' ? 0 : dt, DPR);
}
makePortraits();
if (qs.get('auto')) {
  $('menu').classList.add('hide'); $('hudbtns').classList.remove('hide'); if (COARSE) $('touch').classList.remove('hide');
  startMatch({ char: +qs.get('char') || 0, n: +qs.get('n') || 2, mode: qs.get('mode') || 'solo', lvl: qs.get('lvl') == null ? 1 : +qs.get('lvl'), stage: +qs.get('stage') || 0, stocks: +qs.get('stocks') || 3, allbots: !!qs.get('bots') });
  if (qs.get('skip')) { G.mode = 'fight'; G.count = 0; for (const f of G.fighters) f.state = 'free'; }
} else { UI.buildMenu(); demoStage(); }
A.musicOn = false; document.addEventListener('pointerdown', () => { A.init(); A.musicOn = !A.muted || true; }, { once: false });
window.__sb = { G, A, UI, R3, GL, PORT, CHARS, STAGES, startMatch, worldStep, pollInputs, cam, step(n) { for (let i = 0; i < n; i++) worldStep(STEP); }, keys, pressed };
requestAnimationFrame(frame);

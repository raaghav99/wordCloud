
let hudCache = true, lastIkey = null, lastInfo = '', lastSpd = '', hT = null;
// the live order of the race, as a small list (like a TV timing tower)
// (preview 35, idea 13) gap in seconds to the car just ahead / behind (distance along the track at your speed); also online
function liveBoard() {
  let rows;
  if (mp.on) rows = [{ me: true, name: 'You', color: '#' + PAINTS[mpApi.paint() % PAINTS.length].toString(16).padStart(6, '0'), p: player.prog + (player.finished ? 1e6 : 0) }, ...[...remotes.values()].filter(r => r.racing).map(r => ({ name: r.name, color: '#' + (PAINTS[r.paint] ?? PAINTS[1]).toString(16).padStart(6, '0'), p: r.prog + (r.finished ? 1e6 : 0) }))].sort((a, b) => b.p - a.p);
  else rows = standingsHud();
  return rows.slice(0, 8).map((r, i) => `<div class="${r.me ? 'me' : ''}"><b>${i + 1}</b><i style="background:${r.color}"></i>${r.out ? `<s style="opacity:.55">${mpEsc(r.name)}</s> OUT` : mpEsc(r.name)}</div>`).join('');
}
// SPEEDOMETER DIAL (a rev counter): 0 to 7.5 (x1000 rpm) around 270 degrees, minor ticks, numbers, a blue arc that turns red over 6, a glowing needle.
// Cheap on phones: the fixed parts (disc, ticks, numbers, rings) are drawn ONCE into an off-screen canvas; each update only copies that picture and draws the
// arc and the needle (no blur / shadow effects: the glow is a wider, fainter line under the real one). At most ~30 updates a second, and only when the needle moved.
let gaugeKey = '', gaugeStatic = null, gaugeT = 0, gaugeGrad = null;
const $ring = document.querySelector('#touch .ring');
function drawGauge(rpmK, nitro) {
  if (!$gauge) return;
  const v = Math.max(0, Math.min(7.5, rpmK)), key = Math.round(v * 30) + (nitro ? 'n' : '');
  if (key === gaugeKey) return;
  const now = performance.now(); if (now - gaugeT < 30 && gaugeKey !== '') return; gaugeT = now; gaugeKey = key;
  const c = $gauge.getContext('2d'), S = $gauge.width, R = S * 0.43, ang = val => (-135 + val / 7.5 * 270) * Math.PI / 180, pt = (val, r) => [S / 2 + Math.sin(ang(val)) * r, S / 2 - Math.cos(ang(val)) * r];
  const arc = (x, a0, a1, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'butt'; x.beginPath(); x.arc(S / 2, S / 2, R, ang(a0) - Math.PI / 2, ang(a1) - Math.PI / 2); x.stroke(); };
  if (!gaugeStatic) {
    const o = document.createElement('canvas'); o.width = o.height = S; const x = o.getContext('2d');
    let g = x.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S * 0.5); g.addColorStop(0, 'rgba(6,14,30,.78)'); g.addColorStop(0.8, 'rgba(6,14,30,.5)'); g.addColorStop(1, 'rgba(6,14,30,0)');
    x.fillStyle = g; x.beginPath(); x.arc(S / 2, S / 2, S * 0.5, 0, 6.2832); x.fill();
    arc(x, 0, 7.5, 'rgba(255,255,255,.10)', S * 0.05);                                      // the empty track of the dial
    for (let t = 0; t <= 7.5001; t += 0.25) {                                                // ticks
      const major = Math.abs(t - Math.round(t)) < 0.01, red = t >= 6; x.strokeStyle = red ? '#ff6b6b' : '#a9e4ff'; x.lineWidth = major ? S * 0.012 : S * 0.006; x.globalAlpha = major ? 1 : 0.6;
      const [x0, y0] = pt(t, R + S * (major ? 0.045 : 0.034)), [x1, y1] = pt(t, R - S * (major ? 0.02 : 0)); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
    }
    x.globalAlpha = 1; x.font = `600 ${Math.round(S * 0.07)}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let n = 0; n <= 7; n++) { const [px, py] = pt(n, R - S * 0.085); x.fillStyle = n >= 6 ? '#ff6b6b' : '#a9e4ff'; x.fillText(String(n), px, py); }
    x.strokeStyle = 'rgba(150,215,255,.28)'; x.lineWidth = S * 0.007; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(S / 2, S / 2, S * 0.285, (k * 90 + 14) * Math.PI / 180, (k * 90 + 70) * Math.PI / 180); x.stroke(); }
    x.strokeStyle = 'rgba(150,215,255,.16)'; x.lineWidth = S * 0.004; x.beginPath(); x.arc(S / 2, S / 2, S * 0.325, 0, 6.2832); x.stroke();
    gaugeStatic = o; gaugeGrad = c.createLinearGradient(S * 0.15, S * 0.8, S * 0.5, S * 0.15); gaugeGrad.addColorStop(0, '#2c6bff'); gaugeGrad.addColorStop(1, '#5fd4ff');
  }
  c.clearRect(0, 0, S, S); c.drawImage(gaugeStatic, 0, 0);
  if (v > 0.02) { arc(c, 0, Math.min(v, 6), 'rgba(79,184,255,.22)', S * 0.085); arc(c, 0, Math.min(v, 6), gaugeGrad, S * 0.05); }   // (the wide faint pass is the glow)
  if (v > 6) { arc(c, 6, v, 'rgba(255,77,77,.25)', S * 0.085); arc(c, 6, v, '#ff4a4a', S * 0.05); }
  const [nx, ny] = pt(v, R + S * 0.02), [bx, by] = pt(v, S * 0.2); c.lineCap = 'round'; c.beginPath(); c.moveTo(bx, by); c.lineTo(nx, ny);
  c.strokeStyle = nitro ? 'rgba(255,176,64,.35)' : 'rgba(154,230,255,.35)'; c.lineWidth = S * 0.04; c.stroke();                      // needle glow
  c.strokeStyle = nitro ? '#ffd9a0' : '#e8fbff'; c.lineWidth = S * 0.014; c.stroke();
}
// (preview 14) RACE FEEL: start lights, a lap-time banner and a position-change pop-up. Plain HTML over the 3D view, changed only when
// their content changes (no per-frame layout work), so they cost nothing on the GPU.
const $lights = document.getElementById('lights'), $lapban = document.getElementById('lapban'), $poschg = document.getElementById('poschg');
let lightsKey = '', lapBanUntil = -1, posShowUntil = -1, posLast = 0, posPend = 0, posPendT = 0;
function lapBanner(lapNo, lt, delta, rec, clean, last) {
  if (last && !rec) buzz([40, 50, 40]);   // (preview 94, idea 124) a double buzz when the final lap starts
  if (!$lapban) return;
  const d = delta == null ? '' : `<b class="${delta <= 0 ? 'good' : 'bad'}">${delta <= 0 ? '−' : '+'}${Math.abs(delta).toFixed(2)}</b>`;
  $lapban.innerHTML = `<span>Lap ${lapNo}</span> ${fmt(lt)} ${d}${last ? '<em class="final">Final lap</em>' : rec ? '<em>New best lap</em>' : ''}`;
  $lapban.classList.add('on'); lapBanUntil = state.raceTime + 2.8;
}
function raceFeelHud() {
  if (!$lights) return;
  // five red lights fill up during the countdown, all turn green at GO, then the panel slides away
  let key = 'off';
  if (state.mode === 'countdown' && !state.paused) key = 'r' + (state.countdown > 3 ? 0 : Math.min(5, Math.floor((3 - state.countdown) / 0.6) + 1));
  else if (state.mode === 'racing' && state.raceTime < 1.0) key = 'go';
  startLamps(key === 'go' || (state.mode === 'racing' && state.raceTime < 7) ? 'green' : key);   // (205) the lamps on the gantry show the same; they stay green until everybody has passed below
  if (key !== lightsKey) {
    lightsKey = key; $lights.classList.toggle('on', key !== 'off'); $lights.classList.toggle('green', key === 'go');
    const lit = key[0] === 'r' ? +key.slice(1) : 0; [...$lights.children].forEach((el, i) => el.classList.toggle('lit', i < lit));
  }
  if (lapBanUntil >= 0 && (state.mode !== 'racing' || state.raceTime > lapBanUntil || state.raceTime < lapBanUntil - 3)) { $lapban.classList.remove('on'); lapBanUntil = -1; }
  // position change: shown once the new place has held for 0.4 s (two cars side by side do not make it flicker)
  if (state.mode !== 'racing' || !player.started) { posLast = 0; posPend = 0; if (posShowUntil >= 0) { $poschg.classList.remove('on'); posShowUntil = -1; } return; }
  const r = rankHud();
  if (!posLast) posLast = r;
  if (r !== posLast) { if (r !== posPend) { posPend = r; posPendT = state.raceTime; } else if (state.raceTime - posPendT >= 0.4) {
    const up = r < posLast; posLast = r; posPend = 0;
    $poschg.textContent = `${up ? '▲' : '▼'} ${ord(r)}`; $poschg.className = 'hud on ' + (up ? 'good' : 'bad'); posShowUntil = state.raceTime + 1.4;
  } } else posPend = 0;
  if (posShowUntil >= 0 && state.raceTime > posShowUntil) { $poschg.classList.remove('on'); posShowUntil = -1; }
}
// (preview 80, idea 82) "▲ 2nd place" / "▼ 3rd place" for a moment when you gain or lose a place (not within 2.5 s of the last one, never over another warning)
let lastPlace = 0, lastPlaceAt = -1e9, lastWrongBeep = -1e9, lastNitro = 1, topRec = 0, topToasted = false;
// (preview 92, idea 107) once per race: a toast when you beat your saved top-speed record (only when you already have one)
function topToast() { if (topToasted || topRec <= 0 || !player.started || player.topSpd * 3.6 <= topRec + 2 || performance.now() < warnUntil) return false; topToasted = true; flashWarn('⚡ New top speed!', 1600, false); return true; }
// (preview 90, idea 104) a soft high ping when the nitro bar is full again (an audio cue only; the nitro itself is unchanged)
function nitroPing(n) { const was = lastNitro; lastNitro = n; if (was < 0.999 && n >= 0.999 && state.mode === 'racing' && player.started) { beep(988, 0.07); return true; } return false; }
function placeToast(r) {
  const was = lastPlace; lastPlace = r;
  if (was && r < was && player.started && !player.finished) { player.passes = (player.passes || 0) + (was - r); buzz(12); }   // (preview 88, idea 101) places gained on the road, counted even while a toast is cooling down
  if (!was || r === was || !player.started || performance.now() - lastPlaceAt < 2500 || performance.now() < warnUntil) return false;
  lastPlaceAt = performance.now(); flashWarn(`${r < was ? '▲' : '▼'} ${ord(r)} place`, 1100, false); return true;
}
// (preview 93, ideas 113/114, performance) per-frame HUD writes only when the value changed (DOM / style writes cost even when nothing changes)
function setT(el, t) { if (el._t !== t) { el._t = t; el.textContent = t; } }
function setSt(el, k, v) { const key = '_s' + k; if (el[key] !== v) { el[key] = v; el.style.setProperty(k, v); } }
function updateHud(dt) {
  if (state.mode === 'racing') { placeToast(rankHud()); nitroPing(player.nitro); topToast(); }
  // the browser tab keeps its name while you race: renaming it at GO froze the picture for 0.35 s (the browser redraws its tab strip)
  raceFeelHud();
  
  const kmh = Math.round(Math.abs(player.vf || 0) * 3.6 * UNIT_K());
  const spd = `${kmh}<small class="u">${UNIT_NAME()}</small>${build.gearbox === 'manual' ? `<small class="gear">Gear ${player.gear}</small>` : ''}`; if (spd !== lastSpd) { lastSpd = spd; $spdtxt.innerHTML = spd; }
  drawGauge(player.rpm <= 0.16 ? Math.max(0, player.rpm) / 0.16 * 0.8 : 0.8 + (player.rpm - 0.16) / 0.84 * 6.3, !!player.nitroOn);   // (preview 20) idle reads ~0.8k (was 1.5k); the redline end is unchanged
  const fill = Math.min(100, kmh / 3.2), rc = kmh < 120 ? '#4fc3f7' : kmh < 220 ? '#ffb74d' : '#ff5252';   // the ring around the speed number: fills up to 320 km/h, blue -> orange -> red
  setSt($speed, '--p', fill.toFixed(1)); setSt($speed, '--rc', rc);
  setT($nlbl, document.body.classList.contains('kbd') || !mobile ? 'Nitro: ' + keysOf('nitro') : 'Nitro');   // fixed text: changing it at the first nitro froze the picture for 0.7 s
  $nitro.classList.toggle('cool', player.burstT <= 0 && player.burstGap > 0);
  setSt($heat.firstElementChild, 'transform', `scaleX(${Math.min(1, player.heat).toFixed(2)})`);
  $heat.classList.toggle('hot', player.heat > 0.7);
  const nowT = performance.now();
  // (preview 115 review, owner: clean phone screen) the ↺ Reset button shows only when it helps: stopped, facing the wrong way, long off the road
  // or no progress for a while (and 2.5 s after that); CSS hides it on a phone otherwise (a computer has the T key and no touch buttons)
  { const run = state.mode === 'racing' && player.started && !player.finished && !state.paused && !pauseMenu;
    if (run) {
      offRun = player.off ? offRun + dt : 0;
      if (player.prog > progMark + 2) { progMark = player.prog; noProgT = 0; } else noProgT += dt;
      if ((player.dist || 0) > 25 && ((player.stillT || 0) > 2.5 || (player.wrongT || 0) > 1 || offRun > 2.5 || noProgT > 5)) resetNeedUntil = nowT + 2500;
    } else if (state.mode !== 'racing' || player.finished) resetNeedUntil = 0;
    const nd = nowT < resetNeedUntil; if (backBtn._need !== nd) { backBtn._need = nd; backBtn.classList.toggle('need', nd); } }
  let wt = '', wbad = false;
  if (player.overheated) { wt = 'Engine too hot, nitro is off'; wbad = true; }
  else if (player.heat > 0.72 && player.nitroOn) { wt = 'Engine is getting hot'; wbad = true; }
  else if (nowT < warnUntil) { wt = warnTxt; wbad = warnBad; }
  else if (state.endsAt && mp.inRace && !player.finished) { const left = Math.max(0, Math.ceil((state.endsAt - nowT) / 1000)); wt = `⏱ ${left}s left to finish`; wbad = left <= 10; }
  wt = wt.replace(/[\p{Extended_Pictographic}\uFE0F]\s*/gu, '');
  setT($warn, wt); setSt($warn, 'opacity', wt ? '1' : '0'); $warn.classList.toggle('bad', wbad);
  setSt($nitro.firstElementChild, 'transform', `scaleX(${player.nitro.toFixed(2)})`);   // moved by the graphics card: a changing width redrew the text beside it, 0.7 s the first time
  $nitro.classList.toggle('low', player.nitro < 0.15);
  if (mobile) { setSt($ring, '--n', (Math.ceil(player.nitro * 25) / 25).toFixed(2)); $ring.parentNode.classList.toggle('empty', player.nitro < 0.04); }   // the ring round the nitro button is the tank, in 25 steps
  { const c = carPct(); if (c !== hpWas) { if (c < hpWas) { $hp.classList.remove('hit'); void $hp.offsetWidth; $hp.classList.add('hit'); } hpWas = c; $hp.lastElementChild.textContent = c + '%'; $hpbar.style.transform = `scaleX(${c / 100})`; $hp.dataset.is = c > 60 ? 'good' : c > 30 ? 'worn' : 'bad'; $hp.setAttribute('aria-label', `Car health ${c}%`); } }
  if (player.drifting && player.driftScore > 20) { $drift.style.opacity = 1; $drift.innerHTML = `DRIFT ${Math.round(player.driftScore)}<small>x${player.driftCombo.toFixed(1)} combo</small>`; }
  else $drift.style.opacity = 0;
  { const wv = `rotate(${(-player.steer * 95).toFixed(0)}deg)`; if ($wheel._tf !== wv) { $wheel._tf = wv; $wheel.style.transform = wv; } }
  const lap = Math.min(player.lap + 1, LAPS), cur = state.mode === 'racing' && player.started ? state.raceTime - player.lapStart : 0;
  const host = mp.inRace && isHost(); if (endWrap.classList.contains('on') !== host) endWrap.classList.toggle('on', host);
  if (endArmed && nowT - endArmed > 3000) { endArmed = 0; endBtn.textContent = 'End race'; }
  if (savedBestIdx !== track.idx || savedBestStale) { savedBest = store.get(bestKey(track.idx), null); savedBestIdx = track.idx; savedBestStale = false; }
  const saved = savedBest, best = player.best != null && (saved == null || player.best < saved) ? player.best : saved;
  // (preview 40, idea 36, performance) the panel text (incl. the timing tower) changes only when lap / order / drift total / best / damage change: compare a short key first, build the HTML only then (online keeps the old path)
  const ikey = hudCache && !mp.on ? lap + '|' + rankHud() + '|' + standingsHud().map(q => q.me ? '*' : q.name + (q.out ? '-' : '')).join(',') + '|' + player.driftTotal + '|' + best + '|' + track.idx + (NOLIM ? '|' + Math.round(player.flowTop * 3.6) : '') : null;
  if (ikey === null || ikey !== lastIkey || !hT) {
  lastIkey = ikey;
  const info = `<div class="hlap">Lap ${lap}/${LAPS}</div><div class="hpos">${ord(rankHud())} <small>of ${mp.on ? 1 + [...remotes.values()].filter(r => r.racing).length : AI_COUNT + 1}</small></div><div class="hst">${liveBoard()}</div><span>Time <i id="hT"></i>${best != null ? `<br>Best lap ${fmt(best)}` : ''}${NOLIM && player.flowTop ? `<br>Your top <b>${Math.round(player.flowTop * 3.6 * UNIT_K())} ${UNIT_NAME()}</b>` : ''}</span>`;
  if (info !== lastInfo) { lastInfo = info; $info.innerHTML = info; hT = $info.querySelector('#hT'); }
  }
  if (hT) { const a = fmt(state.raceTime); if (hT.textContent !== a) hT.textContent = a; }   // the running clock changes every frame: only its own text is rewritten
  updateAudio(player.rpm, player.throttle, player.slip, player.nitroOn, engineOn(), dt, player.spool, Math.min(NOLIM ? 9 : 1, Math.abs(player.vf) / NITRO_MAX), player.gear, build.gearbox);
  soundAround(dt);
}

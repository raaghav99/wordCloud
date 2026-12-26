// (no limit) you are out: no time, no best time, no win; the rivals race on behind the result
function knockedOut() {
  keySend(); perfSend(); logEvent('race_finish', { secs: Math.round(state.raceTime), out: true });
  state.mode = 'finished'; player.finished = true; player.finishT = null; state.finishAt = performance.now(); showLocalResults(); stinger([392, 330, 262, 196], 0.14);
}
function finish(last = false) {   // last: all rivals are out (no limit). That is a win, but not a time to beat
  player.last = last;
  keySend(); perfSend(); logEvent('race_finish', { secs: Math.round(state.raceTime) });
  state.mode = 'finished'; player.finished = true; player.finishT = state.raceTime; state.finishAt = performance.now();
  if ((mp.on || mp.reconnecting) && mp.inRace) { sendState(true); mpSend({ t: 'finish', lap: player.lap, ct: Math.round(state.raceTime * 1000) / 1000 }); msg('Finished!', `${fmt(state.raceTime)}<br>Waiting for your friends to finish`); beep(1200, 0.4); return; }
  const prev = store.get('race:' + track.idx, null); player.prevRace = prev;   // (preview 29, idea 4) shown on the results as the delta
  player.record = player.newRecord;
  if (!last && (prev == null || state.raceTime < prev)) { store.set('race:' + track.idx, state.raceTime); player.record = true; }
  showLocalResults();
  stinger([784, 988, 1175, 1568], 0.09);   // (preview 83, idea 81)
}
// local race: cars that finished, by finish time, then the others by how far they got
// (preview 34, idea 19, performance) the HUD asked for the order three times per frame (rank twice + the timing tower), each time building
// the rows and sorting them; now the HUD shares ONE sorted list per frame. The results card still sorts fresh (the finish happens mid-frame).
let frameId = 0, stBuilt = 0, stCache = null, stCacheId = -1;
function standingsHud() { if (stCacheId !== frameId || !stCache) { stCache = standings(); stCacheId = frameId; } return stCache; }
function standings() {
  stBuilt++;
  const all = [{ me: true, name: 'You', color: '#ff3030', t: player.finished ? player.finishT : null, p: player.out ? player.outAt : player.prog, out: !!player.out },
    ...ais.map((a, k) => ({ name: AI_NAMES[k], color: '#' + AI_COLORS[k].toString(16).padStart(6, '0'), t: a.finished ? a.finishT : null, p: a.prog, out: !!a.out }))];
  return all.sort((a, b) => ((a.t == null) !== (b.t == null) ? (a.t == null ? 1 : -1) : a.t != null ? a.t - b.t : b.p - a.p));
}
// (preview 16) PODIUM: the top three on steps (2nd - 1st - 3rd) above the results table, rising in once per race; confetti when you win.
// Plain HTML/CSS. The table under it keeps updating as the rivals finish; the podium shows "racing…" for a car still on track.
let podiumRace = -1, raceNo = 0;
function podiumHtml(st, race) {   // st: the drivers in order { name, color, me, t }
  const top = [st[1], st[0], st[2]], cls = ['p2', 'p1', 'p3'], anim = podiumRace !== race; podiumRace = race;
  const steps = top.map((r, k) => r ? `<div class="pd ${cls[k]}${r.me ? ' me' : ''}"><i class="dot" style="background:${r.color}"></i><b>${r.name}${r.out ? ' (out)' : ''}</b><div class="blk">${cls[k][1]}</div></div>` : '').join('');
  const conf = st[0] && st[0].me && anim ? `<div class="confetti">${Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${['#ffd54f', '#4fc3ff', '#ff5252', '#66ff99'][i % 4]};animation-delay:${(i % 6) * 0.12}s"></i>`).join('')}</div>` : '';
  return `<div class="podium${anim ? ' rise' : ''}">${steps}${conf}</div>`;
}
// (preview 45, idea 33) PROFILE STATS on the start menu: local races, wins, podiums (saved; online races are not counted)
let profileRace = -1;
function recordProfile(place) {
  if (profileRace === raceNo) return; profileRace = raceNo;
  const p = store.get('profile', { races: 0, wins: 0, podiums: 0 }); store.set('last', { place, t: player.finishT, track: track.theme.name }); store.set('streak', place === 1 ? (store.get('streak', 0) || 0) + 1 : 0); /* (preview 102, idea 146) wins in a row */ p.races++; if (place === 1) p.wins++; if (place <= 3) p.podiums++; if (!NOLIM) { const t = Math.round(player.topSpd * 3.6); if (t > (p.top || 0)) p.top = t; }   // (preview 91, idea 108) record top speed, stored in km/h
  store.set('profile', p);
  if (p.races === 1) $hamb.classList.add('hint');   // (preview 113, idea 176) after the very first race the ☰ button pulses until it is opened
}
// the finish card, the same for a race alone and online: your place, the podium, three numbers, one sentence, what to do next
function finishCard({ title, pair, place, where, order, stats = [], note = '', buttons = [], race }) {
  msg(title || (place === 1 ? 'You won!' : place ? `${ord(place)} place` : 'Race over'), `<p class="where">${where}</p>${podiumHtml(order, race)}${stats.length ? `<dl class="nums">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}${note ? `<p class="note">${note}</p>` : ''}${buttons.length ? `<div class="btns${pair ? ' pair' : ''}">${buttons.map((b, i) => `<button type="button" id="${b[0]}" class="${i ? 'alt' : 'pri'}">${b[1]}</button>`).join('')}</div>` : ''}`, true);
  for (const [id, , act] of buttons) document.getElementById(id).onclick = act;
}
function raceNote() {   // the one thing worth saying about this race
  const prev = player.prevRace, d = prev == null ? null : player.finishT - prev;
  return player.record || (d != null && d < 0) ? '<b>New personal best!</b>' : d == null ? 'Your first finish here. Now beat your own time.' : `${d.toFixed(2)} seconds slower than your best`;
}
function showLocalResults() {
  const next = nextTrack(), out = player.out, last = player.last, again = ['retry', 'Race again', () => resetRace(track.idx)];
  finishCard({ title: out ? 'Knocked out' : last ? 'Last one standing' : '', pair: out, place: rank(), where: out ? `${ord(rank())} place. ${player.outBy} hit you while it was on fire` : last ? 'You won! All your rivals are out' : `${track.theme.name}, ${LAPS} ${LAPS === 1 ? 'lap' : 'laps'}`, order: standings(), race: raceNo, note: out || last ? '' : raceNote(),
    stats: [out ? ['You lasted', fmt(player.outClock)] : ['Your time', fmt(player.finishT)], ['Best lap', fmt(player.best)], ['Top speed', `${Math.round(player.topSpd * 3.6 * UNIT_K())} ${UNIT_NAME()}`]],
    buttons: [...(out ? [['again', again[1], again[2]]] : next === track.idx ? [again] : [['again', `Next track: ${THEMES[next].name}`, () => resetRace(next)], again]), ['tomenu', 'Main menu', () => openMenu()]] });
  $msg.classList.toggle('win', !out && rank() <= 3);   // (preview 24) top three: the card moves right so the crown over the car stays in view
  recordProfile(rank());
  if (!out) winStart(rank());   // (preview 24) 1st gold / 2nd silver / 3rd bronze crown over the car (+ fireworks for 1st); 4th and below: only the orbit
}

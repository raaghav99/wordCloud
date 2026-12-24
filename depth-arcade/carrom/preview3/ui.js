// Screens: start menu, settings, how to play, score cards, messages, pause, end. Plain words, few things at a time.
import { ROOMS } from './rooms.js?v=302';
const $ = id => document.getElementById(id), seg = (key, label, opts) => `<div class="set"><span>${label}</span><div class="seg" data-k="${key}">${opts.map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('')}</div></div>`;
const HOW = {
  en: ['How to play', [['slide', 'Slide the striker along your line. Touch the strip below it, or the striker itself.'], ['pull', 'Pull back and let go. The further you pull, the harder the shot. Go back to cancel.'], ['coin', 'Pocket all nine coins of your colour. Each one gives you another shot.'], ['queen', 'The red queen must go in before your last coin. Then pocket one of your own coins to keep it.'], ['foul', 'If the striker falls in, one of your coins comes back and your turn ends.']], 'Got it'],
  hi: ['कैसे खेलें', [['slide', 'स्ट्राइकर को अपनी लाइन पर खिसकाओ। उसके नीचे वाली पट्टी या स्ट्राइकर को छुओ।'], ['pull', 'पीछे खींचो और छोड़ दो। जितना खींचोगे, उतना तेज़ शॉट। रोकना हो तो वापस ले आओ।'], ['coin', 'अपने रंग की नौ गोटियाँ पॉकेट में डालो। हर गोटी पर एक और शॉट मिलता है।'], ['queen', 'लाल रानी आपकी आख़िरी गोटी से पहले जानी चाहिए। फिर अपनी एक गोटी डालकर उसे पक्का करो।'], ['foul', 'स्ट्राइकर गिर गया तो आपकी एक गोटी वापस आएगी और बारी ख़त्म।']], 'समझ गया'] };
const PIC = {
  slide: '<path d="M8 40h64" class="l"/><circle cx="40" cy="40" r="10" class="s"/><path d="M22 22l-8 6 8 6M58 22l8 6-8 6" class="l"/>', pull: '<circle cx="40" cy="26" r="10" class="s"/><path d="M40 16V4" class="d"/><path d="M40 38v26m-7-7 7 8 7-8" class="l"/>',
  coin: '<circle cx="58" cy="22" r="15" class="h"/><circle cx="28" cy="46" r="9" class="w"/><path d="M36 39l10-8" class="d"/>', queen: '<circle cx="26" cy="40" r="10" class="q"/><circle cx="54" cy="40" r="10" class="w"/><path d="M36 22q9-8 18 0" class="l"/>', foul: '<circle cx="40" cy="38" r="17" class="h"/><circle cx="40" cy="38" r="9" class="s"/><path d="M18 14l44 48" class="x"/>' };

export function initUI({ S, save, on }) {
  $('ui').innerHTML = `
  <section id="menu" class="screen"><div class="col">
    <h1>Carrom</h1>
    <button class="big" id="p-cpu">Play the computer</button>${`<div class="seg wide" data-k="level"><button data-v="easy">Easy</button><button data-v="normal">Normal</button><button data-v="hard">Hard</button></div>`}
    <button class="mid" id="p-net">Play online with friends</button><div class="pair"><button class="mid" id="p-two">Two players, one device</button><button class="mid" id="p-team">2 v 2 with a partner</button></div>
    <div class="seg wide" data-k="room">${Object.entries(ROOMS).map(([k, n]) => `<button data-v="${k}">${n}</button>`).join('')}</div>
    <div class="links"><button id="m-set">Settings</button><button id="m-how">How to play</button><a href="https://raaghav99.github.io/wordCloud/depth-arcade/">Depth Arcade</a></div></div></section>
  <div class="card" id="c0"></div><div class="card" id="c1"></div><button id="menu-b" aria-label="Pause">${'<i></i><i></i>'}</button><button id="undo">Undo</button>
  <div id="msg" role="status"></div><div id="turn"></div><div id="tapui"><div id="pbar" role="slider" aria-label="Power"><i></i></div><button id="shoot">Shoot</button></div><div id="power"><i></i></div>
  <svg id="hand" viewBox="0 0 48 48" aria-hidden="true"><path d="M18 26V9a4 4 0 0 1 8 0v12l10 2.500c3 .8 5 3 4.600 6.500L39 40a6 6 0 0 1-6 5H22a7 7 0 0 1-6-3L8 30c-1.500-2.500 1.500-5.500 4-4z"/></svg>
  <section id="pause" class="over"><div class="panel"><h2>Paused</h2><button class="big" id="b-go">Carry on</button><button class="mid" id="b-new">Start again</button><button class="mid" id="b-set">Settings</button><button class="mid" id="b-menu">Leave the game</button></div></section>
  <section id="settings" class="over"><div class="panel"><h2>Settings</h2>${seg('control', 'Shooting', [['pull', 'Pull and let go'], ['tap', 'Tap + Shoot']])}${seg('guide', 'Aim guide', [['2', 'Long'], ['1', 'Short'], ['0', 'Off']])}${seg('points', '2 v 2 scoring', [['0', 'Own colour'], ['1', 'Points']])}${seg('gfx', 'Graphics', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}${seg('sound', 'Sound', [['1', 'On'], ['0', 'Off']])}${seg('buzz', 'Vibration', [['1', 'On'], ['0', 'Off']])}<button class="big" id="s-ok">Done</button></div></section>
  <section id="how" class="over"><div class="panel wide"><div class="seg" id="lang"><button data-l="en">English</button><button data-l="hi">हिंदी</button></div><h2 id="how-h"></h2><div id="steps"></div><button class="big" id="how-ok"></button></div></section>
  <section id="end" class="over"><div class="panel"><h2 id="end-h"></h2><p id="end-p"></p><button class="big" id="e-again">Play again</button><button class="mid" id="e-menu">Menu</button></div></section>`;
  const paint = () => { for (const g of document.querySelectorAll('.seg[data-k]')) for (const b of g.children) b.classList.toggle('on', String(S[g.dataset.k]) === b.dataset.v); document.body.classList.toggle('tap', S.control === 'tap'); };
  for (const g of document.querySelectorAll('.seg[data-k]')) g.addEventListener('click', e => { const v = e.target.dataset?.v; if (v === undefined) return; S[g.dataset.k] = v; save(); paint(); on.setting(g.dataset.k, v); }); paint();
  const lang = l => { const [h, steps, ok] = HOW[l]; $('how-h').textContent = h; $('steps').innerHTML = steps.map(([p, t]) => `<div><svg viewBox="0 0 80 72">${PIC[p]}</svg><p>${t}</p></div>`).join(''); $('how-ok').textContent = ok; for (const b of $('lang').children) b.classList.toggle('on', b.dataset.l === l); S.lang = l; save(); };
  $('lang').onclick = e => { if (e.target.dataset.l) lang(e.target.dataset.l); }; lang(HOW[S.lang] ? S.lang : 'en');
  const show = (id, v) => $(id).classList.toggle('on', v), click = (id, f) => { $(id).onclick = f; };
  for (const [id, m] of [['p-cpu', 'cpu'], ['p-two', 'two'], ['p-team', 'team']]) click(id, () => on.play(m));
  click('p-net', () => on.friends()); click('m-set', () => show('settings', true)); click('b-set', () => show('settings', true)); click('s-ok', () => show('settings', false)); click('m-how', () => show('how', true)); click('how-ok', () => show('how', false));
  click('menu-b', () => on.pause(true)); click('b-go', () => on.pause(false)); click('b-new', on.again); click('b-menu', on.menu); click('e-again', on.again); click('e-menu', on.menu); click('undo', on.undo); click('shoot', on.shoot);
  { const bar = $('pbar'), set = e => { const r = bar.getBoundingClientRect(); on.power(1 - (e.clientY - r.top) / r.height); }; bar.onpointerdown = e => { bar.setPointerCapture(e.pointerId); set(e); }; bar.onpointermove = e => { if (bar.hasPointerCapture(e.pointerId)) set(e); }; }
  let key = '', msgT = 0, handAt = '';
  return {
    show, get open() { return ['settings', 'how'].some(i => $(i).classList.contains('on')); }, get paused() { return $('pause').classList.contains('on'); }, turn(t) { if ($('turn').textContent !== t) $('turn').textContent = t; }, back() { for (const i of ['settings', 'how']) if ($(i).classList.contains('on')) { show(i, false); return true; } return false; },
    mode(m, net) { document.body.dataset.mode = m; $('b-new').hidden = $('e-again').hidden = !!net; $('pause').querySelector('h2').textContent = net ? 'The game goes on' : 'Paused'; $('e-menu').textContent = net ? 'Back to the room' : 'Menu'; $('menu').classList.toggle('on', m === 'menu'); for (const i of ['pause', 'end', 'settings', 'how']) show(i, false); key = ''; if (m === 'menu') { $('msg').className = ''; clearTimeout(msgT); } },
    say(t, long) { const m = $('msg'); m.textContent = t; m.className = ''; void m.offsetWidth; m.className = 'on'; clearTimeout(msgT); msgT = setTimeout(() => { m.className = ''; }, long ? 2600 : 1700); },
    cards(st, names) {
      const k = [st.turn, st.seat, st.over, ...st.score, ...st.queenCovered, ...st.queenPending, ...names].join(); if (k === key) return; key = k;
      for (const i of [0, 1]) { const c = $('c' + i), pts = st.points; c.className = 'card' + (st.turn === i && !st.over ? ' turn' : ''); c.innerHTML = `<b>${names[i].replace(/[<>&]/g, '')}</b>` + (pts ? `<strong>${st.score[i]}</strong>` : `<div class="pips ${i ? 'dark' : ''}">${Array.from({ length: 9 }, (_, n) => `<i class="${n < st.score[i] ? 'in' : ''}"></i>`).join('')}${st.queenCovered[i] ? '<i class="q in"></i>' : st.queenPending[i] ? '<i class="q"></i>' : ''}</div>`); }
    },
    power(v, x, y) { const p = $('power'); p.classList.toggle('on', v !== null); if (v !== null) { p.style.transform = `translate(${x}px,${y}px)`; p.firstChild.style.width = Math.round(v * 100) + '%'; } },
    tap(on_, pw) { $('tapui').classList.toggle('on', on_); $('pbar').firstChild.style.height = Math.round(pw * 100) + '%'; }, undo(v) { show('undo', v); },
    hand(v, x, y) { const h = $('hand'); h.classList.toggle('on', v); const at = v ? `${Math.round(x)}px,${Math.round(y)}px` : ''; if (v && at !== handAt) { handAt = at; h.style.left = Math.round(x) + 'px'; h.style.top = Math.round(y) + 'px'; } },
    end(h, p) { $('end-h').textContent = h; $('end-p').textContent = p; show('end', true); },
  };
}

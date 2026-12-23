// (205) A picture of the keyboard: where the keys of this game are. It follows the player's own keys (Settings > Keys) and each key lights up while it is held.
import { ACTIONS, binds, plain, keyName } from './binds.js?v=519';
const SHORT = { left: 'Left', right: 'Right', gas: 'Gas', brake: 'Brake', drift: 'Drift', nitro: 'Nitro', back: 'Reset', cam: 'Camera' };
const L = s => [...s].map(c => ['Key' + c, 1]);
const ROWS = [
  [['Tab', 1.5], ...L('QWERTYUIOP')],
  [['CapsLock', 1.8], ...L('ASDFGHJKL')],
  [['ShiftLeft', 2.3], ...L('ZXCVBNM'), ['Comma', 1], ['Period', 1]],
  [['', 1.3], ['', 1.3], ['', 1.3], ['Space', 5.6], ['', 1.3]],
];
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
export function keyboard() {
  const of = {}, kb = el('div', 'kb'), main = el('div', 'kbmain'), arrows = el('div', 'kbarr'), drawn = new Set();
  for (const a in binds) for (const c of binds[a]) if (c) of[c] = a;
  const key = (code, w) => { const a = of[code], k = el('span', 'k' + (a ? ' ' + a : '')); k.style.setProperty('--w', w); if (code) { k.dataset.code = code; drawn.add(code); }
    if (a) k.append(el('b', '', keyName(code)), el('small', '', SHORT[a])); else if (/^Key/.test(code)) k.append(el('i', '', code[3])); return k; };
  for (const r of ROWS) { const d = el('div', 'kbrow'); d.append(...r.map(([c, w]) => key(c, w))); main.append(d); }
  arrows.append(key('ArrowUp', 1), key('ArrowLeft', 1), key('ArrowDown', 1), key('ArrowRight', 1));
  kb.append(main, arrows); kb.setAttribute('role', 'img');
  kb.setAttribute('aria-label', Object.keys(ACTIONS).map(a => `${ACTIONS[a]}: ${binds[a].filter(Boolean).map(keyName).join(' or ')}`).join('. '));
  const box = el('div', 'kbbox'), rest = Object.keys(of).filter(c => !drawn.has(c)); box.append(kb);
  if (rest.length) box.append(el('p', 'kbrest', rest.map(c => `${keyName(c)}: ${ACTIONS[of[c]]}`).join('   ')));   // the player's own keys that are not in the picture (number pad and so on)
  return box;
}
const light = on => e => { for (const k of document.querySelectorAll(`.kb [data-code="${CSS.escape(plain(e.code || ''))}"]`)) k.classList.toggle('down', on); };
addEventListener('keydown', light(true), true); addEventListener('keyup', light(false), true);

// before the start: the first race waits until a key is pressed (or 15 s), the next two only show the picture during the countdown
let box = null, waiting = false, t0 = 0;
export const kbdWaiting = () => { if (waiting && performance.now() - t0 > 15000) ready(); return waiting; };
function ready() { waiting = false; const s = box && box.querySelector('.kbsay'); if (s) s.remove(); }
export function kbdStart(races) { kbdHide(); if (races > 2) return; box = el('div'); box.id = 'kbd'; waiting = races === 0; t0 = performance.now(); if (waiting) box.append(el('p', 'kbsay', 'Press any key to start')); box.append(keyboard()); document.body.append(box); }
export const kbdLoading = () => { t0 = performance.now(); };   // (the time to read starts when the loading screen is gone)
export function kbdHide() { waiting = false; if (box) box.remove(); box = null; }
function begin(e) { if (!waiting || performance.now() - t0 < 400 || /^(Escape|KeyP|KeyM|F\d+|Alt|Control|Meta)/.test(e.code || '')) return; ready(); }
addEventListener('keydown', begin); addEventListener('pointerdown', begin);

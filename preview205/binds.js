// THE DRIVER'S OWN KEYS. Every action has up to two keys; the player can change each one in Settings > Keys.
export const ACTIONS = { left: 'Steer left', right: 'Steer right', gas: 'Accelerate', brake: 'Brake', drift: 'Drift', nitro: 'Nitro', back: 'Back on track', cam: 'Camera' };
const DEF = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], drift: ['ShiftLeft', 'KeyX'], nitro: ['KeyZ', 'KeyF'], back: ['KeyT', ''], cam: ['KeyC', ''] };
// keys with a fixed job: a car control on one of them would do two things at once
const FIXED = { KeyP: 'pauses the game', KeyM: 'turns the sound on and off', KeyR: 'restarts the race', KeyG: 'opens the garage', KeyH: 'opens the help', KeyE: 'changes gear', KeyQ: 'changes gear', Enter: 'is for the menus', NumpadEnter: 'is for the menus', Tab: 'is for the menus', Backquote: 'shows the frame rate', Digit1: 'picks a track', Digit2: 'picks a track', Digit3: 'picks a track', Digit4: 'picks a track' };
const NAME = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', CapsLock: 'Caps Lock' };
/** both Shift keys count as one */
export const plain = code => code === 'ShiftRight' ? 'ShiftLeft' : code;
export const keyName = c => !c ? '–' : NAME[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
const copy = () => JSON.parse(JSON.stringify(DEF));
export let binds = copy();
let owner = {};
const index = () => { owner = {}; for (const a in binds) for (const c of binds[a]) if (c) owner[c] = a; };
index();
export const actionOf = code => owner[plain(code)];
export const isDefault = () => JSON.stringify(binds) === JSON.stringify(DEF);
/** saved keys come back; anything odd (an old save, a key used twice) means the normal keys */
export function loadBinds(saved) {
  const b = copy(), seen = new Set(); let ok = !!saved && typeof saved === 'object';
  if (ok) for (const a in DEF) { const v = saved[a]; if (!Array.isArray(v) || v.length !== 2 || !v[0]) { ok = false; break; } for (const c of v) { if (typeof c !== 'string' || c.length > 20 || FIXED[c] || (c && seen.has(c))) ok = false; seen.add(c); } b[a] = [...v]; }
  binds = ok ? b : copy(); index();
}
/** give an action a key. A key that already works for something else changes places with the old one. Returns what to tell the player. */
export function setBind(action, slot, code) {
  code = plain(code); const old = binds[action][slot], say = keyName(code);
  if (FIXED[code]) return `${say} ${FIXED[code]}. Pick another key`;
  if (!code || /^(Control|Alt|Meta|F\d|OS|ContextMenu|Escape|Browser|Audio|Media|Launch|Unidentified)/.test(code)) return 'The browser uses that key. Pick another one';
  if (old === code) return '';
  const o = owner[code];
  if (o) { const s = binds[o].indexOf(code); if (!old && s === 0) return `${say} is the only key for ${ACTIONS[o].toLowerCase()}. Pick another key`; binds[o][s] = old; }
  binds[action][slot] = code; index();
  return o && o !== action ? (old ? `${say} was ${ACTIONS[o].toLowerCase()}: the two keys changed places` : `${say} was also ${ACTIONS[o].toLowerCase()}: now it is only this`) : '';
}
/** one line for the menu */
export function keysLine() {
  const k = a => binds[a].filter(Boolean).map(keyName), four = ['left', 'right', 'gas', 'brake'];
  const drive = four.every(a => binds[a].join() === DEF[a].join()) ? 'Arrow keys or WASD to drive' : `${k('left')[0]} ${k('right')[0]} to steer, ${k('gas')[0]} gas, ${k('brake')[0]} brake`;
  return `${drive}, ${k('drift').join(' or ')} to drift, ${k('nitro').join(' or ')} for nitro`;
}
export const keysOf = a => binds[a].filter(Boolean).map(keyName).join(' or ');

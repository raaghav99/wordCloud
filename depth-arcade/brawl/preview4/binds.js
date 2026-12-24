// Which key does what: chosen by the player in Controls, kept in this browser. Keys are places on the keyboard (KeyboardEvent.code).
export const DEFAULT = { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', fire: 'Space', next: 'KeyQ', sup: 'KeyE' };
const ALSO = { ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right', KeyF: 'next' };   // work as well, unless the player gave them another job
const KEEP = /^(Escape|KeyP|Control|Alt|Meta|ContextMenu|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|F\d)/, OK = /^[A-Z][A-Za-z0-9]{1,24}$/;
/** may this key be chosen? Esc and P pause; the others belong to the browser or the computer */
export const free = code => OK.test(code || '') && !KEEP.test(code) && code !== 'Unidentified';
const NAMES = { Space: 'Space', ArrowUp: '↑', ArrowLeft: '←', ArrowDown: '↓', ArrowRight: '→', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backquote: '`' };
export const label = code => NAMES[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad(.+)/, 'Num $1');
export function createBinds(saved, changed = () => {}) {
  let map = { ...DEFAULT }, back = {}; const index = () => { back = {}; for (const a in map) back[map[a]] = a; };
  if (saved && typeof saved === 'object') { const m = {}; for (const a in DEFAULT) m[a] = free(saved[a]) ? saved[a] : DEFAULT[a]; if (new Set(Object.values(m)).size === Object.keys(DEFAULT).length) map = m; } index();
  return { get map() { return map; }, name: a => label(map[a]), of: code => back[code] || ALSO[code] || null,
    /** gives the key to this action; the action that had it takes the old key, so nothing is ever without one */
    set(a, code) { if (!(a in DEFAULT) || !free(code)) return false; const other = back[code]; if (other && other !== a) map[other] = map[a]; map[a] = code; index(); changed({ ...map }); return true; },
    reset() { map = { ...DEFAULT }; index(); changed(null); } };
}

// "Bug or idea": one text box in the settings, and our answer in the same place. Works with the small server in server/desk; without it the game only says that it could not be sent.
import { gameFacts } from './events.js?v=546';
const HOST = /[?&]desk=(http:\/\/(?:localhost|127\.0\.0\.1):\d+)/.exec(location.search)?.[1] || 'https://sculta-desk.temp66081.workers.dev', KEY = 'sr:desk';
export const PROMISE = 'We read every report within 24 hours and answer here. Bugs come first; good ideas go into a next update.';
const WORDS = { new: 'Sent, not read yet', looking: 'We are looking into it', fixed: 'Fixed', planned: 'Planned', 'not a bug': 'Not a bug', no: 'Not planned' };
const WHY = { often: 'That was a lot at once. Please try again in ten minutes.', text: 'Please write a little more: what happened, and where.', closed: 'Reports are closed right now. Please try again later.', full: 'Too many reports today. Please try again tomorrow.' };
const ids = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]').filter(x => typeof x === 'string').slice(0, 20); } catch { return []; } };
let extra = [];
const call = async (path, o) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(HOST + path, { ...o, signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); return await r.json(); } finally { clearTimeout(t); } };
/** Sends one report. Gives '' when it arrived, else why not. */
export async function deskSend(kind, text) {
  if (String(text).trim().length < 8) return WHY.text;
  let f = {}; try { const x = gameFacts(); f = { build: x.build, track: x.track, car: x.car, drive: x.drive, online: x.online, fps: x.fps, mode: x.mode }; } catch { /* the text matters */ }
  try { const r = await call('/new', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...f, kind, text: String(text).slice(0, 600) }) }); if (!r.id) return WHY[r.error] || 'It could not be sent. Please try again later.'; extra = [r.id, ...extra]; try { localStorage.setItem(KEY, JSON.stringify([r.id, ...ids()].slice(0, 20))); } catch { /* until the page closes */ } return ''; } catch { return 'No connection. Your text is still here; please try again.'; }
}
/** What this device has sent, newest first, with our answers. null = could not ask. */
export async function deskMine() { const all = [...new Set([...extra, ...ids()])].slice(0, 20); if (!all.length) return []; try { return (await call('/mine?ids=' + all.join(','))).list.map(r => ({ kind: r.kind, text: r.text, state: r.state, says: WORDS[r.state] || r.state, reply: r.reply || '' })); } catch { return null; } }

const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
let kind = 'bug', draft = '';   // (what was typed stays when the window closes)
/** The page in the settings. */
export function deskPage() {
  const box = el('div', 'desk'), seg = el('div', 'seg'), area = el('textarea'), foot = el('div', 'dfoot'), go = el('button', 'dsend', 'Send'), msg = el('p', 'dmsg'), list = el('ul', 'dlist');
  seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'What is it?'); msg.setAttribute('role', 'status'); go.type = 'button'; area.maxLength = 600; area.rows = 4; area.value = draft; area.setAttribute('aria-label', 'Describe it'); area.oninput = () => { draft = area.value; msg.textContent = ''; };
  const pick = k => { kind = k; for (const b of seg.children) { const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } area.placeholder = k === 'bug' ? 'What happened, and where? For example: my car fell through the bridge on the second lap' : 'What would make the game better?'; };
  for (const [k, t] of [['bug', 'Bug'], ['idea', 'Idea']]) { const b = el('button', '', t); b.type = 'button'; b.dataset.k = k; b.onclick = () => pick(k); seg.append(b); }
  const show = async () => { const l = await deskMine(); if (!l) { list.replaceChildren(el('li', '', 'Your earlier reports cannot be loaded right now.')); return; } list.replaceChildren(...l.map(r => { const li = el('li'), s = el('b', r.state === 'fixed' || r.state === 'planned' ? 'good' : '', r.says); li.append(s, el('span', '', r.text)); if (r.reply) li.append(el('em', '', r.reply)); return li; })); };
  go.onclick = async () => { if (go.disabled) return; go.disabled = true; msg.textContent = 'Sending…'; const bad = await deskSend(kind, area.value); go.disabled = false; msg.textContent = bad || 'Thank you. The answer will be here.'; if (!bad) { area.value = draft = ''; show(); } };
  pick(kind); foot.append(go, msg); box.append(seg, area, foot, el('p', 'dsay', PROMISE), list); show(); return box;
}

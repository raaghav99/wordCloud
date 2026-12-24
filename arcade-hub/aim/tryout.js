// Shared by both try-out pages: the row of numbers during a game, the line that says what to do, and settings kept apart from the real games.
const get = Storage.prototype.getItem, put = Storage.prototype.setItem, mine = k => /^(c3|b4)-/.test(k) ? 'try-' + k : k;
Storage.prototype.getItem = function (k) { return get.call(this, mine(k)); }; Storage.prototype.setItem = function (k, v) { put.call(this, mine(k), v); };
/** list = [{ n, name, how: [with a mouse, with fingers] }], n 0 = as the game is now. change(n) is called at every switch */
export function tryout(list, change) {
  const q = +new URLSearchParams(location.search).get('style'), T = { n: list.some(s => s.n === q) ? q : 0 }, el = document.createElement('div'), touch = () => document.body.classList.contains('touch') || matchMedia('(pointer:coarse)').matches; el.id = 'try'; el.innerHTML = `<div><a href="${new URL('./', import.meta.url).href}" aria-label="All styles">‹</a>${list.map(s => `<button data-n="${s.n}" title="${s.name}">${s.n || 'Now'}</button>`).join('')}</div><p></p>`;
  const paint = () => { const s = list.find(s => s.n === T.n); document.body.dataset.style = s.n; for (const b of el.querySelectorAll('button')) b.classList.toggle('on', +b.dataset.n === s.n); el.lastElementChild.innerHTML = `<b>${s.name}</b> ${s.how[touch() ? 1 : 0]}`; };
  T.set = n => { T.n = n; const u = new URL(location.href); u.searchParams.set('style', n); history.replaceState(null, '', u.href); paint(); change(n); }; el.onclick = e => { const n = e.target.dataset?.n; if (n !== undefined) { e.target.blur(); T.set(+n); } }; T.paint = paint; document.body.append(el); paint(); return T;
}
/** straight into a game */
export const begin = id => { const t = setInterval(() => { if (document.body.classList.contains('ready')) { clearInterval(t); if (!/[?&]room=/.test(location.search)) document.getElementById(id)?.click(); } }, 60); };

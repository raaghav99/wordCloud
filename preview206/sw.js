// (205) Keeps the game's files on the device. The page itself is always asked for first, so an update arrives at once; every file with ?v= belongs to one version.
// Cars, pictures and three.js never change under the same name. If one ever does: count KEEP up.
const V = new URL(self.location).searchParams.get('v') || '0', HOME = new URL('./', self.location).pathname, CODE = 'p206-code-' + V, KEEP = 'p206-files-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('p206-') && k !== CODE && k !== KEEP) await caches.delete(k); await self.clients.claim(); })()));
const put = async (name, req, res) => { if (res.ok && res.status === 200 && res.type === 'basic') { const copy = res.clone(); try { await (await caches.open(name)).put(req, copy); } catch { /* the device is full: play without it */ } } return res; };
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== self.location.origin || r.headers.has('range') || u.pathname.startsWith(HOME + 'preview')) return;   // (on the live site another build stands in /preview/: not ours)
  if (r.mode === 'navigate') { if (u.pathname !== HOME && u.pathname !== HOME + 'index.html') return; e.respondWith(fetch(r).then(res => put(CODE, './', res)).catch(async () => (await caches.match('./', { cacheName: CODE })) || Response.error())); return; }
  const name = /\/(assets|vendor|ultra)\//.test(u.pathname) ? KEEP : u.searchParams.get('v') === V ? CODE : null; if (!name) return;
  e.respondWith(caches.match(r, { cacheName: name }).then(hit => hit || fetch(r).then(res => put(name, r, res))));
});

// The online rooms of Carrom and Brawl Arena: wss://<here>/<carrom|brawl>/<CODE>, one Durable Object per room. The games themselves are served elsewhere (Depth Arcade, GitHub Pages).
export { PlayRoom } from './room.js'; import { near } from './near.js';
const PATH = /^\/(carrom|brawl)\/([A-Za-z0-9]{4,8})$/, OK = /^https:\/\/raaghav99\.github\.io$|^https:\/\/depth-(arcade|carrom|brawl-arena)\.[a-z0-9-]+\.workers\.dev$|^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;
export default { async fetch(q, env) {
  const m = PATH.exec(new URL(q.url).pathname), from = q.headers.get('Origin'); if (!m) return new Response('Game rooms', { status: new URL(q.url).pathname === '/' ? 200 : 404 }); if (from && !OK.test(from)) return new Response('Not from here', { status: 403 }); if (q.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket upgrade', { status: 426 });
  return env.ROOMS.get(env.ROOMS.idFromName(`${m[1]}/${m[2].toUpperCase()}`), near(q)).fetch(q);
} };

// Sky Brawl on Cloudflare: the game's files (static assets) and one Durable Object per room at /room/<CODE> (WebSocket).
export { SkyRoom } from './room.js'; import { near } from '../rooms/near.js';
const CODE = /^[A-Z0-9]{4,8}$/, OK = /^https:\/\/raaghav99\.github\.io$|^https:\/\/depth-(skybrawl|arcade)\.[a-z0-9-]+\.workers\.dev$|^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;
export default { async fetch(q, env) {
  const u = new URL(q.url); if (u.pathname.startsWith('/room/')) { const c = u.pathname.slice(6).toUpperCase(), from = q.headers.get('Origin'); if (!CODE.test(c)) return new Response('Bad room code', { status: 400 }); if (from && !OK.test(from)) return new Response('Not from here', { status: 403 }); if (q.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket upgrade', { status: 426 }); return env.SKY_ROOM.get(env.SKY_ROOM.idFromName(c), near(q)).fetch(q); }
  return env.ASSETS.fetch(q);
} };

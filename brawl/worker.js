// Brawl Arena online server: one Durable Object per room at /room/<CODE> (WebSocket). The game itself is on GitHub Pages
// (depth-arcade/brawl/), which has no WebSocket server; anything else here redirects there.
export { BrawlRoom } from './room.js';

const CODE_RE = /^[A-Za-z0-9]{3,12}$/, GAME = 'https://raaghav99.github.io/wordCloud/depth-arcade/brawl/';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/room/')) {
      const code = url.pathname.slice(6);
      if (!CODE_RE.test(code)) return new Response('Bad room code', { status: 400 });
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket upgrade', { status: 426 });
      return env.BRAWL_ROOM.get(env.BRAWL_ROOM.idFromName(code.toUpperCase())).fetch(request);
    }
    const to = new URL(GAME); to.search = url.search; return Response.redirect(to.toString(), 302);
  },
};

// wss://<here>/room/<CODE> = Sky Brawl, wss://<here>/<carrom|brawl>/<CODE> = the others. The room Workers check origin, code and everything else.
export default { fetch(q, env) {
  const p = new URL(q.url).pathname; if (q.headers.get('Upgrade') === 'websocket') { if (p.startsWith('/room/')) return env.SKY.fetch(q); if (/^\/(carrom|brawl)\//.test(p)) return env.ROOMS.fetch(q); }
  return new Response('The way into the game rooms', { status: p === '/' ? 200 : 404 });
} };

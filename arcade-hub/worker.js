// Depth Arcade: the top games under one address (depth-arcade.<account>.workers.dev/<game>/). The files are static assets built by site/build.mjs;
// this only answers what is not a file. Online rooms stay with their own Workers (depth-skybrawl).
const GO = { sculta: 'https://sculta-racer.temp66081.workers.dev/', dogfight: 'https://depth-dogfight.temp66081.workers.dev/' };   // run at their own address (Dogfight is not on the front page; older links still work)
export default { async fetch(q, env) {
  const u = new URL(q.url), p = u.pathname.toLowerCase(), slug = p.split('/')[1];
  if (GO[slug]) { const t = new URL(GO[slug]); t.search = u.search; return Response.redirect(t.toString(), 302); }   // an invitation (?room=) comes along
  if (p !== u.pathname) { u.pathname = p; return Response.redirect(u.toString(), 302); }
  if (/\.[a-z0-9]+$/.test(p)) return new Response('Not found', { status: 404 });
  return Response.redirect(u.origin + '/', 302);
} };

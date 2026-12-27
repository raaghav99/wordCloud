// The head of the LIVE page only (previews stay hidden): search engines may list it, and a shared link shows a title, a sentence and a picture.
export const SITE = 'https://sculta-racer.temp66081.workers.dev/';
const TITLE = 'Sculta Racer: free 3D racing game, race your friends online';
const TEXT = 'Free 3D car racing in your browser. Drift, use nitro, race the computer or open a room and race your friends. Nothing to install, works on phone and computer.';
export function liveHead(html) {
  const out = html.replace(/<meta name="robots"[^>]*>\n?/, '').replace(/<title>[^<]*<\/title>/, `<title>${TITLE}</title>
<meta name="description" content="${TEXT}">
<link rel="canonical" href="${SITE}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Sculta Racer">
<meta property="og:title" content="Sculta Racer">
<meta property="og:description" content="Race your friends online. Free, in your browser.">
<meta property="og:url" content="${SITE}">
<meta property="og:image" content="${SITE}share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`);
  if (/noindex|\(preview/.test(out.slice(0, 3000)) || !out.includes('og:image')) throw new Error('live-head: the page looks different, the live head was not written');
  return out;
}

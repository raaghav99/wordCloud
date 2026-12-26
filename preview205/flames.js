// (205, owner: "make the fire come out of the No limit button") Real-looking flames behind and above one button, on a small canvas.
// The picture is worked out at under half size, 30 times a second and only while the button can be seen: about 0.3 ms each. Who asked the device for less motion gets one still picture.
const S = 64, NOISE = new Float32Array(S * S); { let r = 7; for (let i = 0; i < S * S; i++) { r = (r * 16807) % 2147483647; NOISE[i] = r / 2147483647; } }
const noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), at = (i, k) => NOISE[(k & 63) * S + (i & 63)]; return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v; };
const PX = 2.2, SIDE = 9;   // screen pixels per flame pixel; how far the fire reaches past the button's ends
export function flames(btn, still = false, above = null) {   // above: what stands over the button; the fire only just touches it, so its words stay readable
  const c = document.createElement('canvas'), x = c.getContext('2d'); if (!x) return null; c.className = 'flames'; c.setAttribute('aria-hidden', 'true'); btn.before(c); btn.classList.add('lit');
  let img = null, up = 0, w = 0, h = 0, seen = false, asked = false, last = -1e9, power = 1, want = 1; const sparks = [], me = { draws: 0, canvas: c };
  const fit = () => {
    const bw = btn.offsetWidth, bh = btn.offsetHeight; if (!bw || !bh) return; const gap = above ? btn.getBoundingClientRect().top - above.getBoundingClientRect().bottom : 40; up = Math.max(12, Math.min(48, gap + 7)); w = Math.max(8, Math.round((bw + 2 * SIDE) / PX)); h = Math.max(8, Math.round((bh + up) / PX));
    c.style.cssText = `left:${btn.offsetLeft - SIDE}px;top:${btn.offsetTop - up}px;width:${bw + 2 * SIDE}px;height:${bh + up}px`; if (c.width !== w || c.height !== h || !img) { c.width = w; c.height = h; img = x.createImageData(w, h); }
  };
  const draw = t => {
    const d = img.data; let o = 0;
    for (let j = 0; j < h; j++) { const y = 1 - (j + 0.5) / h, tip = Math.min(1, (j + 0.5) / (up / PX * 0.75)), foot = Math.min(1, (h - j) / 4);   // y: 0 at the foot of the button, 1 at the tips, where every flame has died down
      for (let i = 0; i < w; i++, o += 4) {
        const sway = (noise(i * 0.05 + 9, j * 0.06 + t * 1.7) - 0.5) * 9 * y, n = noise((i + sway) * 0.13, j * 0.075 + t * 4.6) * 0.62 + noise((i + sway) * 0.3 + 31, j * 0.17 + t * 8.2) * 0.38, end = Math.min(1, Math.min(i + 0.5, w - i - 0.5) / 7);
        const f = (n * 1.55 * power + 0.12 - y * 0.92 - (1 - tip) * 0.5) * end * foot; if (f <= 0) { d[o + 3] = 0; continue; }
        d[o] = 255; d[o + 1] = Math.min(238, 40 + f * 330); d[o + 2] = Math.max(0, Math.min(170, (f - 0.52) * 420)); d[o + 3] = Math.min(1, f * 4.5) * 245;
      } }
    x.putImageData(img, 0, 0); me.draws++;
    if (!still && sparks.length < 9 && Math.random() < 0.3 * power) sparks.push({ x: 4 + Math.random() * (w - 8), y: h * 0.55, v: 0.5 + Math.random() * 0.7, s: Math.random() * 7, a: 1 });
    for (let k = sparks.length - 1; k >= 0; k--) { const s = sparks[k]; s.y -= s.v; s.a -= 0.028; if (s.a <= 0 || s.y < 0) { sparks.splice(k, 1); continue; } x.fillStyle = `rgba(255,214,120,${s.a})`; x.fillRect(s.x + Math.sin(s.s + s.y * 0.25) * 2, s.y, 1, 1); }
  };
  const step = now => { asked = false; if (!seen) return; next(); if (now - last < 32) return; last = now; if (btn.disabled || !img) return; power += (want - power) * 0.15; draw(now / 1000); };
  const next = () => { if (!asked) { asked = true; requestAnimationFrame(step); } };
  new ResizeObserver(() => { fit(); if (still && img) draw(3); }).observe(btn);
  if (!still) { new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; if (seen) next(); }).observe(btn); for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) { btn.addEventListener(on, () => { want = 1.3; }); btn.addEventListener(off, () => { want = 1; }); } }
  return me;
}

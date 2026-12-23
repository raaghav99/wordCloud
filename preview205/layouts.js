// (205) places for the buttons on a phone. Used by the game (?layout=3) and by the page buttons.html, so both always show the same.
// Every button: [side, x, y, size, height?] in units of 1/390 of the screen height: x from that side (l, r) or from the middle (c), y from the bottom, to the edge of the button.
// zl / zr = the left and the right half of the screen steer; pad = slide the thumb sideways, how far decides how much; drift2 / brake2 = the same button once more for the other thumb.
export const HALVES = { name: 'Half and half', note: 'Hold the left half of the screen to go left, the right half to go right. The car drives by itself.', auto: true, b: { zl: 1, zr: 1, brake2: ['l', 8, 10, 76], drift2: ['l', 96, 10, 66], drift: ['r', 96, 10, 66], nitro: ['r', 8, 10, 76] } };
export const LAYOUTS = [
  { name: 'Today', note: 'What the game has now.', b: { left: ['l', 4, 8, 84], right: ['l', 100, 8, 84], gas: ['r', 4, 8, 84], brake: ['r', 100, 8, 84], nitro: ['r', 196, 8, 66], drift: ['r', 274, 8, 66] } },
  HALVES,
  { name: 'Big pedals', note: 'Gas and brake are tall like real pedals. Drift and nitro sit above the arrows.', b: { left: ['l', 4, 8, 92], right: ['l', 106, 8, 92], drift: ['l', 16, 112, 66], nitro: ['l', 118, 112, 66], gas: ['r', 4, 8, 84, 150], brake: ['r', 100, 8, 84, 110] } },
  { name: 'One arrow each', note: 'Left thumb goes left, right thumb goes right. The car drives by itself.', auto: true, b: { left: ['l', 4, 8, 112], right: ['r', 4, 8, 112], brake: ['l', 128, 8, 66], nitro: ['r', 128, 8, 66], drift2: ['l', 20, 132, 66], drift: ['r', 20, 132, 66] } },
  { name: 'Thumb arc', note: 'Everything lies on a circle around your right thumb.', b: { left: ['l', 4, 8, 88], right: ['l', 104, 8, 88], gas: ['r', 4, 8, 96], brake: ['r', 112, 4, 68], drift: ['r', 92, 84, 66], nitro: ['r', 14, 116, 66] } },
  { name: 'Left-handed', note: 'Pedals on the left, arrows on the right.', b: { gas: ['l', 4, 8, 92], brake: ['l', 106, 8, 76], nitro: ['l', 12, 112, 66], drift: ['l', 92, 96, 66], left: ['r', 104, 8, 88], right: ['r', 4, 8, 88] } },
  { name: 'Higher up', note: 'For big hands: all buttons are higher, nothing in the corners.', b: { left: ['l', 14, 70, 84], right: ['l', 110, 70, 84], drift: ['l', 62, 4, 60], gas: ['r', 14, 70, 88], brake: ['r', 114, 56, 70], nitro: ['r', 26, 4, 60] } },
  { name: 'Small and clear', note: 'Small buttons in the corners, most of the road stays free.', b: { left: ['l', 4, 4, 64], right: ['l', 78, 4, 64], gas: ['r', 4, 4, 68], brake: ['r', 80, 4, 56], drift: ['r', 76, 68, 52], nitro: ['r', 10, 80, 52] } },
  { name: 'Slide to steer', note: 'Put your left thumb on the bar and slide it. A little is a gentle bend, far is a sharp one.', b: { pad: ['l', 4, 14, 220, 76], gas: ['r', 4, 8, 92], brake: ['r', 106, 8, 72], drift: ['r', 92, 90, 64], nitro: ['r', 14, 110, 64] } },
  { name: 'Joystick', note: 'A round stick on the left, pedals on the right.', b: { pad: ['l', 12, 14, 136, 136], gas: ['r', 4, 8, 92], brake: ['r', 106, 8, 72], drift: ['r', 92, 90, 64], nitro: ['r', 14, 110, 64] } },
  { name: 'Joystick, easy', note: 'The stick steers and the car drives by itself. Your right thumb only has the fun buttons.', auto: true, b: { pad: ['l', 12, 14, 136, 136], nitro: ['r', 6, 10, 100], drift: ['r', 116, 8, 80], brake: ['r', 74, 116, 60] } },
  { name: 'Tilt with pedals', note: 'Turn the phone to steer. Thumbs only do pedals.', tilt: true, b: { brake: ['l', 6, 10, 104], drift: ['l', 20, 124, 70], gas: ['r', 6, 10, 104], nitro: ['r', 20, 124, 70] } },
  { name: 'Tilt, almost empty', note: 'Turn the phone to steer, the car drives by itself. Only three buttons.', tilt: true, auto: true, b: { brake: ['l', 6, 10, 88], drift: ['r', 104, 10, 80], nitro: ['r', 6, 10, 88] } },
  { name: 'Four fingers', note: 'Thumbs steer and brake, first fingers do drift and nitro at the upper corners.', b: { left: ['l', 4, 8, 88], right: ['l', 104, 8, 88], drift: ['l', 4, 176, 74], gas: ['r', 4, 8, 92], brake: ['r', 106, 8, 80], nitro: ['r', 4, 176, 74] } },
  { name: 'Arrows and one big nitro', note: 'Both arrows left, the car drives by itself, a big nitro button right.', auto: true, b: { left: ['l', 4, 8, 96], right: ['l', 110, 8, 96], nitro: ['r', 4, 8, 118], drift: ['r', 132, 8, 78], brake: ['r', 112, 98, 60] } },
];
const px = v => `calc(${v} * var(--lu))`, EDGE = { l: 'max(8px, env(safe-area-inset-left))', r: 'max(8px, env(safe-area-inset-right))' };
// where a button goes, as CSS
export function place([side, x, y, w, h = w]) {
  const o = { position: 'fixed', width: px(w), height: px(h), bottom: `calc(${px(y)} + env(safe-area-inset-bottom))`, 'border-radius': h === w ? '50%' : px(Math.min(w, h) * 0.32), left: 'auto', right: 'auto', margin: '0', display: 'grid', 'place-items': 'center' };
  if (side === 'l') o.left = `calc(${EDGE.l} + ${px(x)})`; else if (side === 'r') o.right = `calc(${EDGE.r} + ${px(x)})`; else o.left = `calc(50% + ${px(x)})`; return o;
}

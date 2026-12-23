// Who looks how: body, own hair, own weapon, colours. Bodies are KayKit figures (CC0); hair and weapons are made here.
import * as THREE from 'three';
import { mergeGeometries } from './lib/utils/BufferGeometryUtils.js';

const UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3(), Q = new THREE.Quaternion();
/** gives every corner of g one colour; hair = 1 marks what turns to gold, glow = 1 what shines by itself */
export function tint(g, hex, { hair = 0, glow = 0 } = {}) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 4), b = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { a.set([c.r, c.g, c.b, 1], i * 4); b.set([hair, glow], i * 2); }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.setAttribute('aTint', new THREE.BufferAttribute(a, 4)); g.setAttribute('aKind', new THREE.BufferAttribute(b, 2)); return g;
}
const HEAD = [0, 1.72, -0.02];
/** one lock of hair: starts on the head in direction (x, y, z), length l, thickness r, bend pulls the tip */
function lock(x, y, z, l, r, bend = [0, 0, 0], flat = 0.62) {
  const g = new THREE.ConeGeometry(r, l, 7, 5).translate(0, l / 2, 0), p = g.attributes.position; D.set(x, y, z).normalize(); Q.setFromUnitVectors(UP, D); g.scale(1, 1, flat);
  g.applyQuaternion(Q).translate(HEAD[0] + D.x * 0.36, HEAD[1] + D.y * 0.36, HEAD[2] + D.z * 0.36);
  for (let i = 0; i < p.count; i++) { const k = Math.max(0, ((p.getX(i) - HEAD[0]) * D.x + (p.getY(i) - HEAD[1]) * D.y + (p.getZ(i) - HEAD[2]) * D.z - 0.36) / l), q = k * k; p.setXYZ(i, p.getX(i) + bend[0] * q, p.getY(i) + bend[1] * q, p.getZ(i) + bend[2] * q); }
  g.computeVertexNormals(); return g;
}
const HAIR = {
  spiky: () => [lock(0, 1, 0.15, 0.72, 0.26, [0, 0.05, -0.16]), lock(0.42, 0.95, 0.1, 0.62, 0.24, [0.14, 0.02, -0.1]), lock(-0.42, 0.95, 0.1, 0.62, 0.24, [-0.14, 0.02, -0.1]), lock(0.85, 0.55, -0.05, 0.56, 0.24, [0.1, 0.12, -0.12]), lock(-0.85, 0.55, -0.05, 0.56, 0.24, [-0.1, 0.12, -0.12]), lock(0, 0.8, -0.65, 0.7, 0.28, [0, 0.12, -0.12]), lock(0.55, 0.45, -0.8, 0.6, 0.26, [0.1, 0.1, -0.14]), lock(-0.55, 0.45, -0.8, 0.6, 0.26, [-0.1, 0.1, -0.14]), lock(0, 0.05, -1, 0.5, 0.26, [0, 0.06, -0.12]), lock(0.8, -0.05, -0.6, 0.42, 0.2, [0.1, -0.02, -0.1]), lock(-0.8, -0.05, -0.6, 0.42, 0.2, [-0.1, -0.02, -0.1]),
    lock(0.12, 0.72, 0.85, 0.42, 0.17, [0.1, -0.12, 0.16]), lock(-0.24, 0.85, 0.85, 0.46, 0.17, [-0.16, -0.1, 0.14]), lock(0.45, 0.8, 0.78, 0.38, 0.15, [0.18, -0.06, 0.1])],
  long: () => [lock(0, -0.1, -1, 0.95, 0.4, [0, -0.75, 0.12], 0.8), lock(0.5, -0.15, -0.85, 0.85, 0.3, [0.08, -0.7, 0.14]), lock(-0.5, -0.15, -0.85, 0.85, 0.3, [-0.08, -0.7, 0.14]), lock(0.95, 0.1, 0.12, 0.66, 0.17, [-0.02, -0.62, 0.06]), lock(-0.95, 0.1, 0.12, 0.66, 0.17, [0.02, -0.62, 0.06]), lock(0.1, 0.7, 0.88, 0.44, 0.2, [0.1, -0.36, 0.06]), lock(-0.24, 0.7, 0.86, 0.46, 0.2, [-0.12, -0.38, 0.05]), lock(0.45, 0.62, 0.8, 0.42, 0.17, [0.16, -0.3, 0.02]), lock(0.1, 1, -0.05, 0.3, 0.1, [0.16, 0.05, 0.12])],
  swept: () => [lock(0.1, 1, 0.4, 0.5, 0.27, [0.05, -0.02, -0.3]), lock(-0.35, 0.95, 0.35, 0.52, 0.25, [-0.1, 0, -0.32]), lock(0.5, 0.85, 0.3, 0.48, 0.23, [0.1, 0, -0.3]), lock(0, 0.75, -0.7, 0.62, 0.3, [0, -0.02, -0.2]), lock(0.6, 0.35, -0.75, 0.52, 0.26, [0.05, -0.05, -0.16]), lock(-0.6, 0.35, -0.75, 0.52, 0.26, [-0.05, -0.05, -0.16]), lock(0, 0, -1, 0.46, 0.28, [0, -0.08, -0.1]), lock(-0.2, 0.8, 0.8, 0.3, 0.15, [-0.24, -0.16, 0.04])] };
HAIR.slick = () => [lock(0, 1, 0.3, 0.42, 0.34, [0, -0.1, -0.42]), lock(0.4, 0.9, 0.15, 0.42, 0.28, [0.02, -0.1, -0.4]), lock(-0.4, 0.9, 0.15, 0.42, 0.28, [-0.02, -0.1, -0.4]), lock(0, 0.7, -0.75, 0.5, 0.34, [0, -0.2, -0.14]), lock(0.55, 0.3, -0.8, 0.44, 0.28, [0, -0.2, -0.1]), lock(-0.55, 0.3, -0.8, 0.44, 0.28, [0, -0.2, -0.1]), lock(0, 0, -1, 0.42, 0.28, [0, -0.24, -0.02]), lock(0, 0.86, 0.72, 0.22, 0.13, [0, -0.16, 0.06])];
HAIR.snakes = () => [[0, 1, 0.1], [0.55, 0.9, 0.1], [-0.55, 0.9, 0.1], [0.95, 0.45, 0], [-0.95, 0.45, 0], [0.4, 0.7, -0.7], [-0.4, 0.7, -0.7], [0.75, 0.15, -0.7], [-0.75, 0.15, -0.7], [0, 0.35, -1], [0.3, 0.85, 0.6], [-0.3, 0.85, 0.6]].flatMap(([x, y, z], i) => { const d = new THREE.Vector3(x, y, z).normalize(), s = i % 2 ? 1 : -1, P = [0.3, 0.55, 0.8, 1.02].map((r, k) => new THREE.Vector3(HEAD[0] + d.x * r + Math.sin(k * 2.1 + i) * 0.1 * s, HEAD[1] + d.y * r + (k === 3 ? 0.1 : 0), HEAD[2] + d.z * r + (k > 1 ? 0.12 : 0))), e = P[3]; return [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 9, 0.082, 7), new THREE.SphereGeometry(0.135, 9, 7).scale(0.9, 0.72, 1.35).translate(e.x, e.y, e.z + 0.07)]; });
const plume = k => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[k * 0.24, 2.05, 0.4], [k * 0.4, 2.6, 0.25], [k * 0.6, 3, -0.25], [k * 0.75, 2.95, -0.85]].map(p => new THREE.Vector3(...p))), 14, 0.045, 6);
/** ribbon ends of a headband, blown to the back */
const band = hex => [tint(new THREE.TorusGeometry(0.52, 0.05, 6, 28).rotateX(Math.PI / 2 - 0.1).scale(1, 1.5, 1.0).translate(0, 1.9, -0.03), hex), tint(new THREE.BoxGeometry(0.1, 0.05, 0.7).rotateX(0.35).translate(0.1, 1.7, -0.82), hex), tint(new THREE.BoxGeometry(0.1, 0.05, 0.6).rotateX(0.7).translate(-0.06, 1.62, -0.74), hex)];
const scarf = hex => [tint(new THREE.TorusGeometry(0.3, 0.13, 7, 16).rotateX(Math.PI / 2).translate(0, 1.2, 0), hex)];

// weapons stand upright in the hand: grip at 0, blade along +y. c = the fighter's colour. A list for the right hand, and one for the left
const box = (w, h, d, x, y, z, r = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(r).translate(x, y, z), rod = (r, l, y, r2 = r, n = 8) => new THREE.CylinderGeometry(r2, r, l, n).translate(0, y, 0), ball = (r, x, y, z) => new THREE.SphereGeometry(r, 10, 8).translate(x, y, z);
const flat = (draw, d, bevel = 0.025) => { const s = new THREE.Shape(); draw(s); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 }).translate(0, 0, -d / 2).rotateY(Math.PI / 2); };
const blade = (l, w, y = 0.24, d = 0.06) => flat(s => { s.moveTo(-w, 0); s.lineTo(-w * 0.95, l * 0.8); s.lineTo(w * 0.2, l); s.lineTo(w, l * 0.78); s.lineTo(w, 0); }, d).translate(0, y, 0), STEEL = 0xdfe8f2, WOOD = 0x7a4b2b, GOLD = 0xffc94a, DARK = 0x2b2f45;
export const ARMS = {
  sword: c => [[tint(blade(1.45, 0.13), STEEL), tint(blade(1.2, 0.035, 0.3, 0.12), c, { glow: 0.7 }), tint(box(0.12, 0.1, 0.52, 0, 0.2, 0), GOLD), tint(rod(0.05, 0.44, 0), DARK), tint(ball(0.085, 0, -0.25, 0), c, { glow: 0.5 })]],
  hammer: c => [[tint(rod(0.06, 1.5, 0.35), WOOD), tint(box(0.5, 0.56, 0.98, 0, 1.2, 0), 0x9aa4b8), tint(box(0.56, 0.62, 0.14, 0, 1.2, 0.4), STEEL), tint(box(0.56, 0.62, 0.14, 0, 1.2, -0.4), STEEL), tint(box(0.53, 0.18, 0.6, 0, 1.2, 0), c, { glow: 0.8 }), tint(ball(0.09, 0, -0.42, 0), GOLD)]],
  axe: c => [[tint(rod(0.055, 1.8, 0.4), WOOD), tint(flat(s => { s.moveTo(0, -0.18); s.quadraticCurveTo(0.35, -0.2, 0.66, -0.58); s.quadraticCurveTo(0.86, 0, 0.66, 0.58); s.quadraticCurveTo(0.35, 0.2, 0, 0.18); }, 0.1).translate(0, 1.08, 0), STEEL), tint(flat(s => { s.moveTo(0, -0.12); s.lineTo(-0.34, 0); s.lineTo(0, 0.12); }, 0.1).translate(0, 1.08, 0), STEEL), tint(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 10).rotateZ(Math.PI / 2).translate(0, 1.08, 0), c, { glow: 0.8 }), tint(ball(0.08, 0, -0.52, 0), GOLD)]],
  spear: c => [[tint(rod(0.05, 2.5, 0.3), WOOD), tint(flat(s => { s.moveTo(-0.05, 0); s.lineTo(-0.17, 0.2); s.lineTo(0, 0.72); s.lineTo(0.17, 0.2); s.lineTo(0.05, 0); }, 0.05).translate(0, 1.55, 0), STEEL), tint(rod(0.09, 0.14, 1.5), GOLD), tint(rod(0.065, 0.3, 1.3), c, { glow: 0.6 }), tint(rod(0.08, 0.16, -0.95), GOLD)]],
  staffR: c => [[tint(rod(0.075, 2.5, 0.3), 0xc22f2f), tint(rod(0.095, 0.42, 1.4), GOLD, { glow: 0.3 }), tint(rod(0.095, 0.42, -0.8), GOLD, { glow: 0.3 }), tint(rod(0.08, 0.1, 0.3), c, { glow: 0.6 })]],
  daggers: c => { const one = () => [tint(blade(0.74, 0.1, 0.16, 0.05), STEEL), tint(blade(0.55, 0.03, 0.2, 0.1), c, { glow: 0.7 }), tint(box(0.1, 0.08, 0.32, 0, 0.13, 0), DARK), tint(rod(0.045, 0.3, 0), DARK)]; return [one(), one()]; },
  fists: c => { const one = () => [tint(new THREE.SphereGeometry(0.27, 12, 9).scale(1, 1.05, 1.1), 0x9aa4b8), tint(new THREE.CylinderGeometry(0.21, 0.27, 0.2, 10).translate(0, -0.22, 0), GOLD), tint(new THREE.TorusGeometry(0.255, 0.06, 6, 18), c, { glow: 0.9 }), ...[-0.12, 0, 0.12].map(z => tint(new THREE.ConeGeometry(0.07, 0.17, 6).translate(0, 0.3, z), STEEL))]; return [one(), one()]; },
  bow: c => { const g = new THREE.TorusGeometry(0.85, 0.055, 6, 22, 2.5).rotateZ(-1.25).translate(-0.5, 0, 0).rotateY(-Math.PI / 2); return [[], [tint(g, WOOD), tint(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 8).translate(0, 0, 0.35), c, { glow: 0.6 }), tint(new THREE.CylinderGeometry(0.014, 0.014, 1.62, 4).translate(0, 0, -0.23), 0xffffff)]]; },
  orb: c => [[tint(rod(0.05, 1.9, 0.25, 0.06), WOOD), tint(new THREE.TorusGeometry(0.24, 0.05, 6, 18, 4.6).rotateZ(-0.7).translate(0, 1.4, 0), GOLD), tint(new THREE.IcosahedronGeometry(0.17, 1).translate(0, 1.4, 0), c, { glow: 1 })]] };
/** one shape per hand, joined */
export const armsOf = (id, c) => ARMS[id](c).map(l => l.length ? mergeGeometries(l) : null);

const hsl = {}, shift = (from, to, h, s = 1, l = 1) => c => { c.getHSL(hsl); if (hsl.s > 0.2 && hsl.h >= from && hsl.h <= to) c.setHSL(h, Math.min(1, hsl.s * s), Math.min(1, hsl.l * l)); };
/** drop = parts of the body file to leave away; paint = changes the colours of its picture */
export const LOOKS = {
  kai: { model: 'rogue', drop: /Cape/, hair: 'spiky', hairColor: 0x33283f, extra: () => [...band(0xe23b3b), ...scarf(0x2f6fe0)], paint: shift(0.3, 0.52, 0.045, 1.25, 1.5) },
  yuki: { model: 'mage', drop: /Hat|Cape/, hair: 'long', hairColor: 0xf2a8cf, extra: () => [], paint: shift(0.6, 0.8, 0.56, 0.85, 1.7) },
  leo: { model: 'knight', drop: /Helmet/, hair: 'swept', hairColor: 0xdfe6f2, extra: () => scarf(0x3b4a9e), paint: shift(0.95, 1, 0.62) },
  wukong: { model: 'rogue', drop: /Cape/, hair: 'swept', hairColor: 0xb4602a, extra: () => [tint(new THREE.TorusGeometry(0.53, 0.06, 6, 28).rotateX(Math.PI / 2 - 0.1).scale(1, 1.6, 1).translate(0, 1.93, -0.03), GOLD, { glow: 0.3 }), tint(ball(0.1, 0, 1.98, 0.52), 0xe23b3b, { glow: 0.4 }), ...[-1, 1].flatMap(k => [tint(new THREE.SphereGeometry(0.17, 10, 8).scale(0.5, 1, 1).translate(k * 0.56, 1.72, -0.02), 0xf0b98a), tint(plume(k), 0xe23b3b)]), tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.55, -0.25], [0, 0.5, -0.7], [0.1, 0.8, -1.05], [0.05, 1.2, -1], [0, 1.3, -0.8]].map(p => new THREE.Vector3(...p))), 14, 0.065, 7), 0xb4602a)], paint: shift(0.3, 0.52, 0.12, 1.5, 1.7) },
  thor: { model: 'barbarian', drop: /Hat/, hair: 'long', hairColor: 0xf3c552, extra: () => [tint(new THREE.SphereGeometry(0.58, 18, 9, 0, 6.283, 0, 1.25).scale(1, 0.95, 1.02).translate(0, 1.82, -0.04), 0xb9c4d6), tint(new THREE.TorusGeometry(0.55, 0.05, 6, 28).rotateX(Math.PI / 2 - 0.05).translate(0, 1.96, -0.03), GOLD), ...[-1, 1].flatMap(k => [0, 1, 2].map(i => tint(flat(s => { s.moveTo(-0.09, 0); s.quadraticCurveTo(-0.16, 0.3, 0, 0.62 - i * 0.12); s.quadraticCurveTo(0.12, 0.3, 0.09, 0); }, 0.04).rotateX(-0.35 - i * 0.42).rotateZ(-k * 0.22).translate(k * 0.57, 2.02 - i * 0.05, -0.05 - i * 0.07), 0xffffff)))], paint: shift(0.5, 0.65, 0.6, 1.1, 0.9) },
  dracula: { model: 'knight', drop: /Helmet/, hair: 'slick', hairColor: 0x231d2e, extra: () => [...[-1, 1].map(k => tint(flat(s => { s.moveTo(-0.3, 0); s.lineTo(-0.36, 0.5); s.lineTo(0.06, 0.3); s.lineTo(0.2, 0); }, 0.05).rotateY(k * 0.35).rotateZ(-k * 0.3).translate(k * 0.2, 1.04, -0.16), 0xb3122e)), tint(ball(0.09, 0, 1.12, 0.36), 0xff3b5c, { glow: 0.6 })], paint: c => { c.getHSL(hsl); if (hsl.s > 0.25 && (hsl.h > 0.9 || hsl.h < 0.02)) c.setHSL(0.97, 0.75, hsl.l * 0.62); else if (hsl.s < 0.25 && hsl.l > 0.2) c.setHSL(0.72, 0.16, hsl.l * 0.42); } },
  medusa: { model: 'mage', drop: /Hat|Cape/, hair: 'snakes', hairColor: 0x46b85f, extra: () => [tint(new THREE.TorusGeometry(0.52, 0.045, 6, 28).rotateX(Math.PI / 2 - 0.1).scale(1, 1.4, 1).translate(0, 1.93, -0.03), GOLD, { glow: 0.3 }), tint(ball(0.08, 0, 1.98, 0.52), 0x62e07a, { glow: 0.8 })], paint: shift(0.6, 0.8, 0.41, 0.8, 1.1) },
  raizo: { model: 'rogue_hooded', drop: /none/, extra: () => [...scarf(0xd7263d), tint(new THREE.BoxGeometry(0.16, 0.05, 1).rotateX(0.3).translate(0.12, 1.24, -0.74), 0xd7263d), tint(new THREE.BoxGeometry(0.14, 0.05, 0.8).rotateX(0.6).translate(-0.1, 1.12, -0.62), 0xb01c30)], paint: shift(0.3, 0.52, 0.74, 0.7, 0.75) },
  finn: { model: 'rogue_hooded', drop: /none/, extra: () => [tint(flat(s => { s.moveTo(-0.07, 0); s.quadraticCurveTo(-0.16, 0.4, 0.02, 0.85); s.quadraticCurveTo(0.12, 0.4, 0.07, 0); }, 0.03).rotateX(-0.6).translate(0.42, 2.1, -0.1), 0xffd23f)], paint: shift(0.3, 0.52, 0.3, 0.72, 1.15) },
  iris: { model: 'mage', drop: /none/, hair: 'long', hairColor: 0x6a3fb0, extra: () => [], paint: shift(0.6, 0.8, 0.77, 1.1, 1.05) },
  nyx: { model: 'rogue', drop: /none/, hair: 'swept', hairColor: 0x1f5963, extra: () => [tint(new THREE.TorusGeometry(0.5, 0.075, 6, 26, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI).scale(1, 1.6, 1).translate(0, 1.5, 0.03), 0x21303f)], paint: shift(0.3, 0.52, 0.49, 0.9, 0.85) },
  goddess: { model: 'mage', drop: /Hat/, hair: 'long', hairColor: 0xffe08f, extra: () => [tint(new THREE.TorusGeometry(0.4, 0.035, 6, 26).rotateX(1.35).translate(0, 2.5, -0.1), 0xfff0b0, { glow: 1 })], paint: c => { c.getHSL(hsl); if (hsl.h > 0.6 && hsl.h < 0.8 && hsl.s > 0.2) c.setHSL(0.12, 0.5, Math.min(0.97, 0.72 + hsl.l * 0.6)); } },
  elder: { model: 'barbarian', drop: /Hat|Cape/, extra: () => [], paint: shift(0.5, 0.65, 0.28, 0.7, 1) },
  smith: { model: 'barbarian', drop: /Cape/, extra: () => [] },
  mira: { model: 'rogue', drop: /Cape/,  extra: () => [], paint: shift(0.3, 0.52, 0.92, 0.9, 1.7) },
  garron: { model: 'rogue_hooded', drop: /none/, extra: () => [], paint: shift(0.3, 0.52, 0.0, 0.9, 0.9) },
  guard: { model: 'knight', drop: /none/, extra: () => [] },
  bones: { model: 'skeleton_warrior', drop: /none/, extra: () => [] },
  bonesR: { model: 'skeleton_rogue', drop: /none/, extra: () => [] },
  bonesM: { model: 'skeleton_mage', drop: /none/, extra: () => [] } };
export const hairOf = l => l.hair ? HAIR[l.hair]().map(g => tint(g, l.hairColor, { hair: 1 })) : [];
export { mergeGeometries };

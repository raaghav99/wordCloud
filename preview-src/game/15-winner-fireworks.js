// (preview 24, owner: "when you win, not a trophy picture: keep the camera circling the car, add a crown / something") WIN CELEBRATION:
// a gold crown pops up over your car, floats and turns slowly, and fireworks burst in the sky around it for a few seconds,
// while the finish camera keeps circling the car. Only when you finish 1st; cleared on the next race.
const fwk = [makePool(260, 0xffd54f, true, null), makePool(260, 0x4fc3ff, true, null), makePool(260, 0xff5c8a, true, null)];
for (const P of fwk) P.grav = -5;
const WIN = { on: false, t: 0, next: 0, place: 0, crown: null, glow: null, bursts: 0, crowns: {} };
// (owner: "1st, 2nd, 3rd a different crown each; everyone else: just the car orbit")
// 1st: tall gold crown, 5 points with balls and coloured gems, warm halo (+ fireworks)
// 2nd: silver crown, 4 points, blue gems, cool halo     3rd: bronze crown, low band with 6 small points, no gems, faint halo
const CROWN = {
  1: { color: 0xffc83a, emis: 0x6a4200, spikes: 5, h: 0.32, r: 0.1, balls: true, gems: [0xff2850, 0x2a7bff, 0x22e08a, 0xff2850, 0x2a7bff], halo: [255, 200, 80], haloK: 1, size: 1.5 },
  2: { color: 0xdfe6ee, emis: 0x2a3440, spikes: 4, h: 0.28, r: 0.1, balls: true, gems: [0x3a8bff, 0x3a8bff, 0x3a8bff, 0x3a8bff], halo: [190, 220, 255], haloK: 0.75, size: 1.4 },
  3: { color: 0xc9773a, emis: 0x3a1a05, spikes: 6, h: 0.16, r: 0.07, balls: false, gems: [], halo: [255, 160, 90], haloK: 0.5, size: 1.35 },
};
function makeCrown(place) {
  const C = CROWN[place], g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: C.color, metalness: 1, roughness: 0.25, emissive: C.emis, emissiveIntensity: 0.6, side: THREE.DoubleSide });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.26, 24, 1, true), gold); g.add(band);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 32).rotateX(Math.PI / 2), gold); rim.position.y = -0.13; g.add(rim);
  const top = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 32).rotateX(Math.PI / 2), gold); top.position.y = 0.13; g.add(top);
  for (let i = 0; i < C.spikes; i++) {
    const a = i / C.spikes * Math.PI * 2, x = Math.cos(a) * 0.4, z = Math.sin(a) * 0.4;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(C.r, C.h, 8), gold); spike.position.set(x, 0.13 + C.h / 2, z); g.add(spike);
    if (C.balls) { const ball = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), gold); ball.position.set(x, 0.15 + C.h, z); g.add(ball); }
  }
  C.gems.forEach((col, i) => {
    const a = (i + 0.5) / C.gems.length * Math.PI * 2;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.8, roughness: 0.1 }));
    gem.position.set(Math.cos(a) * 0.41, 0, Math.sin(a) * 0.41); g.add(gem);
  });
  g.visible = false; scene.add(g);
  // a soft halo behind the crown (always faces the camera)
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32), [R, G, B] = C.halo;
  gr.addColorStop(0, `rgba(${R},${G},${B},0.9)`); gr.addColorStop(0.4, `rgba(${R},${G},${B},0.35)`); gr.addColorStop(1, `rgba(${R},${G},${B},0)`); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.set(2.4, 2.4, 1); glow.visible = false; scene.add(glow);
  return WIN.crowns[place] = { g, glow, C };
}
function winStart(place) {
  if (WIN.on || !(place >= 1 && place <= 3)) return;
  const k = WIN.crowns[place] || makeCrown(place);
  WIN.top = player.mesh ? new THREE.Box3().setFromObject(player.mesh).max.y : 1.2; WIN.on = true; WIN.place = place; WIN.crown = k.g; WIN.glow = k.glow; WIN.C = k.C; WIN.t = 0; WIN.next = 0.35; WIN.bursts = place === 1 ? 0 : 99;   // fireworks for the winner only
}
function winStop() { WIN.on = false; if (WIN.crown) WIN.crown.visible = WIN.glow.visible = false; }
function firework(x, y, z) {
  const P = fwk[(Math.random() * fwk.length) | 0], n = 70, v = 7 + Math.random() * 3;
  for (let i = 0; i < n; i++) {   // an even sphere of sparks
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), k = v * (0.85 + Math.random() * 0.3);
    emit(P, x, y, z, Math.cos(a) * r * k, u * k, Math.sin(a) * r * k, 1.1 + Math.random() * 0.5, 0.42, -0.25);
  }
}
function winStep(dt) {
  for (const P of fwk) updPool(P, dt);
  if (!WIN.on) return;
  if (state.mode !== 'finished') { winStop(); return; }
  WIN.t += dt;
  const t = WIN.t, pop = t < 0.6 ? 1 - Math.pow(1 - t / 0.6, 3) * Math.cos(t / 0.6 * 4) : 1;   // pops up with a little overshoot
  const cy = WIN.top + 0.55 + Math.sin(t * 2.2) * 0.1 + (1 - Math.min(1, t / 0.6)) * -0.6;   // just over the roof
  WIN.crown.visible = WIN.glow.visible = true;
  const M = player.mesh ? player.mesh.position : player, ox = M.x, oz = M.z;   // follows the drawn car (it still rolls on after the flag)
  WIN.crown.position.set(ox, cy, oz); WIN.crown.rotation.set(Math.sin(t * 1.3) * 0.08, t * 1.4, 0); WIN.crown.scale.setScalar(Math.max(0.01, pop) * WIN.C.size);
  WIN.glow.position.set(ox, cy + 0.12, oz); WIN.glow.material.opacity = Math.min(1, t / 0.6) * (0.7 + Math.sin(t * 3) * 0.15) * WIN.C.haloK;
  if (WIN.bursts < 14 && t >= WIN.next) {   // ~14 bursts over the first ~9 s, around and above the car
    let dx = ox - camera.position.x, dz = oz - camera.position.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;   // in the sky beyond the car, where the circling camera looks
    const r = 14 + Math.random() * 10, side = (Math.random() - 0.5) * 16;
    firework(ox + dx * r - dz * side, 7 + Math.random() * 5, oz + dz * r + dx * side);
    WIN.bursts++; WIN.next = t + 0.45 + Math.random() * 0.5; if (WIN.bursts < 4) beep(500 + Math.random() * 300, 0.08);
  }
}


// ---------- effects: particles + skid marks ----------
// particle textures: Kenney Particle Pack (CC0), four sprites per 512 px atlas. The picture's brightness is the density (it is black around the puff).
const fxLoader = new THREE.TextureLoader(), fxTex = {};
const fxAtlas = name => fxTex[name] || (fxTex[name] = (() => { const t = fxLoader.load('../preview202/assets/fx/' + name + '.png'); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; })());
function makePool(n, color, additive, atlas, fixedTile = -1) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3).fill(-999), size = new Float32Array(n), alpha = new Float32Array(n);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const seed = new Float32Array(n).map(() => Math.random()); geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));   // a fixed random number per particle (the puff's rotation / noise: must not change as it moves)
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uScale: { value: 400 }, uMap: { value: atlas ? fxAtlas(atlas) : null }, uTile: { value: fixedTile } },
    vertexShader: 'attribute float aSize; attribute float aAlpha; attribute float aSeed; varying float vA; varying float vS; uniform float uScale; void main(){ vA=aAlpha; vS=aSeed; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(aSize*uScale/max(0.5,-mv.z), 256.0); gl_Position=projectionMatrix*mv; }',
    fragmentShader: atlas ? 'uniform vec3 uColor; uniform sampler2D uMap; uniform float uTile; varying float vA; varying float vS; void main(){ vec2 q=gl_PointCoord-0.5; if(dot(q,q)>0.25) discard; float ang=vS*6.28318, c=cos(ang), s=sin(ang); q=mat2(c,-s,s,c)*q*0.98; vec2 uv=q+0.5; float tile=uTile>=0.0?uTile:floor(fract(vS*7.31)*4.0); vec2 o=vec2(mod(tile,2.0),floor(tile/2.0)); vec3 t=texture2D(uMap,(clamp(uv,0.0,1.0)+o)*0.5).rgb; float d=max(t.r,max(t.g,t.b)); float a=min(1.0,d*vA*1.6); if(a<0.012) discard; gl_FragColor=vec4(uColor*(0.72+0.5*d),a); }'
      : additive ? 'uniform vec3 uColor; varying float vA; varying float vS; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d)*vA; if(a<0.01) discard; gl_FragColor=vec4(uColor,a); }'
      : 'uniform vec3 uColor; varying float vA; varying float vS; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); } void main(){ vec2 q=gl_PointCoord-0.5; float c=cos(vS*6.28), s=sin(vS*6.28); q=mat2(c,-s,s,c)*q; float d=length(q)*2.0; float t=n(q*5.0+vS*20.0)*0.6+n(q*11.0+vS*7.0)*0.4; float a=smoothstep(1.0,0.15,d+ (t-0.5)*0.9)*vA*1.15; if(a<0.01) discard; vec3 col=uColor*(0.78+0.3*t); gl_FragColor=vec4(col,a); }'
  });
  const obj = new THREE.Points(geo, mat); obj.frustumCulled = false; scene.add(obj);
  return { n, pos, size, alpha, seed, geo, mat, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), grow: new Float32Array(n), base: new Float32Array(n), by: new Uint8Array(n), head: 0, grav: 0, obj, live: 0 };
}
const spray = makePool(700, 0xc3ccd6, false, 'smoke'); spray.fade = 0.2;   // (205) rain: water off the tyres, a thin veil and not white balls
function wheelSpray(x, z, fx, fz, sp, back) {   // from both rear wheels, at speed
  const n = Math.min(2, sp / 32), v = sp * 0.35;
  for (const wx of [-1, 1]) for (let k = 0; k < n; k++) { const b = back + Math.random() * sp * 0.017, w = wx * 0.95 + (Math.random() - 0.5) * 0.5; emit(spray, x - fx * b - fz * w, 0.25, z - fz * b + fx * w, fx * v + (Math.random() - 0.5) * 3, 1 + Math.random() * 2, fz * v + (Math.random() - 0.5) * 3, 0.5 + Math.random() * 0.35, 0.8, 3.4); }
}
// (205) the desert: every car pulls a trail of sand behind it. The clouds of dust take the colour of the ground
const trail = makePool(900, 0xc98458, false, 'smoke'); trail.fade = 0.20; trail.mat.uniforms.uColor.value.setRGB(0.90, 0.64, 0.47);   // (this shader writes its colour to the screen as it is)
function sandTrail(o, x, z, fx, fz, sp, back, dt) {
  if (!track.theme.dust || track.weather === 'rain' || sp < 16) return;
  o.sandAcc = (o.sandAcc || 0) + dt * 130 * Math.min(1, sp / 60); const n = Math.min(6, Math.floor(o.sandAcc)); o.sandAcc -= n;
  for (let k = 0; k < n; k++) { const b = back + Math.random() * sp * 0.03, w = (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 0.4); emit(trail, x - fx * b - fz * w, 0.25, z - fz * b + fx * w, fx * sp * 0.10 + 1.6 + (Math.random() - 0.5) * 2, 0.5 + Math.random() * 1.1, fz * sp * 0.10 + 1 + (Math.random() - 0.5) * 2, 1.0 + Math.random() * 0.7, 1.7, 5.2); }
}
const weedHit = (x, y, z) => { twigs(); buzz(20); for (let k = 0; k < 26; k++) emit(k % 2 ? rubber : trail, x + (Math.random() - 0.5) * 1.4, y + Math.random() * 0.8, z + (Math.random() - 0.5) * 1.4, player.vx * (0.3 + Math.random() * 0.5) + (Math.random() - 0.5) * 9, 1.5 + Math.random() * 5, player.vz * (0.3 + Math.random() * 0.5) + (Math.random() - 0.5) * 9, 0.9 + Math.random() * 0.5, k % 2 ? 0.11 : 0.8, k % 2 ? 0 : 2.4); };
const smoke = makePool(900, 0xe8e8e8, false, 'smoke'), dust = makePool(700, 0xb89c6c, false, 'smoke'), flame = makePool(400, 0xffa030, true, 'fire'), flameCore = makePool(300, 0xcfe6ff, true, 'fire', 3), spark = makePool(500, 0xffc35a, true, 'fire', 3);
spark.grav = -17;   // sparks fly out and fall in an arc
// (preview 20, owner's idea) tyre rubber: tiny dark crumbs thrown off the rear tyres in a slide; they fall, bounce on the road and roll to a stop
const rubber = makePool(320, 0x1a1a1a, false, null); rubber.grav = -14; rubber.bounce = true;
let smokeOf = 0;   // whose tyres make the smoke right now: 1 = you, 2 and up = the rivals, 32 and up = friends
function emit(P, x, y, z, vx, vy, vz, life, size, grow) {
  const i = P.head; P.head = (P.head + 1) % P.n;
  P.pos[i*3] = x; P.pos[i*3+1] = y; P.pos[i*3+2] = z; P.vel[i*3] = vx; P.vel[i*3+1] = vy; P.vel[i*3+2] = vz;
  P.life[i] = P.max[i] = life; P.base[i] = size; P.grow[i] = grow; P.seed[i] = Math.random(); P.by[i] = smokeOf; P.seedDirty = true; P.live = 2;
}
// SMOKE GOES AROUND CARS (SM6). A puff only knew its own way, so the car behind drove right through it and it came out of the bodywork. Now a car parts the smoke like the air does:
// from 4 m before the nose a puff in the middle rises over the bonnet and the roof, one at the side is pushed past the doors. Never the smoke of the car's own tyres.
const inSmoke = Array.from({ length: 24 }, () => ({ x: 0, z: 0, fx: 1, fz: 0, id: 0 })); let inSmokeN = 0;
function carsInSmoke() {
  inSmokeN = 0; if (!smoke.live && !dust.live) return;
  const add = (x, z, h, id) => { if (inSmokeN >= inSmoke.length || Math.hypot(x - player.x, z - player.z) > 90) return; const c = inSmoke[inSmokeN++]; c.x = x; c.z = z; c.fx = Math.cos(h); c.fz = -Math.sin(h); c.id = id; };
  if (!player.fly && !player.flip && !player.out) add(player.x, player.z, player.h, 1);
  if (mp.on || mp.inRace) { let k = 0; for (const o of remotes.values()) { if (o.mesh.visible) add(o.mesh.position.x, o.mesh.position.z, o.mesh.rotation.y, 32 + k); k++; } }
  else ais.forEach((a, k) => { if (!a.out && !a.fly && a.mesh && a.mesh.visible) add(a.x, a.z, a.h, 2 + k); });
}
const ease = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
function smokeOver(P) {
  if (P.live && inSmokeN) for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0 || P.pos[i*3+1] > 2.6) continue;
    for (let q = 0; q < inSmokeN; q++) {
      const c = inSmoke[q]; if (c.id === P.by[i]) continue;
      const dx = P.pos[i*3] - c.x, dz = P.pos[i*3+2] - c.z; if (dx * dx + dz * dz > 42) continue;
      const f = dx * c.fx + dz * c.fz, s = dz * c.fx - dx * c.fz, w = Math.abs(s), r = Math.min(1.3, P.size[i] * 0.22); if (f < -2.6 || f > 6.3 || w > 1.05 + r * 0.8) continue;
      const near = ease((6.3 - f) / 3.8);
      if (w > 0.6) { const to = (s < 0 ? -1 : 1) * (w + (1.05 + r * 0.8 - w) * near) - s; P.pos[i*3] -= c.fz * to; P.pos[i*3+2] += c.fx * to; }
      else { const top = near * (0.8 + 0.5 * ease(2 - f) + r * 0.7); if (P.pos[i*3+1] < top) { P.pos[i*3+1] = top; if (P.vel[i*3+1] < 0.4) P.vel[i*3+1] = 0.4; } }
    }
  }
}
// NITRO FLAME: lights up red, burns blue with a violet-red edge once the oxygen-rich mix is going, and turns red again as it dies.
const nosBlue = makePool(400, 0x3f6bff, true, 'fire'), nosRed = makePool(400, 0xff2f2a, true, 'fire');
// o = the car's own record. Returns how blue the flame is now (0 = red, 1 = blue), or -1 when there is no flame
const NOS_IN = 0.4, NOS_OUT = 0.45;
function nosPhase(o, on, dt) {
  if (on) { o.nosT = (o.nosT || 0) + dt; o.nosOut = NOS_OUT * Math.min(1, o.nosT / 0.3); return clamp01((o.nosT - 0.15) / NOS_IN); }
  o.nosT = 0; if (!(o.nosOut > 0)) return -1;
  o.nosOut -= dt; return 0;
}
function nitroFlame(x, z, fx, fz, sx, sz, blue, power = 1) {
  const side = Math.random() < 0.5 ? -0.45 : 0.45, back = 2.35 + Math.random() * 0.5, sp = (12 + Math.random() * 8) * power;
  const px = x - fx * back + sx * side, pz = z - fz * back + sz * side, j = () => (Math.random() - 0.5) * 1.4;
  emit(Math.random() < blue * 0.8 ? nosBlue : nosRed, px, 0.32 + Math.random() * 0.06, pz, -fx * sp + j(), Math.random() * 0.8, -fz * sp + j(), 0.24, 0.95 * power, -0.35);
  if (blue > 0.3) emit(flameCore, px, 0.33, pz, -fx * (sp + 6), Math.random() * 0.4, -fz * (sp + 6), 0.13, 0.45, -0.35);
}
// (preview 13) a pool with no live particle is skipped: no loop, no upload of its buffers to the GPU, and not drawn at all. P.live counts down
// 2 -> 1 -> 0 so the frame after the last particle dies still uploads the cleared buffers once.
function updPool(P, dt) {
  if (!P.live) { P.obj.visible = false; return; }
  let alive = 0; P.obj.visible = true;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) { P.alpha[i] = 0; continue; }
    P.life[i] -= dt; const t = Math.max(0, P.life[i] / P.max[i]);
    if (P.grav) P.vel[i*3+1] += P.grav * dt;
    P.pos[i*3] += P.vel[i*3] * dt; P.pos[i*3+1] += P.vel[i*3+1] * dt; P.pos[i*3+2] += P.vel[i*3+2] * dt;
    if (P.bounce && P.pos[i*3+1] < 0.06) { P.pos[i*3+1] = 0.06; if (P.vel[i*3+1] < 0) P.vel[i*3+1] *= -0.35; P.vel[i*3] *= 0.75; P.vel[i*3+2] *= 0.75; }   // hits the road: a small bounce, rolls on slower
    P.size[i] = P.base[i] + P.grow[i] * (1 - t); P.alpha[i] = t * (P.fade || 0.7);
    if (P.life[i] <= 0) { P.alpha[i] = 0; P.pos[i*3+1] = -999; } else alive++;
  }
  P.live = alive ? 2 : P.live - 1;
  P.geo.attributes.position.needsUpdate = P.geo.attributes.aSize.needsUpdate = P.geo.attributes.aAlpha.needsUpdate = true;
  if (P.seedDirty) { P.geo.attributes.aSeed.needsUpdate = true; P.seedDirty = false; }
  P.mat.uniforms.uScale.value = renderer.domElement.height * 0.4;
}

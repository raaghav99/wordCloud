const SKID_N = 1400;
// (preview 20) skid marks: each tyre lays one continuous strip (a piece from where it was last frame to where it is now), tyre-wide,
// with soft edges; before, one fixed 1.3 m box per frame left dashes with gaps at speed (looked like black bricks).
const skidAlpha = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 4; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 32, 0);
  g.addColorStop(0, '#000'); g.addColorStop(0.25, '#bbb'); g.addColorStop(0.5, '#fff'); g.addColorStop(0.75, '#bbb'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 32, 4); return new THREE.CanvasTexture(c); })();
const skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.32, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0c0c, alphaMap: skidAlpha, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SKID_N);
skids.frustumCulled = false; skids.count = 0; scene.add(skids);
let skidHead = 0;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _s = new THREE.Vector3(1, 1, 1);
const skidLast = new Map(), _sv = new THREE.Vector3();
function addSkid(x, z, h, key) {
  const L = key != null && skidLast.get(key), now = simT;
  if (key != null) { if (L && now - L.t < 0.15 && Math.hypot(x - L.x, z - L.z) < 0.25) return; skidLast.set(key, { x, z, t: now }); }   // (too short a piece: wait)
  let len = 1.0;
  if (L && now - L.t < 0.15) { const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz); if (d < 6) { len = d + 0.06; h = Math.atan2(-dz, dx); x = (x + L.x) / 2; z = (z + L.z) / 2; } }   // joins the last point of this tyre
  _q.setFromAxisAngle(_up, h + Math.PI / 2); _s.set(1, 1, len); _m.compose(_sv.set(x, 0.075, z), _q, _s); _s.set(1, 1, 1);
  skids.setMatrixAt(skidHead, _m); skidHead = (skidHead + 1) % SKID_N;
  skids.count = Math.min(SKID_N, skids.count + 1); skids.instanceMatrix.needsUpdate = true;
}

// ---------- cars ----------
function nearestIdx(x, z, from, win = 20) {
  const { pts } = track;
  let best = from, bd = 1e12;
  for (let k = -win; k <= win; k++) {
    const i = (from + k + N) % N, dx = pts[i].x - x, dz = pts[i].z - z, d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return [best, Math.sqrt(bd)];
}

function prepWheels(model) {
  // w1..w4 = tyres, r1..r4 = rims, d1..d4 = brake discs, all three around the same centre. Each wheel becomes one shape (wheels.js) in its own pivot (steer) so it can spin around its centre.
  const found = {};
  model.traverse(o => { if (o.isMesh && /^[wrd][1-4]$/.test(o.name)) (found[o.name[1]] ||= []).push(o); });
  for (const set of Object.values(found)) {
    const main = set.find(m => m.name[0] === 'w') || set[0], piv = new THREE.Group(), parent = main.parent; let at = null;
    const parts = [main, ...set.filter(m => m !== main)].map(m => { m.updateMatrix(); m.geometry.computeBoundingBox(); const c = m.geometry.boundingBox.getCenter(new THREE.Vector3()), geo = m.geometry.clone().translate(-c.x, -c.y, -c.z); c.applyMatrix4(m.matrix); at ||= c; return { geo, mat: m.material, dz: c.z - at.z }; });
    for (const m of set) if (m !== main) m.parent.remove(m);
    main.geometry = wheelGeometry(parts, at.z < 0 ? -1 : 1); for (const q of parts) q.geo.dispose();
    main.position.set(0, 0, 0); main.quaternion.identity(); main.scale.set(1, 1, 1);
    piv.position.copy(at); piv.userData.wheel = true; piv.userData.front = at.x > 0;
    parent.add(piv); piv.add(main);
  }
}

// The car's paint is in its texture (red paint, blue sills, white stripes, black everything else). A few shader lines recolour
// those three while keeping the shading: red paint -> your colour, blue -> the accent colour (or your colour on Solid / Stripes),
// white stripes -> light / dark stripe colour (or your colour on Two-tone / Solid). Everything is done in linear colour.
function liveryMaterial(m, cal, chunk = 'map_fragment', liv = null) {   // (preview 15: chunk 'color_fragment' + the car's own uniforms = the same paint on the vertex-coloured light body)
  m.userData.liv = liv || { uLivMain: { value: new THREE.Color() }, uLivAcc: { value: new THREE.Color() }, uLivStr: { value: new THREE.Color() }, uLivStripe: { value: 1 }, uLivSill: { value: 1 }, uLivRef: { value: cal.ref }, uLivRefS: { value: cal.sill }, uLivBlue: { value: cal.blue } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.liv);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLivMain, uLivAcc, uLivStr; uniform float uLivStripe, uLivSill, uLivRef, uLivRefS, uLivBlue;')
      .replace(`#include <${chunk}>`, `#include <${chunk}>
      { vec3 c = diffuseColor.rgb; float w = min(c.g, c.b), lum = dot(c, vec3(0.299, 0.587, 0.114));
        float red = c.r - max(c.g, c.b), blue = c.b - max(c.r, c.g);
        float kRed = smoothstep(0.35, 0.60, red / (c.r + 0.02)) * smoothstep(0.004, 0.02, c.r);   // redness relative to brightness: dark (shaded) red paint counts too
        float kBlue = smoothstep(0.35, 0.60, blue / (c.b + 0.02)) * smoothstep(0.006, 0.03, c.b) * (1.0 - kRed) * uLivBlue;
        float kWhite = smoothstep(0.40, 0.60, w) * (1.0 - kRed) * (1.0 - kBlue);
        float kp = clamp(0.98 + 0.45 * ((c.r - w) / uLivRef - 1.0), 0.3, 1.4), ks = clamp(1.0 + 0.45 * ((c.b - w) / uLivRefS - 1.0), 0.3, 1.4);   // keep the shading, softer (the texture is uneven)
        vec3 paint = uLivMain * kp + vec3(w * 0.6);
        vec3 sill = mix(uLivMain, uLivAcc, uLivSill) * ks + vec3(w * 0.6);
        vec3 stripe = mix(uLivMain * 0.8, uLivStr, uLivStripe) * (lum / 0.93);
        c = mix(c, paint, kRed); c = mix(c, sill, kBlue); c = mix(c, stripe, kWhite);
        diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'livery-' + chunk;   // one program for every car: the calibration is in uniforms
}
// paint a car: main colour, livery (index into LIVERIES) and accent colour (hex)
function setLook(car, main, livery, accent, stripe) {
  const style = (LIVERIES[livery] || LIVERIES[0])[0], m0 = new THREE.Color(main);
  const light = m0.r * 0.3 + m0.g * 0.59 + m0.b * 0.11 > 0.6;   // white / yellow car: dark stripes
  for (const m of car.paint) {
    const L = m.userData.liv; if (!L) { m.color.setHex(main); continue; }   // a plain-colour paint (no texture): just tint it
    L.uLivMain.value.setHex(main); L.uLivAcc.value.setHex(accent); L.uLivStr.value.setHex(stripe ?? (light ? 0x151515 : 0xf4f4f4));
    L.uLivStripe.value = style === 'racing' || style === 'stripes' ? 1 : 0;
    L.uLivSill.value = style === 'racing' || style === 'twotone' ? 1 : 0;
  }
}
function makeCar(model, color) {
  const cal = model.userData.cal || CARS[0].cal;
  const g = model.clone(true);
  const tails = [], heads = [], paint = [], wheelMat = wheelMaterial();
  g.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    if (o.parent.userData.wheel) { o.material = wheelMat; return; }
    o.material = o.material.clone();
    if (o.name === 'body' && !o.material.isMeshPhysicalMaterial) { const m0 = o.material, ph = new THREE.MeshPhysicalMaterial({ name: m0.name, color: m0.color.clone(), map: m0.map, metalness: m0.metalness, roughness: m0.roughness, side: m0.side, normalMap: m0.normalMap, roughnessMap: m0.roughnessMap, metalnessMap: m0.metalnessMap }); ph.userData = { ...m0.userData }; ph.clearcoat = 1; ph.clearcoatRoughness = 0.06; ph.envMapIntensity = 1.25; o.material = ph; }   // lacquered paint: a glossy clear layer that mirrors the sky
    if (o.name === 'tl') tails.push(o.material);
    else if (o.name === 'hl1' || o.name === 'hl2') heads.push(o.material);
    else if (o.name === 'body' && (o.material.map || cal.flat) && !cal.fixed) { paint.push(o.material); o.material.userData.role = 'body'; if (o.material.map) liveryMaterial(o.material, cal); }
  });
  const root = new THREE.Group(); root.add(g); scene.add(root);
  root.inner = g; root.wheels = []; root.tails = tails; root.heads = heads; root.paint = paint;
  g.traverse(o => { if (o.userData.wheel) root.wheels.push({ piv: o, mesh: o.children[0], front: o.userData.front }); });
  root.wheelMat = wheelMat; contactShadow(root); rearLights(root, models.indexOf(model));
  if (CARS[Math.max(0, models.indexOf(model))].id === 'ion') seatDriver(g);   // (201) the open-wheel car has a driver
  root.carIdx = Math.max(0, models.indexOf(model)); root.roll = 0; root.pitch = 0; root.spin = 0;
  setLook(root, color == null ? PAINTS[0] : color, 0, ACCENTS[0]);
  return root;
}

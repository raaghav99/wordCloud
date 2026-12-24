
// ---------- crash damage: dents + scratches, parts that fly off (mirror, front lip, wing, a whole wheel) ----------
const debris = [];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _dq = new THREE.Quaternion();
function partsOf(car) {   // lazily find the detachable parts of one car
  if (car.parts) return car.parts;
  const inner = car.inner, at = o => inner.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  car.updateMatrixWorld(true);
  const named = n => inner.getObjectByName(n);
  const wheels = [1, 2, 3, 4].map(d => { const ps = car.wheels.filter(w => w.mesh.name.endsWith(String(d))); const c = ps.length ? at(ps[0].piv) : null; return { ps, x: c ? c.x : 0, z: c ? c.z : 0, off: false }; }).filter(w => w.ps.length);
  const mid = o => inner.worldToLocal(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));   // part origins sit at the car centre: use the shape's centre
  const one = n => { const o = named(n); return o ? [{ o, p: mid(o) }] : []; };
  car.parts = { mirrors: [...one('mir1'), ...one('mir2'), ...one('mst1'), ...one('mst2')], lip: one('lipf'), wing: [...one('wing'), ...one('wing_s1'), ...one('wing_s2')], wheels,
    dentable: ['body', 'roof', 'lipf', 'grille'].map(named).filter(o => o && o.isMesh) };
  return car.parts;
}
function flyOff(car, objs, vx, vz, up, roll) {   // detach: hide the part on the car, throw a copy of it
  for (const o of objs) {
    if (!o.visible || o.userData.lost) continue;
    o.updateMatrixWorld(true);
    const c = o.clone(true); o.getWorldPosition(c.position); o.getWorldQuaternion(c.quaternion); o.getWorldScale(c.scale);
    c.traverse(m => { if (m.isMesh) m.castShadow = true; });
    scene.add(c); o.visible = false; o.userData.lost = true;
    debris.push({ obj: c, vx: vx + (Math.random() - 0.5) * 3, vy: up * (0.7 + Math.random() * 0.6), vz: vz + (Math.random() - 0.5) * 3, wx: roll ? 0 : (Math.random() - 0.5) * 9, wz: roll ? 14 : (Math.random() - 0.5) * 9, roll, life: 7, y0: c.position.y });
  }
}
function dent(car, wx, wz, depth) {   // push the bodywork in around the contact point (each car gets its own copy of the geometry)
  const cx = car.position.x, cz = car.position.z;
  for (const m of partsOf(car).dentable) {
    if (!m.visible) continue;
    if (!m.userData.origGeo) {
      m.userData.origGeo = m.geometry; m.geometry = m.geometry.clone();
      const nrm = m.geometry.attributes.normal;   // the model stores normals compactly (int8): recomputing them needs floats
      if (nrm && !(nrm.array instanceof Float32Array)) { const f = new Float32Array(nrm.count * 3); for (let i = 0; i < nrm.count; i++) { f[i * 3] = nrm.getX(i); f[i * 3 + 1] = nrm.getY(i); f[i * 3 + 2] = nrm.getZ(i); } m.geometry.setAttribute('normal', new THREE.BufferAttribute(f, 3)); }
    }
    m.updateMatrixWorld(true);
    const s = m.getWorldScale(_w).x || 1, R = 1.0 / s, D = depth / s;
    const p = m.worldToLocal(_v.set(wx, 0.65, wz)).clone(), ctr = m.worldToLocal(new THREE.Vector3(cx, 0.65, cz));
    const pos = m.geometry.attributes.position; let moved = false;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), d = Math.hypot(x - p.x, y - p.y, z - p.z);
      if (d >= R) continue;
      const k = D * (1 - d / R) ** 2, ix = ctr.x - x, iy = ctr.y - y, iz = ctr.z - z, L = Math.hypot(ix, iy, iz) || 1;
      pos.setXYZ(i, x + ix / L * k, y + iy / L * k * 0.4, z + iz / L * k); moved = true;
    }
    if (moved) { pos.needsUpdate = true; m.geometry.computeVertexNormals(); }
  }
}
function scuff(car, amt) {   // scratches: the paint goes duller / darker with every hit
  for (const m of car.paint) { if (!m.userData.base) m.userData.base = { c: m.color.clone(), r: m.roughness }; m.color.lerp(_SCUFF, amt); m.roughness = Math.min(1, m.roughness + amt * 0.6); }
}
const _SCUFF = new THREE.Color(0x3a3a3a);
// one hit on `car` at world point (px, pz), closing speed `power` (u/s); (vx, vz) = the car's velocity (debris keeps it)
function damageCar(car, px, pz, power, vx, vz) {
  if (!car || power < 3) return;
  bodyLod(car, false);   // dents always go into the car's own body, never into the shared light one
  const P = partsOf(car); car.updateMatrixWorld(true);
  const loc = car.inner.worldToLocal(_v.set(px, 0.6, pz)), front = loc.x, side = loc.z;   // model: +x = nose, z = sideways
  // the contact point is pulled onto the bodywork (it used to sit just outside the car, which left only a faint dent)
  { const q = car.inner.localToWorld(_v.set(Math.max(-2.1, Math.min(2.1, front)), loc.y, Math.max(-0.9, Math.min(0.9, side)))); px = q.x; pz = q.z; }
  car.hits = (car.hits || 0) + power;
  dent(car, px, pz, Math.min(0.22, 0.02 + power * 0.009));
  scuff(car, Math.min(0.25, power * 0.012));
  for (let k = 0; k < Math.min(30, 8 + power * 1.5); k++) emit(spark, px, 0.5, pz, (Math.random() - 0.5) * 10 + vx * 0.5, 1 + Math.random() * 3, (Math.random() - 0.5) * 10 + vz * 0.5, 0.6, 0.24, 0.1);
  const out = (dx, dz) => { const d = _w.set(dx, 0, dz).applyQuaternion(car.getWorldQuaternion(_dq)); return [vx + d.x * 6, vz + d.z * 6]; };
  if (power > 8 && Math.abs(front) < 1.4) {   // side swipe: the mirror on that side snaps off
    const m = P.mirrors.filter(x => Math.sign(x.p.z) === Math.sign(side)); if (m.length) flyOff(car, m.map(x => x.o), ...out(0, Math.sign(side)), 4, false);
  }
  if (power > 11 && front > 1.2 && P.lip.length) flyOff(car, P.lip.map(x => x.o), ...out(1, 0), 5, false);        // nose hit: front lip / splitter flies off
  if (power > 11 && front < -1.2 && P.wing.length) { flyOff(car, P.wing.map(x => x.o), ...out(-1, 0), 6, false); }   // rear hit: the wing goes
  if (power > 16 && car.hits > 30) {   // a big hit on a corner that has taken a beating: the wheel comes off and rolls away
    const w = P.wheels.filter(x => !x.off && Math.sign(x.z) === Math.sign(side) && Math.sign(x.x) === Math.sign(front || 1))[0];
    if (w && P.wheels.filter(x => x.off).length < 2) {
      w.off = true; flyOff(car, w.ps.map(p => p.piv), ...out(0, Math.sign(side)), 3, true);
      car.rotation.order = 'YXZ'; car.sagX = (car.sagX || 0) + 0.07 * Math.sign(w.z); car.sagZ = (car.sagZ || 0) - 0.045 * Math.sign(w.x);
      car.wheelsOff = (car.wheelsOff || 0) + 1; car.rotation.x = car.sagX; car.rotation.z = car.sagZ;   // that corner sags
    }
  }
}
function repairCar(car) {
  if (!car) return;
  bodyLod(car, false);
  if (car.parts) {
    for (const m of car.parts.dentable) if (m.userData.origGeo) { m.geometry.dispose(); m.geometry = m.userData.origGeo; delete m.userData.origGeo; }
    for (const w of car.parts.wheels) w.off = false;
  }
  car.inner.traverse(o => { if (o.userData.lost) { o.userData.lost = false; o.visible = true; } });
  for (const m of car.paint) if (m.userData.base) { m.color.copy(m.userData.base.c); m.roughness = m.userData.base.r; delete m.userData.base; }
  car.hits = 0; car.hurt = 0; car.wheelsOff = 0; car.sagX = 0; car.sagZ = 0; car.rotation.x = 0; car.rotation.z = 0;
}
function stepDebris(dt) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i], o = d.obj;
    d.life -= dt; d.vy -= 22 * dt;
    o.position.x += d.vx * dt; o.position.y += d.vy * dt; o.position.z += d.vz * dt;
    if (d.roll) { o.rotateZ(-Math.hypot(d.vx, d.vz) * dt / 0.36); } else { o.rotation.x += d.wx * dt; o.rotation.z += d.wz * dt; }
    const floor = d.roll ? 0.36 : 0.08;
    if (o.position.y < floor) {   // bounce, scrape to a stop
      o.position.y = floor; d.vy = Math.abs(d.vy) > 2 ? -d.vy * 0.35 : 0;
      const fr = Math.exp(-(d.roll ? 0.8 : 3) * dt); d.vx *= fr; d.vz *= fr; d.wx *= fr; d.wz *= fr;
    }
    if (d.life < 0) { scene.remove(o); debris.splice(i, 1); }
  }
}
function clearDebris() { for (const d of debris) scene.remove(d.obj); debris.length = 0; }

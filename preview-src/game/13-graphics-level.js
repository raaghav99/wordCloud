// a far-away rival is a tiny shape: it does not need to be drawn into the shadow map as well (each car body is ~28k triangles, drawn twice otherwise)
const _shadowCars = [];
// one timer query every 20th racing frame; the answer comes a few frames later and is read without waiting
const LT = { ext: undefined, q: null, busy: false, ms: [], slow: 0, n: 0 };
function levelTimer(draw) {
  const gl = renderer.getContext(); if (LT.ext === undefined) LT.ext = detailQ < 0 && gl.getExtension('EXT_disjoint_timer_query_webgl2') || null;
  const x = LT.ext; if (!x || state.mode !== 'racing') return draw();
  if (LT.busy) { if (gl.getQueryParameter(LT.q, gl.QUERY_RESULT_AVAILABLE)) { LT.busy = false; if (!gl.getParameter(x.GPU_DISJOINT_EXT)) { LT.ms.push(gl.getQueryParameter(LT.q, gl.QUERY_RESULT) / 1e6); if (LT.ms.length > 40) LT.ms.shift(); } } return draw(); }
  if (frameId % 20) return draw();
  LT.q ||= gl.createQuery(); gl.beginQuery(x.TIME_ELAPSED_EXT, LT.q); try { draw(); } finally { gl.endQuery(x.TIME_ELAPSED_EXT); LT.busy = true; }
}
// what the next level costs, measured on built-in graphics: high = about 1.35 x medium. Phones keep a larger reserve (they slow down when they get warm).
function levelNext(at, top, gpu, slow, phone) {
  const room = phone ? 10 : 14;
  if (slow > 0.25 || gpu > 15.5) return at ? { at: at - 1, top: at - 1 } : { at, top };   // did not keep up: down, and do not try that level again
  return at < top && gpu > 0 && gpu * 1.35 < room && slow < 0.08 ? { at: at + 1, top } : { at, top };
}
// one thing less for the graphics chip; gives back how to undo it, or null when nothing is left
function gpuDown() {
  if (GFX_LEVEL() === 'ultra' && mobile) return null;   // (phones run Ultra well)
  if (post && post.ao && !shed.ao) { shed.ao = true; return () => { shed.ao = false; }; }
  if (post && (post.rays || post.blur) && !shed.fx) { shed.fx = true; return () => { shed.fx = false; }; }
  if (!shed.shadow) { shed.shadow = true; shadowSize(sun.shadow.mapSize.x / 2); return () => { if (shed.shadow) { shed.shadow = false; shadowSize(sun.shadow.mapSize.x * 2); } }; }
  const floor = SM.S.tier >= 3 ? PR_FLOOR() * 0.8 : PR_FLOOR(); if (pr > floor + 0.01) { const was = pr; pr = Math.max(floor, pr - 0.25); resize(); return () => { pr = Math.min(basePR, was); resize(); }; }
  return null;
}
// (SM11) the garage and the app's home screen: one car that turns slowly, looked at from close by. Full sharpness there; the race gets its own back
let racePR = null;
function showSharp(on) { if (on ? pr >= basePR - 0.01 || racePR != null : racePR == null) return; if (on) { racePR = pr; pr = basePR; } else { pr = racePR; racePR = null; } resize(); }
function levelPick() {
  racePR = null;
  if (LT.n >= 6 || LT.ms.length >= 12) { const m = [...LT.ms].sort((a, b) => a - b), gpu = LT.ms.length >= 12 ? m[Math.floor(m.length * 0.7)] : 0;
    if (level === LV.at) { const r = levelNext(LV.at, LV.top, gpu, LT.n ? LT.slow / LT.n : 0, mobile); if (r.at !== LV.at || r.top !== LV.top) { Object.assign(LV, r); store.set('level', { at: LV.at, top: LV.top }); } } }
  LT.ms.length = 0; LT.slow = LT.n = 0;
  shed.ao = shed.fx = false; if (pr !== basePR) { pr = basePR; resize(); }   // every race starts clean (the first half second decides again)
  const w = wantLevel(); if (w === level) { if (shed.shadow) { shed.shadow = false; shadowSize(sun.shadow.mapSize.x * 2); } return; }
  level = w; shed.shadow = false; pr = basePR = levelPR();
  setDetail(level < 2); sun.shadow.mapSize.setScalar(level === 2 ? 2048 : 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; trackStale = true; resize();
}
// Shadows are drawn EVERY frame. (Drawing them every second frame to save time made the shadow of every fast car jump back and forth: at 215 km/h a car moves 1 m per frame.)
function shadowSize(n) { sun.shadow.mapSize.setScalar(n); sun.shadow.map?.dispose(); sun.shadow.map = null; }
function shadowLOD() {
  _shadowCars.length = 0;
  for (const a of ais) if (a.mesh && a.mesh.visible) _shadowCars.push(a.mesh);
  for (const r of remotes.values()) if (r.mesh && r.mesh.visible) _shadowCars.push(r.mesh);
  for (const m of [player.mesh, ..._shadowCars]) if (m && m.contact) m.contact.visible = Math.abs(m.inner.rotation.x) < 0.3 && m.inner.position.y < 0.35;   // no shadow patch under a car in the air
  for (const m of _shadowCars) {
    const dist = Math.hypot(m.position.x - camera.position.x, m.position.z - camera.position.z);
    const near = SM.S.tier >= 3 ? 0 : SM.S.tier === 2 ? 0.4 : 1; if (dist > LOD_FAR * near) bodyLod(m, true); else if (dist < LOD_NEAR * near) bodyLod(m, false);   // (preview 15) light body far away, with a gap so it does not flip back and forth
    const far = dist > 80 || SM.S.tier >= 3;   // (the soft patch under the car stays)
    if (m.userData.shFar === far) continue;
    m.userData.shFar = far; m.traverse(o => { if (o.isMesh) { if (o.userData.sc === undefined) o.userData.sc = o.castShadow; o.castShadow = far ? false : o.userData.sc; } });
  }
}
// Shaders are compiled in the background, several at once, while a loading screen is up. Before, the first picture compiled them one by one and froze the page for
// 6 to 8 seconds, and a car or effect seen for the first time in a race cost another hitch.
let drawHold = 0;
async function warmUp(draw = true) {   // draw = false: only prepare. While the start still downloads, trees and cars arrive during the wait: drawing them then would prepare their shaders one by one with the page frozen
  drawHold++;
  try {
    const level = GFX_LEVEL(); if (level !== postLevel) { try { buildPost(level); } catch { /* renderFrame() falls back to the plain render */ } }
    renderer.setRenderTarget(post ? post.composer.readBuffer : null);   // (the same material needs another shader for the screen than for the effects buffer)
    for (const n of [1, 2, 3]) if (!WIN.crowns[n]) makeCrown(n);   // the winner's crowns too
    const cars = [player.mesh, ...ais.map(a => a.mesh), ...[...remotes.values()].map(o => o.mesh)].filter(Boolean), jobs = [renderer.compileAsync(scene, camera)];
    for (const m of cars) bodyLod(m, true);   // the light body of a far car has a shader of its own
    jobs.push(renderer.compileAsync(scene, camera)); renderer.setRenderTarget(null);
    await Promise.race([Promise.all(jobs), new Promise(ok => setTimeout(ok, 15000))]); if (!draw) return;
    // then draw everything once, also what is behind the camera: pictures and shapes go to the graphics card now, not when a car first comes into view
    const idle = []; scene.traverse(o => { if (o.userData.picked && !o.visible) { o.visible = true; idle.push(o); } });   // kinds of trees and people that are not in view from here: ready too
    const off = [], crowns = WIN.on ? [] : Object.values(WIN.crowns).flatMap(c => [c.g, c.glow]); for (const c of crowns) c.visible = true;
    scene.traverse(o => { if ((o.isMesh || o.isPoints) && o.frustumCulled) { o.frustumCulled = false; off.push(o); } });
    try { for (const far of [true, false]) { for (const m of cars) bodyLod(m, far); if (post) post.composer.render(); else renderer.render(scene, camera); } } finally { for (const o of off) o.frustumCulled = true; for (const c of crowns) c.visible = false; for (const o of idle) o.visible = o.count > 0; }
  } catch (e) { console.warn('could not prepare the shaders:', e.message); } finally { drawHold--; }
}
// (SM8) A NEW DEVICE: how long does the graphics chip take for one picture of the race? Asked once, behind the loading bar, so that the first race does not stutter until the game has found out by itself.
// readPixels waits until the picture is really finished (far too slow for a race, right for this). Returns how many things less this chip needs; what was taken off is put back, resetRace() does it for good.
function shotTime() { const gl = renderer.getContext(), one = new Uint8Array(4), t = performance.now(); if (post) post.composer.render(); else renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); return performance.now() - t; }
const S8 = { ms: [] };   // what the last timing saw, for tests
function chipNeeds(time = shotTime, clock = () => performance.now()) {
  const undo = [], t0 = clock(), look = n => { let a = []; for (let k = 0; k < n; k++) a.push(time()); return a.sort((x, y) => x - y)[n >> 1]; };
  look(4); const seen = S8.ms = [];   // (the chip wakes up first: the first pictures are always slow)
  // 11.5 ms, not 16: in a race smoke, rivals and the processor's own work come on top. Far too slow = two things at once, or the time was over before the end was found (vivo, 2026-12-27: stopped at 3, needed 5)
  for (let ms; (ms = look(3)) > 11.5 && clock() - t0 < 1100;) { seen.push(Math.round(ms)); let u = null; for (let k = ms > 19 ? 2 : 1; k > 0 && (u = gpuDown()); k--) undo.push(u); if (!u) break; time(); }
  const n = undo.length; while (undo.length) undo.pop()(); return n;
}
function firstLook() {
  if (!SM.S.on || !lite || store.get('smooth', null)) return;
  const at = camera.position.clone(), q = camera.quaternion.clone(), fx = Math.cos(player.h), fz = -Math.sin(player.h);
  camera.position.set(player.x - fx * 7, 2.6, player.z - fz * 7); camera.lookAt(player.x + fx * 20, 1, player.z + fz * 20); camera.updateMatrixWorld();
  try { store.set('smooth', { tier: 1, gpu: chipNeeds(), at: Date.now() }); } catch { /* it finds out while racing */ } finally { camera.position.copy(at); camera.quaternion.copy(q); }
}
let primeT = null;
const primeSoon = () => { clearTimeout(primeT); primeT = setTimeout(() => { if (!mp.inRace && state.mode === 'lobby') warmUp(); }, 250); };   // a friend's car came into the room
// (205) GLOSS: a material listens to its own reflection strength only when it holds the reflection picture itself (three.js), so the lacquer set in makeCar never showed.
// The cars get the picture of the sky here, stronger than the rest of the scene: about 0.15 is right for grass by day, but not for paint, glass and rims.
const glossOf = () => { const e = scene.environmentIntensity; return e < 0.3 ? 0.5 : e * 1.1; };
function carGloss() {
  const env = scene.environment, k = glossOf(); if (!env) return;
  for (const car of [player.mesh, ...ais.map(a => a.mesh), ...[...remotes.values()].map(o => o.mesh)]) {
    if (!car || (car.glossEnv === env && car.glossK === k && car.glossLod === car.lodMat)) continue;
    car.glossEnv = env; car.glossK = k; car.glossLod = car.lodMat;
    const set = m => { if (m && m.isMeshStandardMaterial) { m.envMap = env; m.envMapIntensity = k * (m.isMeshPhysicalMaterial ? 1.2 : 1); } };
    car.traverse(o => { if (o.material) [].concat(o.material).forEach(set); if (o.userData.hiMat) set(o.userData.hiMat); }); set(car.lodMat);
  }
}
function renderFrame() {
  if (drawHold) return;
  carGloss(); SM.look(camera, 0.016); forestView(camera);
  const level = GFX_LEVEL();
  shadowLOD();
  if (level !== postLevel) { try { buildPost(level); } catch (e) { console.warn('could not build the effects, using the plain render:', e); gfxFailed = true; post = null; postLevel = 'low'; renderer.toneMapping = TONE; } }
  if (!post) { updatePostFrame(performance.now() * 0.001); levelTimer(() => renderer.render(scene, camera)); return; }
  updatePostFrame(performance.now() * 0.001);
  try { post.composer.render(); } catch (e) { console.warn('post-processing failed, using the plain render:', e); gfxFailed = true; buildPost('low'); renderer.render(scene, camera); }
}
// a lost GPU context (phone tab in the background, GPU reset): stop drawing, then rebuild the effects when it is back
renderer.debug.onShaderError = () => { if (postLevel !== 'low') gfxFailed = true; };   // an effect shader failed on this GPU: fall back to the plain render
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); });   // (the effects are rebuilt when the context is back)
canvas.addEventListener('webglcontextrestored', () => { postLevel = '?'; });

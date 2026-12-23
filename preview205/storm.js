// (205) STORM: in the rain lightning strikes behind the hills. A jagged bolt for a blink, the clouds and the ground light up, the thunder follows later the farther away it was.
import * as THREE from 'three';
export const flashU = { value: 0 };   // 0..1, read by the cloud shaders
let S = null;
/** o: { scene, group, hemi, night } once per track that is built with rain; null = no storm */
export function stormOn(o) { if (S && !o) { S.o.hemi.intensity = S.base; } S = o ? { o, base: o.hemi.intensity, fog: o.scene.fog.color.clone(), t: 3 + Math.random() * 4, f: 0, age: 9, bolt: null, boom: 0, near: 0 } : null; flashU.value = 0; }
function bolt(cam, far) {   // a few broken ribbons that always face the camera, from the clouds to the ground
  const d = new THREE.Vector3(); cam.getWorldDirection(d); const a = Math.atan2(d.z, d.x) + (Math.random() - 0.5) * 1.5, X = Math.cos(a), Z = Math.sin(a), P = [], W = far * 0.0032;
  const strand = (x, y, y1, w, lean) => { let k = 0; while (y > y1) { const nx = x + (Math.random() - 0.5) * far * 0.045 + lean, ny = y - far * (0.018 + Math.random() * 0.022), w2 = Math.max(0.25, w * 0.96);
    const q = (px, py) => P.push(cam.position.x + X * far - Z * px, py, cam.position.z + Z * far + X * px); q(x - w, y); q(x + w, y); q(nx - w2, ny); q(x + w, y); q(nx + w2, ny); q(nx - w2, ny);
    if (w > W * 0.5 && ++k > 2 && Math.random() < 0.28) strand(nx, ny, ny - far * (0.06 + Math.random() * 0.1), w * 0.4, (Math.random() < 0.5 ? -1 : 1) * far * 0.018); x = nx; y = ny; w = w2; } };
  strand(0, far * 0.42, 0, W, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.4, 6.5), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.name = 'bolt'; m.frustumCulled = false; m.renderOrder = -4; return m;
}
const drop = () => { if (S && S.bolt) { S.bolt.removeFromParent(); S.bolt.geometry.dispose(); S.bolt.material.dispose(); S.bolt = null; } };
export function strike(cam) { if (!S) return; drop(); const far = 420 + Math.random() * 480; S.near = 1 - (far - 420) / 480; S.bolt = bolt(cam, far); S.o.group.add(S.bolt); S.age = 0; S.boom = far / 340; S.t = 7 + Math.random() * 11; }
/** every frame; calm: no flashes (Settings > Calm camera, or a device set to less motion): only the thunder. boom(near) plays the sound */
export function stormStep(dt, cam, calm, boom) {
  if (!S) return; if ((S.t -= dt) <= 0) strike(cam);
  const a = (S.age += dt), f = a > 0.75 || calm ? 0 : a < 0.09 ? 1 : a < 0.15 ? 0.25 : a < 0.24 ? 0.85 : 0.6 * (1 - (a - 0.24) / 0.51);   // two pulses, then it fades: never more than two flashes in a second
  if (S.bolt) { S.bolt.material.opacity = f; S.bolt.visible = f > 0.05; if (a > 0.8) drop(); }
  if (S.boom > 0 && (S.boom -= dt) <= 0) boom(S.near);
  if (f !== S.f) { S.f = f; flashU.value = f; const k = f * (0.55 + 0.45 * S.near); S.o.hemi.intensity = S.base + k * (S.o.night ? 1.6 : 1.5); S.o.scene.fog.color.copy(S.fog).lerp(new THREE.Color(0xc9d6ea), k * (S.o.night ? 0.35 : 0.5)); if (S.o.scene.background?.isColor) S.o.scene.background.copy(S.o.scene.fog.color); }
}

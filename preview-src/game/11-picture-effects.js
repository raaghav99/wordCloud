
// ---------- picture quality: post-processing (soft glow, contact shadows, film-like colour) ----------
// low = the plain render; medium = glow + colour grade + smooth edges; high = + ambient occlusion (soft dark corners where things meet)
const AUTO_GFX = 'low';   // Auto = Low everywhere (the look that runs smoothly on every device); Medium, High and Ultra stay manual choices in Settings
const GFX_PARAM = new URLSearchParams(location.search).get('gfx');   // read once (not on every frame)
let gfxFailed = false;   // (also set by renderer.debug.onShaderError below: three.js reports a shader that fails to compile on this GPU through console.error, it does not throw)   // set if an effect fails to compile / render: the game then falls back to the plain render for good
const GFX_LEVEL = () => gfxFailed ? 'low' : ['medium', 'high', 'ultra'].includes(GFX_PARAM) ? GFX_PARAM : 'low';   // this release runs the Low look only (Medium / High / Ultra are still being tuned: the Settings row says "Coming soon")
const GRADE = { uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uSpeed: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uSpeed; varying vec2 vUv;
    void main(){ vec2 off = (vUv - 0.5) * uSpeed * 0.006;   // colour fringes toward the edges when fast
      vec4 c = vec4(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b, 1.0); vec3 rgb = c.rgb;
      float l = dot(rgb, vec3(0.299, 0.587, 0.114));
      rgb = mix(vec3(l), rgb, 1.12);                                   // a little more colour
      rgb = (rgb - 0.45) * 1.14 + 0.45;                                    // a little more contrast
      rgb = mix(rgb, rgb * vec3(1.04, 1.0, 0.94), smoothstep(0.5, 1.0, l));   // warm highlights
      rgb = mix(rgb, rgb * vec3(0.94, 0.99, 1.06), 1.0 - smoothstep(0.0, 0.45, l)); // cool shadows
      vec2 d = vUv - 0.5; float v = 1.0 - dot(d, d) * (0.4 + uSpeed * 0.45); rgb *= v;   // soft dark corners
      { float ang = atan(d.y, d.x), r = length(d); float n = fract(sin(floor(ang * 70.0 + uTime * 9.0) * 91.7) * 43758.5453); rgb += smoothstep(0.62, 0.97, n) * smoothstep(0.32, 0.78, r) * uSpeed * 0.16; }   // wind streaks at the edges when fast
      float g = fract(sin(dot(vUv * 913.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453); rgb += (g - 0.5) * 0.012;   // fine grain hides colour banding
      gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), c.a); }` };
const GODRAYS = { uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uStrength: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uStrength; varying vec2 vUv;
    void main(){ vec4 base = texture2D(tDiffuse, vUv); vec2 dir = uSun - vUv; float dist = length(dir); dir /= max(dist, 1e-4);
      float stepLen = min(dist, 0.6) / 28.0; vec3 acc = vec3(0.0); float w = 1.0; vec2 p = vUv;
      for (int i = 0; i < 28; i++) { p += dir * stepLen; vec3 c = texture2D(tDiffuse, p).rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)); acc += c * smoothstep(0.7, 1.3, l) * w; w *= 0.94; }
      float f = 1.0 - smoothstep(0.0, 1.1, dist);
      gl_FragColor = vec4(base.rgb + acc / 28.0 * uStrength * f * vec3(1.0, 0.88, 0.66) * 3.2, base.a); }` };
const MOTION = { uniforms: { tDiffuse: { value: null }, uAmt: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uAmt; varying vec2 vUv;
    void main(){ vec2 d = vUv - 0.5; float m = smoothstep(0.12, 0.85, length(d)); vec3 acc = vec3(0.0);
      for (int i = 0; i < 10; i++) { float t = float(i) / 9.0; acc += texture2D(tDiffuse, vUv - d * uAmt * m * t).rgb; }
      gl_FragColor = vec4(acc / 10.0, 1.0); }` };
function buildPost(level) {
  if (post) { for (const p of post.composer.passes) if (p.dispose) p.dispose(); post.composer.dispose(); post = null; }   // (every pass owns render targets / textures: free them all)
  shed = { ao: false, fx: false }; postLevel = level; renderer.toneMapping = level === 'low' ? TONE : THREE.NeutralToneMapping;   // the painted sky keeps its colours with the neutral curve (ACES washes a blue sky out)
  const ultra = level === 'ultra', ss = ultra ? (lite ? 2048 : 4096) : (lite ? 1024 : 2048);   // sharper, softer shadows at the top level
  if (sun.shadow.mapSize.x !== ss) { if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(ss, ss); }
  motes.visible = ultra;
  if (level === 'low') return;
  const size = renderer.getSize(new THREE.Vector2()), pxr = renderer.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(size.x * pxr, size.y * pxr, { type: THREE.HalfFloatType, samples: ultra ? Math.min(4, renderer.capabilities.maxSamples || 4) : 4 });   // 4x at every level (2x made the car's edges jagged on Medium)
  const composer = new EffectComposer(renderer, rt); composer.setPixelRatio(pxr); composer.setSize(size.x, size.y);
  composer.addPass(new RenderPass(scene, camera));
  let ao = null, rays = null, blur = null;
  if (level === 'high' || ultra) { ao = new GTAOPass(scene, camera, size.x * pxr, size.y * pxr); ao.output = GTAOPass.OUTPUT.Default; ao.updateGtaoMaterial({ radius: ultra ? 2.2 : 1.6, distanceExponent: 1.4, thickness: ultra ? 4 : 3, scale: 1.15, samples: ultra ? 16 : 12, distanceFallOff: 1, screenSpaceRadius: false }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: ultra ? 12 : 8 }); composer.addPass(ao); }
  if (ultra) { rays = new ShaderPass(GODRAYS); composer.addPass(rays); }
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), ultra ? 0.24 : (level === 'high' ? 0.16 : 0.12), ultra ? 0.6 : 0.35, ultra ? 1.0 : 1.15); composer.addPass(bloom);
  if (ultra) { blur = new ShaderPass(MOTION); composer.addPass(blur); }
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE); composer.addPass(grade);
  post = { composer, ao, bloom, grade, rays, blur };
}
// dust in the sunlight: tiny motes drifting around the camera (Ultra only)
const MOTE_N = 420, motePos = new Float32Array(MOTE_N * 3);
for (let i = 0; i < MOTE_N; i++) { motePos[i * 3] = (Math.random() - 0.5) * 60; motePos[i * 3 + 1] = Math.random() * 16; motePos[i * 3 + 2] = (Math.random() - 0.5) * 60; }
const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTE_N * 3), 3));
const moteTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,245,220,1)'); g.addColorStop(1, 'rgba(255,245,220,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: moteTex, size: 0.22, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff1d0 }));
motes.frustumCulled = false; motes.visible = false; scene.add(motes);
const _sunV = new THREE.Vector3(), _fwd = new THREE.Vector3();

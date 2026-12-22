// (204) The picture's "film": colour curve and sunlit haze, written into the shaders every material already uses.
// No extra pass and no extra memory: the old High / Ultra levels got this look by redrawing the whole screen several times.
import * as THREE from 'three';
export const LOOK = new URLSearchParams(location.search).get('look') !== '0';   // ?look=0: the picture of preview 202, to compare
export const TONE = LOOK ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping;
if (LOOK) {
  const C = THREE.ShaderChunk;
  // Colours stay true up to 0.76, only the brightest part is rolled off (Khronos neutral), then a light grade: more contrast and colour, cool shadows, warm light.
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  color = NeutralToneMapping( color );
  float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  color = max( mix( vec3( l ), color, 1.10 ), 0.0 );
  vec3 s = color * color * ( 3.0 - 2.0 * min( color, 1.0 ) );
  color = mix( color, s, 0.32 );
  color *= mix( vec3( 0.93, 0.99, 1.08 ), vec3( 1.03, 1.0, 0.955 ), smoothstep( 0.02, 0.45, l ) );
  return clamp( color, 0.0, 1.0 );
}`);
  // Haze: thin close by, thicker far away, and golden when you look toward the sun.
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogView;');
  C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n\tvFogView = mvPosition.xyz;');
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogView;');
  C.fog_fragment = `#ifdef USE_FOG
	{ float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	  fogFactor = max( fogFactor, 0.34 * ( 1.0 - exp( - vFogDepth * 0.0022 ) ) );
	  vec3 haze = fogColor;
	  #if defined( STANDARD ) && NUM_DIR_LIGHTS > 0
	    float toSun = max( dot( normalize( vFogView ), directionalLights[ 0 ].direction ), 0.0 );
	    haze += directionalLights[ 0 ].color * 0.10 * toSun * toSun * toSun * toSun;
	  #endif
	  gl_FragColor.rgb = mix( gl_FragColor.rgb, haze, fogFactor ); }
#endif`;
}
// Noise for the ground shaders (patches of dry grass, dirt on the kerbs and walls)
export const NOISE = `float rh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(rh(i),rh(i+vec2(1,0)),f.x), mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x), f.y); }`;
/** Dirt and wear on painted concrete (kerbs, walls): patches, tyre marks and a darker foot. */
export function grime(mat, key, code) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp;\n' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n' + code);
  };
  mat.customProgramCacheKey = () => 'grime-' + key;
  return mat;
}
// A soft dark patch under each car: the light that cannot get under the body. (Real ambient occlusion redraws the scene; this is one small quad per car.)
let cs = null;
export function contactShadow(root) {
  if (!LOOK) return null;
  if (!cs) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'), d = x.createImageData(128, 64);
    for (let j = 0; j < 64; j++) for (let i = 0; i < 128; i++) {
      const u = Math.max(0, (Math.abs(i / 127 - 0.5) * 2 - 0.62) / 0.38), v = Math.max(0, (Math.abs(j / 63 - 0.5) * 2 - 0.42) / 0.58), k = Math.max(0, 1 - Math.hypot(u, v));
      d.data[(j * 128 + i) * 4 + 3] = 215 * k * k * (3 - 2 * k);
    }
    x.putImageData(d, 0, 0);
    cs = { geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false }) };
  }
  const b = new THREE.Box3().setFromObject(root.inner), m = new THREE.Mesh(cs.geo, cs.mat);
  m.name = 'contact'; m.scale.set((b.max.x - b.min.x) * 1.16, 1, (b.max.z - b.min.z) * 1.36); m.position.set((b.max.x + b.min.x) / 2, 0.075, (b.max.z + b.min.z) / 2); m.renderOrder = 2;
  root.add(m); root.contact = m; return m;
}

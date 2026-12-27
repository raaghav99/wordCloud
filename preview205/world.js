import * as THREE from 'three';
import { GLTFLoader } from '../preview202/vendor/loaders/GLTFLoader.js';
import { addSpectators, tickCrowd } from './spectators.js?v=547';
import { plant } from './scenery.js?v=547';
import { LOOK, NOISE, grime } from './look.js?v=547';
import { makeTrees, makeFern, woodMap, treeShadows, farTreeShadows, makeGrass, grassU, GRASS_FAR } from './trees.js?v=547';
import { flashU, stormOn } from './storm.js?v=547';
import { dressPlace, inSea, tickPlaces } from './places.js?v=547';
import { cull, cullReset, cullView } from './cull.js?v=547';
import { reach } from './smooth.js?v=547';
import { desertOff } from './desert.js?v=547';
import { gridPaint, gantry, clearPit, onApron } from './paddock.js?v=547';
import { railReady, railGone } from './rail.js?v=547';
const NEW_TREES = LOOK && new URLSearchParams(location.search).get('trees') !== 'old';   // (204) ?trees=old: the owner's tree models

// ---------- shared track data ----------
export const N = 700;              // samples around the track
export const HALF_W = 10;          // half road width
export const BARRIER = HALF_W + 6; // distance of the guard rail from the centre line
export const track = { pts: [], tans: [], nors: [], spacing: 1, theme: null, idx: 0, sunOffset: new THREE.Vector3(80, 140, 60) };

export const THEMES = [
  { name: 'Green Valley', scale: 1.6, deco: 'forest', night: false, rain: false, clouds: true,
    ctrl: [[0,-120],[90,-110],[160,-40],[140,50],[70,90],[20,40],[-40,20],[-90,70],[-170,40],[-170,-50],[-100,-100]],
    sky: [0x4a95e6, 0xd2ebff], fog: 0xb9cfc0, fogNear: 260, fogFar: 1300, ground: '#58a443', speck: [52, 128, 58],
    hemi: [0xffffff, 0x6a8f52, 1.3], sun: [0xfff6e6, 2.7, [80, 140, 60]], mount: 0x7395b2, road: 0x45484e, rough: 0.95, exposure: 1.22,
    img: '../preview202/assets/valley/', pbr: true, skyHorizon: 0xb9cfc0, stands: 2,
    // trees: Kenney Nature Kit (CC0), assets/valley/trees/*.glb: [file, height in m, share of the trees]
    trees: [['tree_pineTallA', 13, .16], ['tree_pineTallC_detailed', 14, .12], ['tree_pineDefaultA', 12, .12], ['tree_pineRoundA', 11, .1], ['tree_default', 10, .16], ['tree_oak', 9, .14], ['tree_tall', 13, .1], ['tree_fat', 8, .1], ['gr_short', 0.95, .0], ['gr_tall', 1.4, .0]] },   // painted sky + photo textures (assets/valley/*.jpg)
  { name: 'Desert Dusk', scale: 1.7, deco: 'desert', night: false, rain: false, clouds: true,
    ctrl: [[0,-110],[100,-100],[170,-30],[150,60],[80,100],[0,80],[-50,110],[-130,90],[-170,20],[-140,-60],[-70,-90]],
    sky: [0x3a2f6e, 0xffb26e], fog: 0xeaa36a, fogNear: 200, fogFar: 850, ground: '#c79a52', speck: [170, 130, 70],
    hemi: [0xffd9b0, 0x8a5a2a, 0.8], sun: [0xffa05a, 2.0, [-140, 60, 90]], mount: 0x8a4f3a, road: 0x4a4642, rough: 0.9 },
  { name: 'Neon Night', scale: 2.0, deco: 'city', night: true, rain: true, clouds: false,
    ctrl: [[0,-100],[120,-100],[180,-20],[120,40],[60,10],[0,50],[60,110],[-20,130],[-120,100],[-170,30],[-120,-30],[-170,-90]],
    sky: [0x01030a, 0x15203c], fog: 0x0c1424, fogNear: 60, fogFar: 520, ground: '#0e131a', speck: [20, 28, 40],
    hemi: [0x6f8fd0, 0x161a28, 0.95], sun: [0x8fb0ee, 0.9, [60, 140, 40]], mount: 0x0b1220, road: 0x23262b, rough: 0.3 },
  // a long circuit in the style of the Nurburgring: pit straight, a flick through the esses, a hairpin, a long sweeping back section (about 3.4 km)
  { name: 'Eifel Ring', near: 'the Nürburgring', scale: 1, deco: 'forest', night: false, rain: false, clouds: true, stands: 4, area: [1500, 1300],
    ctrl: [[-225,-248],[-25,-248],[195,-253],[295,-288],[355,-358],[425,-383],[500,-343],[520,-268],[475,-198],[395,-173],[320,-118],[250,-48],[280,27],[215,87],[120,77],[70,137],[105,217],[205,242],[285,287],[255,362],[165,382],[65,312],[-105,282],[-285,292],[-425,262],[-510,182],[-520,82],[-445,7],[-360,-3],[-290,-78],[-335,-163],[-295,-213]],
    sky: [0x4a95e6, 0xd2ebff], fog: 0xb9cfc0, fogNear: 260, fogFar: 1400, ground: '#58a443', speck: [52, 128, 58],
    hemi: [0xffffff, 0x6a8f52, 1.3], sun: [0xfff6e6, 2.7, [80, 140, 60]], mount: 0x7395b2, road: 0x45484e, rough: 0.95, exposure: 1.22,
    img: '../preview202/assets/valley/', pbr: true, woods: 0.55, treesNear: true, skyHorizon: 0xb9cfc0,
    trees: [['tree_pineTallA', 13, .2], ['tree_pineTallC_detailed', 14, .16], ['tree_pineDefaultA', 12, .14], ['tree_pineRoundA', 11, .1], ['tree_default', 10, .12], ['tree_oak', 9, .1], ['tree_tall', 13, .1], ['tree_fat', 8, .08], ['gr_short', 0.95, .0], ['gr_tall', 1.4, .0]] },
  // (204) six places inspired by famous circuits. scene: what places.js builds; kinds: which trees (trees.js) and how many of each; groundTint: gravel photo tinted to sand
  { name: 'Riviera Bay', near: 'Monaco', scene: 'riviera', scale: 1, deco: 'forest', night: false, rain: false, clouds: true, img: '../preview202/assets/valley/', pbr: true, stands: 3, fans: 1.3, trees4: 1.2, sea: { z: 270, dir: 1, quay: [-600, 130] }, sandy: 'pbr/gravel_color.jpg', groundTint: [1.18, 1.12, 1.02],
    ctrl: [[-268,47],[-206,43],[-144,36],[-84,18],[-29,-12],[16,-54],[56,-102],[99,-148],[144,-191],[198,-222],[258,-237],[312,-210],[333,-154],[303,-100],[338,-51],[397,-38],[457,-53],[502,-11],[494,46],[447,86],[390,112],[329,126],[267,134],[205,136],[145,150],[92,185],[33,192],[-26,171],[-84,192],[-138,222],[-199,234],[-262,237],[-324,233],[-385,221],[-445,203],[-492,165],[-502,104],[-453,70],[-393,56],[-330,50]],
    sky: [0x3f8fe0, 0xd8eeff], fog: 0xc4dbe8, fogNear: 320, fogFar: 1500, ground: '#7aa055', speck: [60, 128, 58], skyHorizon: 0xc4dbe8, layers: { clouds: 1, mountains: 1, mid: 1, near: 1 }, tint: [1.0, 1.02, 1.05],
    hemi: [0xffffff, 0x9a9a80, 1.35], sun: [0xfff2dc, 3.0, [90, 120, 90]], mount: 0x7395b2, road: 0x45484e, rough: 0.95, exposure: 1.2, wall: [0x2b63b8, 0xf2f2f2], kinds: { p: .5, y: .3, b: .2 }, trees: [['gr_short', 0.95, .0], ['gr_tall', 1.4, .0]] },
  { name: 'Sarthe 24', near: 'Le Mans', scene: 'sarthe', scale: 1, deco: 'forest', night: false, dusk: true, rain: false, clouds: true, img: '../preview202/assets/valley/', pbr: true, stands: 8, fans: 3, area: [1300, 1600],
    ctrl: [[-472,-196],[-473,-258],[-475,-319],[-473,-381],[-467,-442],[-455,-503],[-428,-558],[-384,-600],[-331,-633],[-274,-654],[-212,-658],[-153,-642],[-104,-605],[-68,-555],[-36,-502],[-6,-449],[22,-394],[48,-338],[76,-283],[115,-235],[147,-183],[160,-123],[175,-63],[200,-6],[227,49],[257,103],[290,155],[326,205],[351,261],[372,319],[395,376],[423,431],[451,486],[473,543],[475,605],[448,657],[387,655],[328,637],[273,609],[220,579],[163,554],[105,534],[45,523],[-9,549],[-49,595],[-109,594],[-163,564],[-197,514],[-220,457],[-254,407],[-301,366],[-335,315],[-354,257],[-387,205],[-430,161],[-453,105],[-442,45],[-446,-16],[-468,-73],[-474,-134]],
    sky: [0x47699e, 0xffcf96], fog: 0xe3bd94, fogNear: 240, fogFar: 1300, ground: '#58a443', speck: [52, 128, 58], skyHorizon: 0xe3bd94, layers: { clouds: 1, mountains: 0, mid: 0, near: 1 }, tint: [1.0, 0.84, 0.68],
    hemi: [0xe9e6f0, 0x7a7058, 1.5], sun: [0xffcfa0, 2.7, [150, 62, -70]], mount: 0x7395b2, road: 0x45484e, rough: 0.95, exposure: 1.25, wall: [0x1c4fa0, 0xf4d03f], kinds: { a: .5, b: .25, c: .25 }, woods: 0.35, treesNear: true, trees: [['gr_short', 0.95, .0], ['gr_tall', 1.4, .0]] },
  { name: 'Daytona Shore', near: 'Daytona', scene: 'beach', scale: 1, deco: 'forest', night: false, rain: false, clouds: true, img: '../preview202/assets/valley/', pbr: true, stands: 6, fans: 1.6, sea: { z: -292, dir: -1 }, sandy: 'pbr/gravel_color.jpg', groundTint: [1.75, 1.42, 0.95],
    ctrl: [[0,230],[62,228],[124,221],[186,212],[247,201],[308,190],[368,175],[427,153],[481,123],[531,86],[570,38],[589,-21],[591,-83],[564,-138],[519,-181],[465,-211],[404,-225],[342,-228],[280,-228],[218,-229],[156,-230],[93,-230],[31,-229],[-31,-229],[-93,-230],[-156,-230],[-218,-229],[-280,-228],[-342,-228],[-404,-225],[-465,-211],[-519,-181],[-564,-138],[-591,-83],[-589,-21],[-570,38],[-531,86],[-481,123],[-427,153],[-368,175],[-308,190],[-247,201],[-186,212],[-124,221],[-62,228]],
    sky: [0x2f8fe8, 0xdff3ff], fog: 0xcfe6f0, fogNear: 340, fogFar: 1600, ground: '#d9c391', speck: [190, 160, 110], skyHorizon: 0xcfe6f0, layers: { clouds: 1, mountains: 0, mid: 0, near: 0 }, tint: [1, 1.02, 1.04],
    hemi: [0xffffff, 0xc9b48a, 1.35], sun: [0xfff6e2, 3.1, [70, 150, -60]], mount: 0x7395b2, road: 0x45484e, rough: 0.95, exposure: 1.15, wall: [0xf4f4f4, 0xf4f4f4], kinds: { p: .85, s: .15 }, trees: [['gr_short', 0.95, .0], ['gr_tall', 1.4, .0]] },
  { name: 'Delhi Grand Prix', near: 'Buddh, India', scene: 'delhi', belt: true, scale: 1, deco: 'forest', night: false, rain: false, clouds: true, img: '../preview202/assets/valley/', pbr: true, stands: 5, fans: 2.2, dry: true,
    ctrl: [[-270,-246],[-208,-247],[-147,-247],[-86,-246],[-24,-245],[33,-225],[61,-171],[34,-119],[-19,-89],[-80,-84],[-122,-43],[-115,14],[-63,46],[-3,56],[58,53],[120,48],[181,43],[242,37],[303,26],[360,5],[414,-25],[473,-22],[516,21],[517,81],[485,132],[427,152],[366,155],[306,140],[246,146],[197,184],[138,188],[78,174],[22,196],[-33,223],[-92,239],[-153,246],[-214,240],[-273,221],[-326,189],[-370,148],[-399,94],[-401,34],[-350,1],[-322,-49],[-351,-101],[-411,-113],[-468,-134],[-518,-170],[-510,-228],[-455,-247],[-393,-246],[-332,-247]],
    sky: [0x7fa6c4, 0xf3e2c2], fog: 0xe6d3b2, fogNear: 180, fogFar: 1150, ground: '#a89a58', speck: [150, 130, 70], skyHorizon: 0xe6d3b2, layers: { clouds: 0, mountains: 0, mid: 0, near: 0 }, tint: [1.05, 0.96, 0.82],
    hemi: [0xfff0d6, 0xa08a5a, 1.35], sun: [0xffe2b0, 2.8, [-90, 115, 80]], mount: 0x7395b2, road: 0x45484e, rough: 0.95, exposure: 1.2, wall: [0xff8f1f, 0xf4f4f4], kinds: { b: .4, a: .3, s: .3 }, trees: [['gr_short', 0.95, .0], ['gr_tall', 1.4, .0]] },
  { name: 'Ardennes', near: 'Spa', scene: 'ardennes', scale: 1, deco: 'forest', night: false, rain: false, clouds: true, img: '../preview202/assets/valley/', pbr: true, stands: 4, fans: 1.5, area: [1300, 1500], trees4: 3,
    ctrl: [[-103,-511],[-42,-520],[19,-531],[74,-557],[132,-570],[166,-521],[140,-467],[95,-424],[44,-390],[7,-341],[-10,-283],[8,-225],[47,-178],[77,-124],[105,-69],[136,-16],[169,36],[204,88],[239,138],[275,188],[311,238],[361,273],[422,277],[463,317],[467,378],[431,427],[376,452],[323,421],[267,401],[210,424],[170,470],[149,528],[100,562],[40,570],[-16,545],[-55,498],[-55,439],[-41,379],[-71,326],[-118,287],[-176,265],[-236,255],[-297,262],[-359,268],[-416,246],[-460,204],[-468,144],[-451,85],[-424,29],[-390,-22],[-364,-78],[-347,-137],[-332,-197],[-313,-255],[-300,-315],[-316,-374],[-329,-432],[-282,-471],[-225,-494],[-164,-503]],
    sky: [0x7f97a8, 0xd9e2e4], fog: 0x93a79f, fogNear: 30, fogFar: 760, ground: '#4a8a3f', speck: [40, 100, 50], skyHorizon: 0x93a79f, layers: { clouds: 1, mountains: 0, mid: 1, near: 1 }, tint: [0.80, 0.86, 0.90],
    hemi: [0xe6eef2, 0x56683f, 1.5], sun: [0xfdf3e2, 2.1, [-80, 120, -70]], mount: 0x7395b2, road: 0x3d4046, rough: 0.8, exposure: 1.25, wall: [0xe0b21c, 0xc62828], kinds: { d: .55, e: .35, c: .1 }, woods: 0.7, treesNear: true, trees: [['gr_short', 0.95, .0], ['gr_tall', 1.4, .0]] },
  { name: 'Gulf Night', near: 'Bahrain', scene: 'gulf', scale: 1, deco: 'forest', night: true, rain: false, clouds: false, img: '../preview202/assets/valley/', pbr: true, stands: 5, fans: 1.5, sandy: 'pbr/gravel_color.jpg', groundTint: [1.25, 0.88, 0.52], trees4: 0.6,
    ctrl: [[-155,-251],[-93,-251],[-31,-252],[31,-252],[93,-251],[155,-252],[216,-246],[263,-207],[263,-152],[217,-112],[231,-53],[274,-8],[329,19],[384,48],[436,82],[485,119],[512,173],[497,232],[441,252],[381,238],[336,196],[292,153],[234,131],[173,133],[144,186],[101,229],[43,251],[-16,238],[-56,193],[-30,137],[4,85],[36,33],[19,-26],[-33,-56],[-95,-60],[-157,-53],[-216,-36],[-273,-12],[-325,21],[-381,48],[-442,44],[-495,13],[-512,-45],[-507,-107],[-492,-167],[-459,-219],[-402,-242],[-341,-249],[-279,-253],[-217,-252]],
    sky: [0x03060f, 0x1a2338], fog: 0x141b2b, fogNear: 180, fogFar: 1100, ground: '#6b5436', speck: [100, 80, 50], skyHorizon: 0x141b2b, layers: { clouds: 0, mountains: 0, mid: 0, near: 0 }, tint: [0.05, 0.065, 0.13],
    hemi: [0xdfe8ff, 0x54432c, 1.15], sun: [0xf2f6ff, 2.5, [40, 150, 50]], mount: 0x0b1220, road: 0x45484e, rough: 0.85, exposure: 1.2, wall: [0xc62828, 0xf4f4f4], kinds: { p: .8, s: .2 }, trees: [['gr_short', 0.95, .0], ['gr_tall', 1.4, .0]] },
  // (205) index 10, not known to the online server yet (game.js ONLINE)
  { name: 'Red Mesa', near: 'Monument Valley', scene: 'mesa', scale: 1, deco: 'forest', night: false, dusk: true, rain: false, clouds: true, img: '../preview202/assets/valley/', pbr: true, stands: 3, fans: 0.8, area: [1500, 1300], sandy: 'pbr/gravel_color.jpg', dust: [0.84, 0.57, 0.40], groundTint: [1.62, 0.80, 0.46], trees4: 0.45,
    ctrl: [[-180,-262],[-20,-262],[140,-262],[290,-250],[400,-200],[440,-110],[395,-25],[300,10],[215,60],[225,140],[310,185],[395,235],[400,330],[310,385],[190,375],[110,310],[40,235],[-50,215],[-120,280],[-190,360],[-300,375],[-385,305],[-385,205],[-310,130],[-215,75],[-205,-10],[-290,-55],[-400,-75],[-455,-150],[-420,-225],[-330,-255]],
    sky: [0x4a5f9a, 0xffc48a], skyStops: ['#24417a', '#2c4c88', '#365a99', '#456aa6', '#5b7cb4', '#7f92bf', '#b9a3b4', '#f0bd97', '#ffdcae'], fog: 0xe6b08a, fogNear: 260, fogFar: 1900, ground: '#c0703c', speck: [170, 100, 60], skyHorizon: 0xe6b08a, layers: { clouds: 1, mountains: 0, mid: 0, near: 0 }, tint: [1.0, 0.82, 0.70],
    hemi: [0xe8dcea, 0x9a5a3a, 1.35], sun: [0xffc08a, 3.0, [-150, 66, -60]], mount: 0x8a4f3a, road: 0x45484e, rough: 0.95, exposure: 1.2, wall: [0xb8432a, 0xf1e4cf], kinds: { s: 1 }, trees: [['gr_short', 0.95, .0], ['gr_tall', 1.4, .0]] },
];


// REAL SKY LIGHT: a Radiance .hdr picture of a sunny sky (Poly Haven, CC0) lights the car paint, rims and wet road with real sky reflections.
// (Small RGBE reader, no extra library. The painted dome you see is unchanged; only the reflections / ambient light come from the HDRI.)
async function loadHDR(url) {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let pos = 0; const line = () => { let s = ''; while (pos < buf.length && buf[pos] !== 10) s += String.fromCharCode(buf[pos++]); pos++; return s; };
  if (!line().startsWith('#?')) throw new Error('not a Radiance HDR file');
  let l; while ((l = line()) !== '') { /* header lines */ }
  const m = /-Y (\d+) \+X (\d+)/.exec(line()); if (!m) throw new Error('bad HDR size');
  const h = +m[1], w = +m[2], rgbe = new Uint8Array(w * 4), out = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    if (buf[pos] !== 2 || buf[pos + 1] !== 2 || (buf[pos + 2] & 0x80)) throw new Error('unsupported HDR encoding');
    pos += 4;
    for (let c = 0; c < 4; c++) { let x = 0; while (x < w) { let n = buf[pos++]; if (n > 128) { n -= 128; const v = buf[pos++]; while (n-- > 0) rgbe[(x++) * 4 + c] = v; } else while (n-- > 0) rgbe[(x++) * 4 + c] = buf[pos++]; } }
    for (let x = 0; x < w; x++) { const e = rgbe[x * 4 + 3], f = e ? Math.pow(2, e - 136) : 0, o = (y * w + x) * 4;   // (each channel is clamped: the sun disk is thousands of times brighter than the sky and would blow the whole picture out)
      out[o] = THREE.DataUtils.toHalfFloat(Math.min(HDR_MAX, rgbe[x * 4] * f)); out[o + 1] = THREE.DataUtils.toHalfFloat(Math.min(HDR_MAX, rgbe[x * 4 + 1] * f)); out[o + 2] = THREE.DataUtils.toHalfFloat(Math.min(HDR_MAX, rgbe[x * 4 + 2] * f)); out[o + 3] = THREE.DataUtils.toHalfFloat(1); }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.colorSpace = THREE.LinearSRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = true; t.needsUpdate = true; return t;
}
let skyPm = null;   // kept from the first clear day until the sky photo is converted
let hdrBuild = 0, hdrRT = null, hdrP = null;
// the grass and the detailed trees only exist along the start stretch: they are drawn only while the camera is within ~110 m of them (the instanced meshes are never frustum-culled, so without this they cost triangles all lap long)
let nearMeshes = [];
// preview 9+: ALL the forest is made of the natural Quaternius trees (the three light ones below, ~250 triangles each); the detailed nt_* ones stand near the start
// the forest is made of the owner's own four tree files (oak, apple, cherry blossom, palm); each has a light tl_ (~320 triangles) and a full th_ (~2600) version
const TREE_LITE = [['tl_i', 12, .40], ['tl_j', 8, .22], ['tl_k', 9, .22], ['tl_l', 11, .16]];   // i = oak, j = apple, k = cherry blossom, l = palm: the owner's own files, simplified   // i = oak, j = apple, k = cherry blossom, l = palm (the owner's own files, simplified)
// tree level of detail: the LIGHT trees (tl_*, ~200 triangles) make the forest; trees near the camera swap to the FULL-detail versions (th_*, ~1000-1800 triangles,
// every leaf card kept). ?trees=max makes EVERY tree full detail (to see the difference; heavy).
const TREE_HI = [['i', 12], ['j', 8], ['k', 9], ['l', 11]].map(([k, h]) => ['th_' + k, h, 0]);
const TREES_MAX = new URLSearchParams(location.search).get('trees') === 'max';
let lods = [], lodT = 9;
const HERO_TREES = true;   // the detailed natural trees near the start (preview 9); false = only the original low-poly trees (preview 8)
const HDR_MAX = 3;
let ranges = [], rangeK = 0, waveT = 0, sunSprite = null, envRT = null, ctx = null, group = null, sky = null, cloudGroup = null, ringClouds = null, rain = null;
export function initWorld(c) { ctx = c; }
export const setDetail = small => { ctx.mobile = small; };   // (205) used by the next track that is built

function disposeGroup(g) {
  g.traverse(o => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) o.geometry.dispose();
    const m = o.material; if (!m) return;
    for (const mm of Array.isArray(m) ? m : [m]) { for (const k in mm) if (mm[k] && mm[k].isTexture) mm[k].dispose(); mm.dispose(); }   // every texture the material holds (colour, normal, roughness, bump ...)
  });
  ctx.scene.remove(g);
}

// every image / tree model goes through one manager, so the game can wait until the whole scene has arrived before it starts
const mgr = new THREE.LoadingManager(); let pending = 0;
mgr.onStart = mgr.onProgress = (url, loaded, total) => { pending = total - loaded; };
mgr.onLoad = () => { pending = 0; };
mgr.onError = () => { pending = Math.max(0, pending - 1); };   // a missing file must not block the start
// Weather (a visual variant of a track with painted scenery): read each time a track is built.
//   tint: multiplies the painted sky / clouds / hills; fog / hemi / sun: replace the theme's; wet: shiny dark road + wet ground; rain: falling rain
export const weather = { mode: 'clear' };
const WEATHER = {
  sunset: { tint: [1.0, 0.8, 0.66], fog: 0xeab08a, fogNear: 220, fogFar: 1150, hemi: [0xffd9b0, 0x9a6a46, 1.35], sun: [0xff9a50, 2.6, [150, 38, 70]], exposure: 1.25, env: 0.42 },
  rain: { tint: [0.6, 0.64, 0.7], grey: 0.75, fog: 0x77818c, fogNear: 80, fogFar: 650, hemi: [0xb9c6d8, 0x4c5761, 0.66], sun: [0xcfd9e8, 0.95, [80, 140, 60]], exposure: LOOK ? 1.45 : 1.15, env: 0.8, wet: true, rain: true, noSun: true },
  // (205) rain at night: a black lid instead of the stars, the lamps shine on a wet road
  nightrain: { tint: [0.10, 0.12, 0.17], ground: [0.55, 0.58, 0.66], fog: 0x10151e, fogNear: 120, fogFar: 1050, exposure: 1.25, env: 0.5, wet: true, rain: true, noSun: true, night: 0.2 },
};
// (205) RAIN: the painted summer day loses its colour, the clouds close to one moving grey lid, and each range of hills stands deeper in the rain than the one before it
const RAIN_AIR = 'vec3(0.385, 0.425, 0.47)';
// (205) HILLS: each range is one photo strip of 900 x 104 pixels around the whole track. On computers its shader adds what the photo cannot hold: single trees (round and fir, with a lit side),
// grain in the grass and a sharp ridge. wood: how much of it is forest 0..1; size: height of the trees in m; air: how much haze lies in front of it.
// Two thirds of each strip is sky. A pixel is left out when the photo is empty there and everywhere a tree or a crag could reach it from: `wide` m to the sides, `down` m below (the hills are solid below their ridge).
const skipSky = (wide, down, a) => `{ vec2 k = vMapUv - vec2(0.0, ${down}) / uHill; float dx = ${wide} / uHill.x, m0 = texture2D(map, vMapUv).a;
          for (int i = -3; i <= 3; i++) m0 = max(m0, textureLod(map, k + vec2(float(i) / 3.0 * dx, 0.0), 0.0).a); if (m0 < ${a.toFixed(2)}) discard; }`;
/** (205) Where the rubber lies: for each point of the track the racing line (metres to the +normal side) and how dark it is.
    Wide before the corner, inside at the apex, wide again: the bend smoothed over a short way minus the bend smoothed over a long way. Only paint: no car reads it. */
export function rubberLine(pts, tans) {
  const n = pts.length, step = pts.map((p, i) => Math.hypot(pts[(i + 1) % n].x - p.x, pts[(i + 1) % n].z - p.z)), mean = step.reduce((a, b) => a + b) / n, out = [];
  const smooth = (v, m) => { const r = Math.max(1, Math.round(m / mean / 1.7)); for (let k = 0; k < 3; k++) { let s = 0; for (let j = -r; j <= r; j++) s += v[(j + n) % n]; const w = []; for (let i = 0; i < n; i++) { w.push(s / (2 * r + 1)); s += v[(i + r + 1) % n] - v[(i - r + n) % n]; } v = w; } return v; };
  const bend = tans.map((a, i) => { const b = tans[(i + 1) % n]; return Math.asin(Math.max(-1, Math.min(1, a.x * b.z - a.z * b.x))) / step[i]; });
  const near = smooth(bend, 22), wide = smooth(bend, 75), lim = HALF_W - 2.2; let lat = smooth(near.map((k, i) => lim * Math.tanh((k * 1.25 - wide[i]) * 130)), 20);
  for (let q = 0; q < 24; q++) {   // no car crosses the road at a steep angle: where the line does (a quick left-right), it is drawn out, and only there
    const steep = lat.map((v, i) => Math.abs(lat[(i + 1) % n] - v) / step[i] > 0.18 ? 1 : 0); if (!steep.includes(1)) break;
    const w = smooth(steep, 20), soft = smooth(lat, 24); lat = lat.map((v, i) => { const k = Math.min(1, w[i] * 3); return v + (soft[i] - v) * k; });
  }
  const v = near.map(k => Math.min(75, Math.sqrt(16 / Math.max(1e-4, Math.abs(k))))), brake = new Array(n).fill(0);   // the speed each corner allows, and from there backwards where the brakes go on
  for (let q = 2 * n - 1; q >= 0; q--) { const i = q % n, j = (i + 1) % n, m = Math.sqrt(v[j] * v[j] + 2 * 13 * step[i]); if (m < v[i]) { v[i] = m; brake[i] = 1; } }
  const b = smooth(brake, 12), c = smooth(near.map(k => Math.min(1, Math.abs(k) * 90)), 10);
  for (let i = 0; i < n; i++) { const dark = Math.min(1, 0.30 + 0.62 * b[i] + 0.40 * c[i]); out.push(lat[i], dark, lat[i], dark); }
  return out;
}
function hillDetail(m, wood, size, air) {
  const h = m.userData.hill; m.userData.air = air;
  m.onBeforeCompile = sh => {
    sh.uniforms.uHill = h;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uHill;\n' + (sh.fragmentShader.includes('float rn(') ? '' : NOISE)).replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 q = vec2(vMapUv.x * uHill.x, vMapUv.y * uHill.y); float px = max(fwidth(q.x), fwidth(q.y)); float S = ${size.toFixed(1)};
        ${skipSky('S * 0.56', 'S * 1.25', 0.30)}
        float g1 = rn(q * vec2(0.10, 0.30)), g2 = rn(q * vec2(0.45, 1.1) + 9.0), g3 = rn(q * vec2(1.3, 2.4) + 31.0) * smoothstep(1.2, 0.4, px) + 0.5 * smoothstep(0.4, 1.2, px);
        diffuseColor.rgb *= 0.74 + 0.22 * g1 + 0.20 * g2 + 0.10 * g3;
        diffuseColor.a = smoothstep(0.42, 0.58, diffuseColor.a + (g2 - 0.5) * 0.22);   // a sharp, grassy ridge instead of a blurred one
        vec2 cs = vec2(uHill.x * 4.0 / floor(uHill.x * 4.0 / (S * 0.62)), S * 0.42); vec2 id0 = floor(q / cs); float cols = floor(uHill.x * 4.0 / cs.x + 0.5);
        for (int j = 0; j >= -3; j--) for (int i = -1; i <= 1; i++) {   // from the back row to the front row
          vec2 id = id0 + vec2(float(i), float(j)); vec2 hs = vec2(mod(id.x, cols), id.y); float r1 = rh(hs + 0.37), r2 = rh(hs + 7.13), r3 = rh(hs + 19.7);
          vec2 b = (id + vec2(0.15 + 0.7 * r1, 0.15 + 0.7 * r2)) * cs; float a1 = b.x / uHill.x * 1.5707963;
          float hgt = S * (0.62 + 0.55 * r1); vec2 p = (q - b) / hgt; if (p.y < 0.0 || p.y > 1.02 || abs(p.x) > 0.45) continue;   // (the cheap question first: does this tree reach this pixel at all?)
          float forest = rn(vec2(cos(a1), sin(a1)) * 9.0 + vec2(b.y * 0.021, 3.0)) * 0.65 + rn(vec2(cos(a1), sin(a1)) * 31.0 + vec2(5.0, b.y * 0.05)) * 0.35;
          if (r3 > mix(0.03, 1.0, smoothstep(${(0.80 - wood * 0.62).toFixed(3)}, ${(0.88 - wood * 0.55).toFixed(3)}, forest))) continue;
          vec4 base = textureLod(map, b / uHill, 0.0); if (base.a < 0.62) continue;
          float e, w = 1.2 * px / hgt + 0.03, n = rn(q * (7.0 / S) + hs * 3.1); bool fir = r2 > ${(0.62 - wood * 0.25).toFixed(2)};
          if (fir) e = abs(p.x) - 0.23 * (1.0 - p.y) * (0.72 + 0.55 * n); else e = (length((p - vec2(0.0, 0.56)) / vec2(0.40, 0.42)) - 1.0) * 0.4 + (n - 0.5) * 0.16;
          float c = smoothstep(w, -w, e); if (c < 0.01) continue;
          float lit = clamp(0.34 + 0.62 * p.y + (fir ? 0.9 : 0.55) * p.x + (n - 0.5) * 0.5, 0.12, 1.25); float lum = dot(base.rgb, vec3(0.333));
          vec3 leaf = (fir ? vec3(0.34, 0.62, 0.30) : mix(vec3(0.52, 0.80, 0.26), vec3(0.95, 1.0, 0.34), r3 * 0.6)) * lum * diffuse * lit;
          float oa = c + diffuseColor.a * (1.0 - c); diffuseColor = vec4((leaf * c + diffuseColor.rgb * diffuseColor.a * (1.0 - c)) / oa, oa); }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.53, 0.62) * diffuse, ${air.toFixed(2)}); }`);
  };
  const key = 'hill' + wood + '_' + size + '_' + air; m.customProgramCacheKey = () => key;
}
/** the far mountains: the blurred photo is read through a small, craggy shift, so soft edges break up into rock; then light and dark ribs of rock and a sharp ridge */
function rockDetail(m) {
  const h = m.userData.hill; m.userData.air = 0;
  m.onBeforeCompile = sh => { sh.uniforms.uHill = h;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uHill;\n' + (sh.fragmentShader.includes('float rn(') ? '' : NOISE)).replace('#include <map_fragment>', `
      ${skipSky('10.0', '8.0', 0.05)}
      { vec2 q = vMapUv * uHill, w = vec2(rn(q * 0.055) + 0.6 * rn(q * 0.15 + 3.0) + 0.35 * rn(q * 0.42 + 7.0), rn(q * 0.055 + 40.0) + 0.6 * rn(q * 0.15 + 50.0) + 0.35 * rn(q * 0.42 + 60.0)) - 0.975;
        vec2 uv = vMapUv + w * vec2(9.0, 7.0) / uHill; vec4 c = texture2D(map, uv); vec3 soft = texture2D(map, uv, 2.5).rgb;
        c.rgb = max(c.rgb + (c.rgb - soft) * 0.9, 0.0);   // sharper light and shade
        vec2 s = vec2(q.x + q.y * 0.55, q.y * 0.62); float r1 = 1.0 - abs(2.0 * rn(s * 0.036) - 1.0), r2 = 1.0 - abs(2.0 * rn(s * 0.095 + 5.0) - 1.0), r3 = rn(s * 0.31 + 9.0);
        c.rgb *= 0.70 + 0.26 * r1 + 0.24 * r2 + 0.16 * r3;
        c.a = smoothstep(0.40, 0.60, c.a); diffuseColor *= c; }`); };
  m.customProgramCacheKey = () => 'rock';
}
function overcast(m, far, lid, k = 1) {
  const before = m.userData.air != null ? m.onBeforeCompile : null, key0 = before ? m.customProgramCacheKey() : '';
  m.color.setRGB(1, 1, 1);
  m.onBeforeCompile = sh => {
    sh.uniforms.uWind = windU; sh.uniforms.uFlash = flashU;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSky;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSky = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSky; uniform float uWind, uFlash;\n' + NOISE).replace('#include <map_fragment>', `#include <map_fragment>
      { float g = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); vec3 c = mix(vec3(g), diffuseColor.rgb, 0.22) * vec3(0.52, 0.56, 0.60);
        ${lid ? `vec3 d = normalize(vSky); float up = max(d.y, 0.0); vec2 q = d.xz / (up + 0.16) * 1.5 + vec2(uWind * 0.012, uWind * 0.005);
        float n = rn(q) * 0.5 + rn(q * 2.3 + 7.0) * 0.3 + rn(q * 5.1 + 3.0) * 0.2;
        c = mix(vec3(0.13, 0.15, 0.18), vec3(0.45, 0.49, 0.54), smoothstep(0.25, 0.80, n)); c += vec3(0.42, 0.47, 0.58) * uFlash * (0.25 + n);
        c = mix(${RAIN_AIR}, c, smoothstep(0.02, 0.32, up));` : `c = mix(c, ${RAIN_AIR}, ${far.toFixed(2)});`}
        diffuseColor.rgb = c * ${k.toFixed(2)}${lid ? '' : ' * (1.0 + 0.6 * uFlash)'}; }`);
  };
  if (before) { const rain1 = m.onBeforeCompile; m.onBeforeCompile = sh => { rain1(sh); before(sh); }; /* both replace the same line: the rain keeps it in place and adds its own part behind it */ }   // (the trees on the hills first, then the rain over them)
  m.customProgramCacheKey = () => 'overcast' + far + (lid ? 'L' : '') + k + key0;
}
export const windU = { value: 0 };   // time for the trees' sway
/** (205) the sky photo is turned into reflections, or `ms` have passed. The graphics card answers in order: asked behind forty shaders, this small step waits for all of them with the page frozen */
export const skyReady = ms => Promise.race([Promise.resolve(hdrP).catch(() => {}), new Promise(ok => setTimeout(ok, ms))]);
export function whenSceneLoaded(timeoutMs = 20000, onWait) {
  const t0 = performance.now();
  return new Promise(ok => { const poll = () => { if (onWait) onWait(pending); if (pending <= 0 || performance.now() - t0 > timeoutMs) setTimeout(ok, 60); else setTimeout(poll, 80); }; setTimeout(poll, 0); });
}
const texLoader = new THREE.TextureLoader(mgr);
// an image texture that repeats; `size` = world units one copy covers (with world-space UVs pass 1 and scale the UVs)
function imgTex(url, repeat = 1) {
  const t = texLoader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = ctx.renderer ? Math.min(16, ctx.renderer.capabilities.getMaxAnisotropy()) : 4; return t;
}
// a data texture (normal / roughness map): linear, repeating
function dataTex(url, repeat = 1) {
  const t = texLoader.load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = ctx.renderer ? Math.min(16, ctx.renderer.capabilities.getMaxAnisotropy()) : 4; return t;
}
// Sharp sky: a sphere coloured from a 1 x 64 strip (assets/valley/skygrad.png: zenith at the top, horizon at the bottom), so it
// never looks blurry at any resolution. The painted layers (clouds, mountains, hills) are rings in front of it.
function skyGradient(url) {
  const W = 32, H = 24, latMin = -0.03, latMax = 1.45, pos = [], uv = [], idx = [];
  for (let j = 0; j <= H; j++) {
    const lat = -Math.PI / 2 + Math.PI * j / H;
    for (let i = 0; i <= W; i++) {
      const lon = 2 * Math.PI * i / W;
      pos.push(Math.cos(lat) * Math.cos(lon) * 1150, Math.sin(lat) * 1150, Math.cos(lat) * Math.sin(lon) * 1150);
      uv.push(0.5, Math.min(1, Math.max(0, (lat - latMin) / (latMax - latMin))));
    }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + W + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const t = typeof url === 'string' ? texLoader.load(url) : canvasTex(4, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); url.forEach((q, i) => g.addColorStop(i / (url.length - 1), q)); c.fillStyle = g; c.fillRect(0, 0, w, h); }); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false }));
  m.renderOrder = -10; return m;
}
// A ring of painted scenery around the track. The picture repeats `copies` times round the circle, every second copy mirrored,
// so the joins always match. Fixed in the world (not on the camera): near rings slide past faster than far ones = depth.
// yBase: height of the bottom edge; vScale: stretch of its height (1 = same pixels-per-degree as across).
function ringLayer(url, { R, copies = 4, yBase = -3, vScale = 1, order }) {
  const hill = { value: new THREE.Vector2(1, 1) };
  const t = texLoader.load(url, tx => {   // size from the image once it has loaded
    const w = tx.image.naturalWidth, h = tx.image.naturalHeight, height = h * (2 * Math.PI * R / copies / w) * vScale;
    hill.value.set(2 * Math.PI * R / copies, height); m.geometry.dispose(); m.geometry = new THREE.CylinderGeometry(R, R, height, 96, 1, true); m.position.y = yBase + height / 2; m.visible = true;
  });
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.repeat.set(copies, 1);
  t.anisotropy = ctx.renderer ? Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()) : 4;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1, 8, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }));
  m.visible = false; m.renderOrder = order; m.frustumCulled = false; m.material.userData.hill = hill; return m;
}
// tree models (small GLB files), loaded once and shared: each = its parts (geometry + material + its place in the model), height and base
let treeModels = null;
function loadTrees(list, dir) {
  if (treeModels) return treeModels;
  const ld = new GLTFLoader(mgr);
  return treeModels = Promise.all(list.map(([name, h, w]) => new Promise((ok, no) => ld.load(`${dir}trees/${name}.glb`, g => {
    const root = g.scene; root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root), parts = [];
    root.traverse(o => { if (o.isMesh) { const m = Array.isArray(o.material) ? o.material.map(x => x.clone()) : o.material.clone(); for (const x of [].concat(m)) {
        x.metalness = 0; x.roughness = 0.9; x.envMapIntensity = 0.4;
        const c = x.color; if (c.g > c.r * 1.15) x.color.setHex(name.includes('pine') ? 0x2f7a3c : 0x4d9a3a);   // the kit's leaf colour is turquoise: natural greens (trunks are brown and stay)
      } parts.push({ geo: o.geometry, mat: m, matrix: o.matrixWorld.clone() }); } });
    ok({ name, h, w, parts, minY: box.min.y, sizeY: box.max.y - box.min.y });
  }, undefined, no)))).catch(e => { treeModels = null; throw e; });
}

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function build(idx) {
  const { scene, sun, hemi, mobile } = ctx;
  if (group) disposeGroup(group);
  group = new THREE.Group(); scene.add(group);
  const th = THEMES[idx]; track.theme = th; track.idx = idx;

  // --- spline ---
  const curve = new THREE.CatmullRomCurve3(th.ctrl.map(([x, z]) => new THREE.Vector3(x * th.scale, 0, z * th.scale)), true, 'centripetal');
  track.pts = []; track.tans = []; track.nors = [];
  for (let i = 0; i < N; i++) {
    const t = i / N, p = curve.getPointAt(t), tg = curve.getTangentAt(t); tg.y = 0; tg.normalize();
    track.pts.push(p); track.tans.push(tg); track.nors.push(new THREE.Vector3(-tg.z, 0, tg.x));
  }
  track.spacing = curve.getLength() / N;
  const { pts, tans, nors } = track;

  // --- atmosphere ---
  const W = !th.img ? null : th.night ? (weather.mode === 'rain' ? WEATHER.nightrain : null) : WEATHER[weather.mode] || null; track.weather = W ? weather.mode : 'clear';   // (only the tracks with painted scenery have weather)
  const hemiC = W && W.hemi || th.hemi, sunC = W && W.sun || th.sun, fogC = W ? W.fog : th.fog;
  scene.background = new THREE.Color(fogC);
  scene.fog = new THREE.Fog(fogC, W ? W.fogNear : th.fogNear, W ? W.fogFar : th.fogFar);
  stormOn(null); hemi.color.set(hemiC[0]); hemi.groundColor.set(hemiC[1]); hemi.intensity = hemiC[2];
  sun.color.set(sunC[0]); sun.intensity = sunC[1]; track.sunOffset.set(...sunC[2]);
  if (ctx.renderer) ctx.renderer.toneMappingExposure = W ? W.exposure : (th.exposure || 1.05);   // per-track overall brightness

  sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(th.sky[0]) }, bot: { value: new THREE.Color(th.sky[1]) } },
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float h=normalize(vP).y; gl_FragColor=vec4(mix(bot,top,smoothstep(-0.02,0.55,h)),1.0); }'
  }));
  sky.renderOrder = -10; group.add(sky);

  // image-based lighting: reflect the sky (and sun) in the car paint, rims and wet road
  // (preview 13) the sky HDRI is read and turned into reflections ONCE per visit (hdrRT is kept); before, every track / weather rebuild re-parsed the whole file
  if (envRT && envRT !== hdrRT) envRT.dispose(); envRT = null;
  const useHdr = !W && !th.night && !th.dusk && ctx.renderer;
  if (useHdr && !hdrP && !skyPm) { skyPm = new THREE.PMREMGenerator(ctx.renderer); const r = ctx.renderer, was = r.getRenderTarget(), t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace }); r.setRenderTarget(t); skyPm.compileEquirectangularShader(); r.setRenderTarget(was); t.dispose(); }   // (for a target like the one it will draw to: for the screen it would be another shader)
    // (205) the shader for the sky photo goes first: behind the forty others of a first visit it kept the page frozen for 3 s
  if (useHdr && hdrRT) { hdrBuild++; envRT = hdrRT; scene.environment = hdrRT.texture; scene.environmentIntensity = 0.15; }
  else {
    const es = new THREE.Scene(), dome = new THREE.Mesh(sky.geometry, sky.material); es.add(dome);
    if (W && W.night) { sky.material.uniforms.top.value.setRGB(0.02, 0.026, 0.04); sky.material.uniforms.bot.value.setRGB(0.10, 0.12, 0.16); }
    else if (W && W.rain) { sky.material.uniforms.top.value.setRGB(0.30, 0.335, 0.375); sky.material.uniforms.bot.value.setRGB(0.80, 0.86, 0.93); }   // under the grey lid the horizon is the bright part: that is what a wet road mirrors
    if (W && !W.rain) { sky.material.uniforms.top.value.setRGB(0.36, 0.40, 0.52); sky.material.uniforms.bot.value.setRGB(1.0, 0.66, 0.42); }   // dusk: a warm horizon under a cooling sky
    const sd = th.sun[2], sl = Math.hypot(...sd), sc = new THREE.Color(th.sun[0]).multiplyScalar(th.night ? 2.5 : W && W.rain ? 0 : 14);
    const sunBall = new THREE.Mesh(new THREE.SphereGeometry(70, 12, 8), new THREE.MeshBasicMaterial({ color: sc, fog: false }));
    sunBall.position.set(sd[0] / sl * 1000, sd[1] / sl * 1000, sd[2] / sl * 1000); es.add(sunBall);
    const pm = useHdr && skyPm || new THREE.PMREMGenerator(ctx.renderer); envRT = pm.fromScene(es, 0.03, 1, 3000);   /* (205) the default range is 100 m and the dome stands at 1200: rain, dusk and night had no reflections at all */ if (pm !== skyPm) pm.dispose(); sunBall.geometry.dispose(); sunBall.material.dispose();
    scene.environment = envRT.texture; scene.environmentIntensity = W ? W.env : (th.night ? 0.55 : 0.8);
    if (useHdr) {   // clear daytime: swap the plain gradient reflections for the real sky HDRI (when it has loaded)
      const my = ++hdrBuild;
      (hdrP ||= loadHDR(new URL('../preview202/assets/sky/day.hdr', import.meta.url).href).then(tex => {
        const pm = skyPm || new THREE.PMREMGenerator(ctx.renderer), rt = pm.fromEquirectangular(tex); pm.dispose(); skyPm = null; tex.dispose(); return (hdrRT = rt);
      })).then(rt => {
        if (my !== hdrBuild) return;   // (a newer build took over; the reflections stay cached for the next clear day)
        if (envRT && envRT !== rt) envRT.dispose(); envRT = rt; scene.environment = rt.texture; scene.environmentIntensity = 0.15;
      }).catch(() => { hdrP = null; /* keep the gradient reflections */ });
    } else hdrBuild++;
  }
  cloudGroup = null; ringClouds = null; ranges = [];
  if (th.img) {   // painted sky instead of the gradient (the gradient above still lights the reflections)
    group.remove(sky); sky.geometry.dispose(); sky.material.dispose();   // (the gradient dome is replaced by the painted sky: free it; the reflections were already made from it)
    const own = th.skyStops && !W, painted = skyGradient(own ? th.skyStops : th.img + 'skygrad.png'); group.add(painted); sky = painted;
    scene.background = new THREE.Color(W ? W.fog : th.skyHorizon); scene.fog.color.set(W ? W.fog : th.skyHorizon);   // far ground fades into the haze
    ringClouds = ringLayer(th.img + 'clouds.png', { R: 1150, copies: 4, yBase: 70, vScale: 0.55, order: -9 }); ringClouds.name = 'clouds';
    const LY = th.layers || { clouds: 1, mountains: 1, mid: 1, near: 1 };
    if (LY.clouds) group.add(ringClouds); else ringClouds = null;
    if (LY.mountains) group.add(ringLayer(th.img + 'mountains.png', { R: 1050, copies: 4, yBase: -4, vScale: 1.5, order: -8 }));
    if (LY.mid) group.add(ringLayer(th.img + 'hills-mid.png', { R: 950, copies: 4, yBase: -4, vScale: 1.5, order: -7 }));
    if (LY.near) group.add(ringLayer(th.img + 'hills-near.png', { R: 820, copies: 4, yBase: -4, vScale: 1.4, order: -6 }));
    ranges = group.children.filter(o => o.renderOrder >= -8 && o.renderOrder <= -6 && o.material && o.material.userData.hill);
    { let far = 0; for (const p of pts) far = Math.max(far, Math.hypot(p.x, p.z)); rangeK = Math.max(0, 1 - 260 / far); }   // (205) the hills keep at least 560 m away: Sarthe's track ran up to 25 m from them
    if (!mobile) for (const o of ranges) { o.name = 'hills'; if (o.renderOrder === -8) rockDetail(o.material); const w = { riviera: 0.4, sarthe: 0.6, ardennes: 0.92 }[th.scene] ?? (th.treesNear ? 0.7 : 0.45); if (o.renderOrder === -6) hillDetail(o.material, w, 13, 0.06); if (o.renderOrder === -7) hillDetail(o.material, Math.min(1, w + 0.3), 8, 0.20); }
    if (th.tint && !W) for (const l of [...(own ? [] : [painted]), ...group.children.filter(o => o.renderOrder <= -6 && o.renderOrder >= -10 && o.material && o.material.isMeshBasicMaterial)]) l.material.color.setRGB(...th.tint);
    if (W) for (const l of [painted, ...(W.night ? [] : group.children).filter(o => o.renderOrder <= -6 && o.renderOrder >= -10 && o.material && o.material.isMeshBasicMaterial)]) l.material.color.setRGB(...W.tint);   // weather: the painted layers take its colour
    if (W && W.rain) { if (ringClouds) { ringClouds.material.opacity = 0; ringClouds.material.colorWrite = false; group.remove(ringClouds); ringClouds.geometry.dispose(); ringClouds.material.map.dispose(); ringClouds.material.dispose(); ringClouds = null; } overcast(painted.material, 0, true, W.night || 1); for (const o of group.children) { const far = { '-8': 0.86, '-7': 0.66, '-6': 0.42 }[o.renderOrder]; if (far && o.material && o.material.isMeshBasicMaterial) overcast(o.material, far, false); } }
  }

  sunSprite = null;
  if (th.img && !th.night && !(W && W.noSun)) {   // the sun itself: a bright disc with a warm halo (the glow pass spreads it)
    const tex = canvasTex(256, 256, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,245,1)'); g.addColorStop(0.07, 'rgba(255,250,225,1)'); g.addColorStop(0.16, 'rgba(255,225,160,.55)'); g.addColorStop(0.45, 'rgba(255,200,120,.16)'); g.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    sunSprite.scale.set(420, 420, 1); sunSprite.renderOrder = -5; sunSprite.userData.dir = new THREE.Vector3(...sunC[2]).normalize(); group.add(sunSprite);
  }
  if (th.night && !W) { // stars
    const n = 600, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.acos(Math.random() * 0.95), r = 1100; p[i*3] = Math.sin(e)*Math.cos(a)*r; p[i*3+1] = Math.cos(e)*r; p[i*3+2] = Math.sin(e)*Math.sin(a)*r; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, depthWrite: false }));
    stars.renderOrder = -9; sky.add(stars);
  }
  if (th.clouds && !th.img) {   // (the painted sky has its own clouds)
    cloudGroup = new THREE.Group();
    const tex = canvasTex(128, 64, (c, w, h) => { const g = c.createRadialGradient(w/2, h/2, 2, w/2, h/2, w/2); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    const dusk = th.sky[0] === 0x3a2f6e;
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(220 + Math.random() * 180, 70 + Math.random() * 40), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, color: dusk ? 0xffc9a0 : 0xffffff, opacity: 0.85 }));
      const a = Math.random() * 6.283, r = 450 + Math.random() * 350;
      m.position.set(Math.cos(a) * r, 150 + Math.random() * 120, Math.sin(a) * r); m.lookAt(0, 0, 0); cloudGroup.add(m);
    }
    group.add(cloudGroup);
  }

  // distant mountains (the painted sky has its own)
  if (!th.img) { const mg = new THREE.ConeGeometry(1, 1, 5, 1), mm = new THREE.InstancedMesh(mg, new THREE.MeshStandardMaterial({ color: th.mount, roughness: 1, flatShading: true }), 46);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * 6.283 + Math.random() * 0.05, r = 620 + Math.random() * 120, h = 90 + Math.random() * 150, w = 140 + Math.random() * 120;
      m4.compose(new THREE.Vector3(Math.cos(a) * r, h / 2 - 4, Math.sin(a) * r), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 3), new THREE.Vector3(w, h, w)); mm.setMatrixAt(i, m4);
    }
    group.add(mm); }

  // --- ground ---
  const gt = canvasTex(64, 64, (c) => { c.fillStyle = th.ground; c.fillRect(0, 0, 64, 64); for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(${th.speck[0] + Math.random()*30},${th.speck[1] + Math.random()*40},${th.speck[2] + Math.random()*20},.5)`; c.fillRect(Math.random()*64, Math.random()*64, 2, 2); } });
  gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(200, 200);
  const floor = LOOK && th.pbr && !th.sandy && !mobile && !ctx.phone && th.woods ? { tex: { value: null }, at: { value: new THREE.Vector4() } } : null;   // (205) the forest floor: filled when the trees stand
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), th.img ? (th.pbr ? new THREE.MeshStandardMaterial({ map: imgTex(th.img + (th.sandy || 'pbr/grass_color.jpg'), 1100), normalMap: dataTex(th.img + (th.sandy ? 'pbr/gravel_normal.jpg' : 'pbr/grass_normal.jpg'), 1100), normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1 }) : new THREE.MeshStandardMaterial({ map: imgTex(th.img + 'grass.jpg', 300), roughness: 1 })) : new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
  if (th.img) {
    gt.dispose();
    const gm = ground.material; if (!th.pbr) { gm.bumpMap = gm.map; gm.bumpScale = 0.9; }   // little blades / clods catch the sun
    gm.onBeforeCompile = sh => { sh.uniforms.uWind = windU; if (floor) { sh.uniforms.uWood = floor.tex; sh.uniforms.uWoodAt = floor.at; } sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWind;\n' + (floor ? 'uniform sampler2D uWood; uniform vec4 uWoodAt;\n' : '') + NOISE).replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 g2 = texture2D(map, vMapUv * 0.043 + vec2(0.31, 0.17)).rgb; diffuseColor.rgb *= 0.70 + 0.66 * dot(g2, vec3(0.333));   // a second, much bigger copy of the grass multiplied in: no repeating pattern
        diffuseColor.rgb *= 1.0 + 0.12 * sin(vMapUv.x * 0.031) * sin(vMapUv.y * 0.027);
        float wv = sin((vMapUv.x * 0.6 + vMapUv.y * 0.4) * 0.9 - uWind * 1.3) * 0.5 + 0.5; wv *= 0.6 + 0.4 * sin(vMapUv.x * 0.21 + vMapUv.y * 0.17 + uWind * 0.5);   // gusts of wind rolling over the lawn: soft waves of lighter / darker green
        diffuseColor.rgb *= vec3(0.955 + 0.10 * wv, 0.945 + 0.12 * wv, 0.96 + 0.06 * wv);
        ${LOOK && th.sandy ? `vec2 wp = vMapUv * 2.727; float dune = rn(wp * 0.02) * 0.6 + rn(wp * 0.11) * 0.4; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.333))), vec3(0.42), 0.55) * (0.72 + 0.5 * dune) * vec3(${th.groundTint.map((v, k) => (v * (W ? (W.ground || W.tint)[k] : 1)).toFixed(3))});` : LOOK ? `vec2 wp = vMapUv * 2.727; float dry = rn(wp * 0.018) * 0.55 + rn(wp * 0.07 + 7.0) * 0.3 + rn(wp * 0.31) * 0.15, tuft = rn(wp * 1.7);   // meadow: patches of dry, yellow grass and dark lush spots, metres to tens of metres wide
        diffuseColor.rgb *= mix(vec3(0.80, 0.95, 0.66), vec3(1.62, 1.30, 0.86), smoothstep(${th.dry ? '0.0, 0.5' : '0.34, 0.68'}, dry)) * (0.84 + 0.32 * tuft);
        ${floor ? `float wd = texture2D(uWood, (vec2(wp.x - 1500.0, 1500.0 - wp.y) - uWoodAt.xy) * uWoodAt.zw).r;
        if (wd > 0.02) { float n1 = rn(wp * 0.7), n2 = rn(wp * 5.3), moss = smoothstep(0.52, 0.72, rn(wp * 0.23 + 3.0)); wd = smoothstep(0.18, 0.62, wd + (n1 - 0.5) * 0.4);   // brown needles, twigs and moss under the trees
          vec3 litter = mix(vec3(0.060, 0.041, 0.024), vec3(0.135, 0.094, 0.052), n2 * 0.7 + n1 * 0.3); litter = mix(litter, vec3(0.052, 0.074, 0.020) * (0.7 + 0.6 * n2), moss * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, litter * diffuse * (0.55 + 0.9 * dot(g2, vec3(0.333))), wd); }` : ''}` : ''} }`); };
    if (W) gm.color.setRGB(...W.tint.map(v => Math.min(1, v + 0.15)));   // weather: wet / warm ground
    if (th.sandy) gm.color.setRGB(1, 1, 1);   // (its colour is in the shader)
    gm.customProgramCacheKey = () => 'ground-detail-wind' + (th.sandy ? 'S' + th.scene + (W ? weather.mode : '') : th.dry ? 'D' : '') + (floor ? 'F' : ''); if (floor) gm.userData.floor = floor;
  }
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.1; ground.receiveShadow = true; ground.name = 'ground'; group.add(ground);
  ground.renderOrder = 0.9; ground.material.depthFunc = THREE.LessDepth;   // (205) drawn after everything solid: its costly shader no longer runs under the road, the walls, the cars and the trees (1.7 ms). At equal depth the road stays on top, as before
    // a little below the road: the depth buffer cannot tell 0.03 apart at a distance

  // --- road ---
  const pos = [], index = [];
  for (let i = 0; i < N; i++) {
    const p = pts[i], n = nors[i];
    pos.push(p.x + n.x * HALF_W, 0.03, p.z + n.z * HALF_W, p.x - n.x * HALF_W, 0.03, p.z - n.z * HALF_W);
    const a = i * 2, b = ((i + 1) % N) * 2; index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const uvk = th.pbr ? 0.3 : 0.12;   // photo textures are scaled so one tile is about 3 m of road
  const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * uvk, pos[i + 2] * uvk); // world-space mapping, no seams
  const side = []; for (let i = 0; i < N; i++) side.push(1, -1);   // across the road: +1 one edge, -1 the other (rubber lines, dusty edges)
  const rg = new THREE.BufferGeometry(); rg.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1)); rg.setAttribute('aRub', new THREE.Float32BufferAttribute(rubberLine(pts, tans), 2)); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(index); rg.computeVertexNormals();
  const asphalt = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#c8c8c8'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = 150 + Math.random() * 90; c.fillStyle = `rgba(${v},${v},${v},${0.35 + Math.random() * 0.4})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6); } }, false);
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping; asphalt.anisotropy = 8;
  const road = new THREE.Mesh(rg, th.img ? (th.pbr ? new THREE.MeshStandardMaterial({ color: 0xf0f0f0, map: imgTex(th.img + 'pbr/asphalt_color.jpg'), normalMap: dataTex(th.img + 'pbr/asphalt_normal.jpg'), normalScale: new THREE.Vector2(1.1, 1.1), roughnessMap: dataTex(th.img + 'pbr/asphalt_rough.jpg'), roughness: 1, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: 0xe8e8e8, map: imgTex(th.img + 'asphalt.jpg'), roughness: th.rough, side: THREE.DoubleSide }))
    : new THREE.MeshStandardMaterial({ color: th.road, map: asphalt, roughness: th.rough, metalness: th.night ? 0.25 : 0, side: THREE.DoubleSide }));
  if (th.img) asphalt.dispose();
  if (W && W.wet) { road.material.roughness = 0.34; road.material.metalness = 0.0; road.material.color.setHex(0xc8c8c8); }   // rain: dark, shiny asphalt
  if (th.img) {   // a lived-in road:
    if (!th.pbr) { road.material.bumpMap = road.material.map; road.material.bumpScale = 1.3; }   // the grain of the asphalt catches the sun dark rubber in the two wheel tracks, lighter dusty edges, big soft patches, a little shine where the rubber is
    road.material.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSide; attribute vec2 aRub; varying float vSide; varying vec2 vWp, vRub;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = aSide; vWp = position.xz; vRub = aRub;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying float vSide; varying vec2 vWp, vRub; float rubber = 0.0;
        float rh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float rn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(rh(i),rh(i+vec2(1,0)),f.x), mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        { float s = vSide, a = abs(s);
          float la = (a - 0.36) * 6.5, lb = s * 4.0;   // (squares written out: pow() of a negative number is undefined in GLSL and some phone GPUs return NaN)
          float lines = exp(-la * la) * 0.22 + exp(-lb * lb) * 0.08;   // old, faint wheel tracks + a little in the middle
          float d = s * ${HALF_W.toFixed(2)} - vRub.x, w1 = (abs(d) - 0.85) * 1.9, w2 = d * 0.29, px = fwidth(d);   // metres from the racing line: two dark tyre tracks in a softer band
          float streak = mix(rn(vec2(d * 5.0, 3.0)) * 0.6 + rn(vec2(d * 13.0, 9.0)) * 0.4, 0.5, smoothstep(0.05, 0.25, px));   // single tyres, drawn along the road
          rubber = (exp(-w1 * w1) * 0.42 + exp(-w2 * w2) * 0.52) * (0.35 + 1.3 * streak) * vRub.y;
          float blotch = rn(vWp * 0.035) * 0.6 + rn(vWp * 0.11) * 0.3 + rn(vWp * 0.9) * 0.1;
          float dust = smoothstep(0.78, 1.0, a) * 0.55;
          vec3 c = diffuseColor.rgb * (0.78 + 0.45 * blotch);
          c *= 1.0 - lines * 0.45; c = mix(c, vec3(0.62, 0.58, 0.5), dust * (1.0 - 0.7 * min(1.0, rubber))); c *= 1.0 - min(0.72, rubber * ${W && W.wet ? '0.35' : '0.62'});
          diffuseColor.rgb = c; }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float rl = (abs(vSide) - 0.36) * 6.5; roughnessFactor = clamp(roughnessFactor - exp(-rl * rl) * 0.10 - min(1.0, rubber) * 0.24, 0.3, 1.0);${W && W.wet ? `
        { float w = rn(vWp * vec2(0.09, 0.13)) * 0.65 + rn(vWp * 0.45) * 0.35, pud = smoothstep(0.50, 0.66, w + exp(-rl * rl) * 0.10);   // standing water: in the wheel tracks and in the hollows
          roughnessFactor = mix(0.42, 0.07, pud); diffuseColor.rgb *= mix(0.62, 0.34, pud); wetness = pud; }` : ''}`);
      if (W && W.wet) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( mix( normal, nonPerturbedNormal, wetness * 0.93 ) );').replace('void main() {', 'float wetness = 0.0;\nvoid main() {');
    };
    road.material.customProgramCacheKey = () => 'worn-road' + (W && W.wet ? 'W' : '');
  }
  road.receiveShadow = true; group.add(road);

  // dirt verge: a soft strip of bare soil beside the kerbs that fades into the grass
  if (th.img) {
    const vp = [], vu = [], vi = [], va = []; let v = 0, w0 = HALF_W + 1.4, w1 = HALF_W + 7;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      for (const s of [1, -1]) {
        for (const [p, n] of [[pts[i], nors[i]], [pts[j], nors[j]]]) for (const [off, al] of [[w0, 0.95], [w1, 0]]) { const x = p.x + n.x * s * off, z = p.z + n.z * s * off; vp.push(x, 0.035, z); vu.push(x * 0.18, z * 0.18); va.push(al); }
        vi.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); v += 4;
      }
    }
    const vg = new THREE.BufferGeometry(); vg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3)); vg.setAttribute('uv', new THREE.Float32BufferAttribute(vu, 2)); vg.setAttribute('aA', new THREE.Float32BufferAttribute(va, 1)); vg.setIndex(vi); vg.computeVertexNormals();
    const vm = new THREE.MeshStandardMaterial({ map: imgTex(th.img + (th.pbr ? 'pbr/soil_color.jpg' : 'gravel.jpg')), color: th.sandy ? new THREE.Color(...(th.groundTint.map((v, k) => v * [0.62, 0.62, 0.95][k]))) : th.pbr ? 0xffffff : 0xc9a77a, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    vm.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aA; varying float vAA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAA = aA;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAA;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vAA;');
    };
    vm.customProgramCacheKey = () => 'verge';
    const verge = new THREE.Mesh(vg, vm); verge.receiveShadow = true; verge.renderOrder = 1; group.add(verge);
  }

  // gravel run-off on the outside of the corners, between the kerb and the guard rail (where driving off slows you down)
  if (th.img) {
    const gp = [], gu = [], gi = []; let v = 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, a0 = tans[(i - 8 + N) % N], a1 = tans[(i + 8) % N], turn = a0.x * a1.z - a0.z * a1.x;   // > 0: bends one way
      if (Math.abs(turn) < 0.12) continue;
      const s = turn > 0 ? -1 : 1, i0 = HALF_W + 1.4, o0 = BARRIER - 0.6;   // outside of the bend
      for (const [p, n] of [[pts[i], nors[i]], [pts[j], nors[j]]]) for (const off of [i0, o0]) { const x = p.x + n.x * s * off, z = p.z + n.z * s * off; gp.push(x, 0.04, z); gu.push(x * 0.15, z * 0.15); }
      gi.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); v += 4;
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); gg.setIndex(gi); gg.computeVertexNormals();
    const gravel = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: imgTex(th.img + (th.pbr ? 'pbr/gravel_color.jpg' : 'gravel.jpg')), normalMap: th.pbr ? dataTex(th.img + 'pbr/gravel_normal.jpg') : null, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));
    gravel.receiveShadow = true; group.add(gravel);
  }

  // kerbs. (205) A low, rounded profile that starts on the edge of the asphalt, 3 m blocks, ribs across, worn paint with the concrete showing and dark rubber where the wheels run.
  if (LOOK) { const PR = [[-0.06, 0.034], [0.25, 0.054], [0.95, 0.066], [1.25, 0.056], [1.42, -0.06]]   /* (stays below 0.075: tyre marks and the cars' shadows lie there) */, M = PR.length, kp = [], kk = [], kt = [], ki = [], lap = N * track.spacing, blocks = Math.max(2, Math.round(lap / 6) * 2);
    for (const s of [1, -1]) { const v0 = kp.length / 3;
      for (let i = 0; i <= N; i++) { const a = pts[i % N], n = nors[i % N], t = tans[i % N]; for (const [o, y] of PR) { const d = (HALF_W + o) * s; kp.push(a.x + n.x * d, y, a.z + n.z * d); kk.push(i / N * blocks, o); kt.push(t.x, t.z); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j++) { const q = v0 + i * M + j; if (s > 0) ki.push(q, q + 1, q + M, q + M, q + 1, q + M + 1); else ki.push(q, q + M, q + 1, q + M, q + M + 1, q + 1); } }
    const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3)); kg.setAttribute('aK', new THREE.Float32BufferAttribute(kk, 2)); kg.setAttribute('aT', new THREE.Float32BufferAttribute(kt, 2)); kg.setIndex(ki); kg.computeVertexNormals();
    const wet = !!(W && W.wet), km = new THREE.MeshStandardMaterial({ roughness: wet ? 0.3 : 0.74, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    km.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aK, aT; varying vec2 vK, vKw; varying vec3 vKt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK; vKw = position.xz; vKt = normalMatrix * vec3(aT.x, 0.0, aT.y);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vK, vKw; varying vec3 vKt;\n' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
        float kw = fwidth(vK.x), kf = fract(vK.x * 0.5) * 2.0, m = vK.x * 3.0, rf = 1.0 - smoothstep(0.10, 0.35, kw * 3.0 * 4.0), rib = 0.5 + 0.5 * cos(m * 25.1327);   // four ribs per metre, gone where they would only flicker
        float wh = smoothstep(-kw, kw, kf - 1.0) * (1.0 - smoothstep(2.0 - kw, 2.0 + kw, kf)) + (1.0 - smoothstep(-kw, kw, kf)); wh = mix(wh, 0.5, smoothstep(0.5, 1.4, kw));
        float a1 = rn(vKw * 0.7), a2 = rn(vKw * 3.1 + 4.0), fx = max(fwidth(vKw.x), fwidth(vKw.y)), fy = fwidth(vK.y), a3 = mix(rn(vKw * 14.0), 0.5, smoothstep(0.03, 0.09, fx)), wear = a1 * 0.45 + a2 * 0.33 + a3 * 0.22;
        vec3 paint = mix(vec3(0.56, 0.035, 0.028), vec3(0.80, 0.79, 0.75), wh) * (0.86 + 0.22 * a2), bare = vec3(0.34, 0.325, 0.30) * (0.75 + 0.5 * a3);
        paint = mix(paint, bare, 0.85 * smoothstep(0.56, 0.68, wear + 0.10 * rib * rf));   // the paint goes first on top of the ribs
        float run = exp(-pow(abs(vK.y - 0.42) * 2.6, 2.0)), marks = smoothstep(0.42, 0.8, mix(rn(vec2(vK.y * 9.0, m * 0.11)), 0.5, smoothstep(0.05, 0.14, fy)) * 0.6 + mix(rn(vec2(vK.y * 31.0, m * 0.23 + 8.0)), 0.5, smoothstep(0.012, 0.04, fy)) * 0.4);
        paint *= 1.0 - run * (0.22 + 0.62 * marks);
        float joint = 1.0 - smoothstep(0.004, 0.010 + kw, min(fract(vK.x), 1.0 - fract(vK.x))); paint *= 1.0 - 0.55 * joint * (1.0 - smoothstep(0.02, 0.12, kw));
        paint *= 1.0 - 0.30 * (1.0 - rib) * rf; paint = mix(paint, vec3(0.20, 0.17, 0.11), smoothstep(1.18, 1.42, vK.y) * 0.75);   // earth on the outer edge
        diffuseColor.rgb = paint${wet ? ' * 0.62' : ''};`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + normalize(vKt) * sin(vK.x * 75.3982) * 0.38 * rf);'); };
    km.customProgramCacheKey = () => 'kerb2' + (wet ? 'W' : ''); const k = new THREE.Mesh(kg, km); k.name = 'kerbs'; k.receiveShadow = true; group.add(k); }
  else { const kp = [], kc = [], ki = [], red = new THREE.Color(0xd32f2f), white = new THREE.Color(0xf5f5f5); let v = 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, col = (Math.floor(i / 4) % 2) ? red : white;
      for (const s of [1, -1]) {
        const a = pts[i], b = pts[j], na = nors[i], nb = nors[j], i0 = HALF_W, o0 = HALF_W + 1.4;
        for (const [x, z] of [[a.x + na.x*s*i0, a.z + na.z*s*i0], [a.x + na.x*s*o0, a.z + na.z*s*o0], [b.x + nb.x*s*i0, b.z + nb.z*s*i0], [b.x + nb.x*s*o0, b.z + nb.z*s*o0]]) { kp.push(x, 0.05, z); kc.push(col.r, col.g, col.b); }
        ki.push(v, v+1, v+2, v+2, v+1, v+3); v += 4;
      }
    }
    const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3)); kg.setAttribute('color', new THREE.Float32BufferAttribute(kc, 3)); kg.setIndex(ki); kg.computeVertexNormals();
    const k = new THREE.Mesh(kg, LOOK ? grime(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.72 }), 'kerb', 'float gk = rn(vGp.xz * 0.6) * 0.6 + rn(vGp.xz * 4.0) * 0.4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.095, 0.09), 0.18 + 0.5 * smoothstep(0.45, 0.95, gk));') : new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })); k.receiveShadow = true; group.add(k); }

  // centre dashes
  { const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 0.02, 0.5), new THREE.MeshBasicMaterial({ color: 0xdddddd }), N / 10);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < N / 10; k++) { const i = k * 10 % N; q.setFromAxisAngle(up, Math.atan2(-tans[i].z, tans[i].x)); m4.compose(new THREE.Vector3(pts[i].x, LOOK && !k ? -3 : 0.06, pts[i].z), q, s1); dash.setMatrixAt(k, m4); }   // (none on the chequered line)
    group.add(dash); }

  // guard rails (solid walls with posts)
  { const wp = [], wc = [], wi = [], red = new THREE.Color(th.wall ? th.wall[0] : th.night ? 0x8a2020 : 0xd32f2f), white = new THREE.Color(th.wall ? th.wall[1] : th.night ? 0x9aa0a8 : 0xeeeeee); let v = 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, col = (Math.floor(i / 6) % 2) ? red : white;
      for (const s of [1, -1]) {
        const a = pts[i], b = pts[j], na = nors[i], nb = nors[j];
        const ax = a.x + na.x * s * BARRIER, az = a.z + na.z * s * BARRIER, bx = b.x + nb.x * s * BARRIER, bz = b.z + nb.z * s * BARRIER;
        if (LOOK) {   // (204) a concrete race barrier: sloping foot, upright face, flat top, back side (the face the car meets stays at BARRIER)
          const P = [[0, 0], [0.2, 0.32], [0.3, 1.02], [0.36, 1.1], [0.62, 1.1], [0.8, 0]];
          for (let k = 0; k < P.length - 1; k++) { for (const [o, y] of [P[k], P[k + 1]]) for (const [q, n] of [[a, na], [b, nb]]) { wp.push(q.x + n.x * s * (BARRIER + o), y, q.z + n.z * s * (BARRIER + o)); wc.push(col.r, col.g, col.b); }
            if (s > 0) wi.push(v, v+1, v+2, v+2, v+1, v+3); else wi.push(v, v+2, v+1, v+2, v+3, v+1); v += 4; }
          continue;
        }
        for (const [x, y, z] of [[ax, 0, az], [ax, 1.1, az], [bx, 0, bz], [bx, 1.1, bz]]) { wp.push(x, y, z); wc.push(col.r, col.g, col.b); }
        wi.push(v, v+1, v+2, v+2, v+1, v+3); v += 4;
      }
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3)); wg.setIndex(wi); wg.computeVertexNormals();
    const w = new THREE.Mesh(wg, LOOK ? grime(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.66 }), 'wall', 'float gw = rn(vec2(vGp.x + vGp.z * 1.3, vGp.y * 1.5) * 0.5) * 0.5 + rn(vec2(vGp.x - vGp.z * 0.7, vGp.y * 1.2) * 2.3) * 0.3 + rn(vec2(vGp.x + vGp.z * 0.4, vGp.y * 0.4) * 11.0) * 0.2; diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(0.0, 0.6, vGp.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.185, 0.165), 0.42 * smoothstep(0.35, 0.95, gw));') : new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 })); w.castShadow = true; w.receiveShadow = LOOK; group.add(w); w.name = 'railwall'; if (LOOK) railReady(w, group, pts, nors, N, BARRIER); else railGone();
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 1.5, 0.3), new THREE.MeshStandardMaterial({ color: 0x555a60 }), Math.ceil(N / 7) * 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1); let c = 0;
    for (let i = 0; i < N; i += 7) for (const s of [1, -1]) { m4.compose(new THREE.Vector3(pts[i].x + nors[i].x * s * (BARRIER + 0.1), 0.75, pts[i].z + nors[i].z * s * (BARRIER + 0.1)), q, s1); posts.setMatrixAt(c++, m4); } posts.name = 'railposts';
    group.add(posts); }

  // --- start / finish gantry ---
  clearPit();
  if (LOOK) { gridPaint({ group, pts, tans, HALF_W, wet: !!(W && W.wet), slots: Array.from({ length: 8 }, (_, k) => { const i = (N - 8 - k * 9 + N) % N, d = (k % 2 ? -1 : 1) * 4; return { x: pts[i].x + nors[i].x * d, z: pts[i].z + nors[i].z * d, h: Math.atan2(-tans[i].z, tans[i].x) }; }) });   // (the places of gridSlot in game.js)
    gantry({ group, pts, tans, BARRIER, night: th.night || !!(W && W.night), mobile }); }
  else { const g = new THREE.Group(), tex = canvasTex(512, 96, (c, w, h) => { c.fillStyle = '#15181d'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.font = 'bold 56px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('START / FINISH', w / 2, h / 2 + 3); for (let i = 0; i < 32; i++) { c.fillStyle = (i % 2) ? '#fff' : '#111'; c.fillRect(i * 16, 0, 16, 8); c.fillRect(i * 16, h - 8, 16, 8); } });
    const half = BARRIER - 1; const mat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.5, roughness: 0.5 });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8.5, 0.8), mat); p.position.set(0, 4.25, s * half); p.castShadow = true; g.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1, 2.4, half * 2 + 1), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: th.night ? 0.9 : 0.15 }));
    beam.position.set(0, 8.2, 0); beam.rotation.y = 0; g.add(beam);
    g.position.set(pts[0].x, 0, pts[0].z); g.rotation.y = Math.atan2(-tans[0].z, tans[0].x); group.add(g);
    // checkered line
    const cv = canvasTex(128, 32, (c) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x * 8, y * 8, 8, 8); } });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(3, HALF_W * 2), new THREE.MeshBasicMaterial({ map: cv })); line.rotation.x = -Math.PI / 2; line.position.y = 0.07; g.add(line); }

  // --- grandstands, crowd, pit building, tyres, marshals, bridge (the old single box only for the themes without) ---
  cullReset(); const keepOut = th.stands ? addSpectators({ group, pts, tans, nors, N, BARRIER, spacing: track.spacing, mobile, rnd: (() => { let sd = 91 + idx * 17; return () => (sd = (sd * 16807) % 2147483647) / 2147483647; })(), count: th.stands, fansK: th.fans || 1, pit: LOOK ? { night: th.night || !!(W && W.night), wet: !!(W && W.wet) } : null }) : [];
  plant({ group, pts, nors, N, BARRIER, theme: th }, keepOut);   // (201) the motel
  if (!th.stands) { const i = 28, side = 1, off = BARRIER + 14;
    const tex = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#2b3038'; c.fillRect(0, 0, w, h); for (let y = 6; y < h; y += 9) for (let x = 4; x < w; x += 7) { c.fillStyle = `hsl(${Math.random() * 360},70%,${50 + Math.random() * 20}%)`; c.fillRect(x, y, 4, 5); } });
    const st = new THREE.Mesh(new THREE.BoxGeometry(60, 9, 8), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: th.night ? 0.5 : 0 }));
    st.position.set(pts[i].x + nors[i].x * side * off, 4.5, pts[i].z + nors[i].z * side * off); st.rotation.y = Math.atan2(-tans[i].z, tans[i].x); st.castShadow = true; group.add(st);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(62, 0.5, 11), new THREE.MeshStandardMaterial({ color: 0xcfd4da })); roof.position.copy(st.position); roof.position.y = 11; roof.rotation.y = st.rotation.y; group.add(roof); }

  // --- (preview 16) braking boards: 150 / 100 / 50 m before every real corner, on the outside of the bend, just behind the guard rail, facing the driver.
  // Four instanced meshes for the whole lap (one per number + the posts).
  { const turnAt = i => { const a0 = tans[(i - 8 + N) % N], a1 = tans[(i + 8) % N]; return a0.x * a1.z - a0.z * a1.x; };
    const zones = []; let inZ = false;
    for (let i = 0; i < N; i++) { const t = turnAt(i), hard = Math.abs(t) > 0.3; if (hard && !inZ) zones.push({ i0: i, s: t > 0 ? -1 : 1, n: 0 }); if (hard) zones[zones.length - 1].n++; inZ = hard; }
    if (zones.length > 1 && inZ && zones[0].i0 === 0) { zones[zones.length - 1].n += zones[0].n; zones.shift(); }   // a corner across the start line is one corner
    const near = (i, z0) => zones.some(z => z !== z0 && ((i - z.i0 + N) % N) < z.n + 6);   // inside (or just after) another corner
    const boards = [[], [], []], posts = [];
    for (const z of zones) { if (z.n < 4) continue;
      [150, 100, 50].forEach((d, k) => { const i = ((z.i0 - Math.round(d / track.spacing)) % N + N) % N; if (near(i, z)) return;
        const off = BARRIER + 1.8, x = pts[i].x + nors[i].x * z.s * off, zz = pts[i].z + nors[i].z * z.s * off;
        if (keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - zz) ** 2 < kr * kr)) return;
        const rot = Math.atan2(-tans[i].x, -tans[i].z); boards[k].push([x, zz, rot]); posts.push([x, zz, rot]); }); }
    const panelG = new THREE.PlaneGeometry(2.6, 1.6).translate(0, 2.2, 0), postG = new THREE.BoxGeometry(0.16, 1.5, 0.16).translate(0, 0.75, 0), m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    ['150', '100', '50'].forEach((txt, k) => { if (!boards[k].length) return;
      const tex = canvasTex(128, 80, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d32020'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#111'; c.font = 'bold 46px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2 + 2); });
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: th.night ? 0.35 : 0.05 });
      const im = new THREE.InstancedMesh(panelG, mat, boards[k].length); im.name = 'brakeboard' + txt;
      boards[k].forEach(([x, z, r], j) => { m4.compose(new THREE.Vector3(x, 0, z), qq.setFromAxisAngle(up, r), one); im.setMatrixAt(j, m4); }); group.add(im); });
    if (posts.length) { const back = new THREE.InstancedMesh(panelG.clone().rotateY(Math.PI), new THREE.MeshStandardMaterial({ color: 0x6a7078, roughness: 0.8 }), posts.length); back.name = 'brakeback';   // (SM10) a plain back: the numbers were seen mirrored from behind
      posts.forEach(([x, z, r], j) => { m4.compose(new THREE.Vector3(x, 0, z), qq.setFromAxisAngle(up, r), one); back.setMatrixAt(j, m4); }); group.add(back); }
    if (posts.length) { const pm = new THREE.InstancedMesh(postG, new THREE.MeshStandardMaterial({ color: 0x8a9099, roughness: 0.6, metalness: 0.3 }), posts.length); pm.name = 'brakeposts';
      posts.forEach(([x, z, r], j) => { m4.compose(new THREE.Vector3(x, 0, z), qq.setFromAxisAngle(up, r), one); pm.setMatrixAt(j, m4); }); pm.castShadow = !mobile; group.add(pm); }
    track.brakeBoards = posts.length; }

  // --- billboards ---
  { const slogans = ['NITRO BOOST', 'DRIFT KING', 'SCULTA 3D', 'FULL SEND', 'GRIP & GRIN', 'TURBO WORKS', 'RACE DAY', 'APEX FUEL'];
    slogans.forEach((txt, k) => {
      const i = Math.floor((k + 0.5) / slogans.length * N + 40) % N, s = k % 2 ? 1 : -1, off = BARRIER + 9;
      const tex = canvasTex(256, 96, (c, w, h) => { const hue = (k * 47) % 360; c.fillStyle = `hsl(${hue},70%,40%)`; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 36px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2); c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(4, 4, w - 8, h - 8); });
      const bg = new THREE.Group(), face = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: th.night ? 0.9 : 0.12 }));
      face.position.y = 6; bg.add(face);
      const back = new THREE.Mesh(new THREE.BoxGeometry(16.3, 6.3, 0.24), new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.8 })); back.name = 'signback'; back.position.set(0, 6, -0.16); back.castShadow = true; bg.add(back);   // (205) a plain back: the writing was seen mirrored from behind
      for (const dx of [-6, 6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 0.4), new THREE.MeshStandardMaterial({ color: 0x444a52 })); p.position.set(dx, 3, -0.5); bg.add(p); }
      bg.position.set(pts[i].x + nors[i].x * s * off, 0, pts[i].z + nors[i].z * s * off);
      bg.rotation.y = Math.atan2(-tans[i].z, tans[i].x) + Math.PI; // face into the track
      if (s < 0) bg.rotation.y += Math.PI; group.add(bg);   // (the sign stands on the left of the road: turn it round, or its text reads mirrored from the track)
    }); }

  // --- scenery ---
  const sea = th.sea;
  let seed = 7 + idx * 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const far = (x, z, d) => { let min = 1e9; for (let i = 0; i < N; i += 3) { const dx = pts[i].x - x, dz = pts[i].z - z; min = Math.min(min, dx * dx + dz * dz); } return min >= d * d; };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), V = (x, y, z) => new THREE.Vector3(x, y, z), up = V(0, 1, 0);
  const scatter = (count, tries, minD, area, place) => { area = th.area || area; let c = 0; for (let t = 0; t < tries && c < count; t++) { const x = (rnd() - 0.5) * area[0], z = (rnd() - 0.5) * area[1]; if (!far(x, z, minD) || inSea(sea, x, z, 12) || keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < kr * kr)) continue; place(c++, x, z); } return c; };
  desertOff(); if (th.scene) dressPlace({ wet: !!(W && W.rain), group, th, pts, nors, tans, N, BARRIER, far, keepOut, rnd, mobile, windU });
  if (th.deco === 'forest') {
    nearMeshes = []; lods = []; lodT = 9; const mine = group, cones = () => {   // the original trees: a brown trunk and a green cone
      const cnt = mobile ? 130 : 260;
      const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 3, 6), new THREE.MeshStandardMaterial({ color: 0x6d4c2f }), cnt);
      const leaves = new THREE.InstancedMesh(new THREE.ConeGeometry(3.2, 8, 7), new THREE.MeshStandardMaterial({ color: 0x2e6b34 }), cnt);
      const c = scatter(cnt, 4000, BARRIER + 8, [900, 700], (k, x, z) => { const s = 0.8 + rnd() * 0.9; m4.compose(V(x, 1.5 * s, z), q.identity(), V(s, s, s)); trunks.setMatrixAt(k, m4); m4.compose(V(x, 6.5 * s, z), q.identity(), V(s, s, s)); leaves.setMatrixAt(k, m4); });
      trunks.count = leaves.count = c; trunks.castShadow = leaves.castShadow = true; group.add(trunks, leaves);
    };
    if (!th.trees) cones();
    else loadTrees(HERO_TREES ? th.trees.filter(t => (NEW_TREES ? /^nt_/ : /^(nt_|gr_)/).test(t[0])).concat(NEW_TREES ? [] : TREE_LITE, NEW_TREES ? [] : TREE_HI) : th.trees.filter(t => !/^(nt_|gr_)/.test(t[0])), th.img).then(files => {
      if (group !== mine) return;
      const kinds = th.kinds || { a: .28, b: .2, c: .14, d: .24, e: .14 }, models = NEW_TREES ? files.concat(makeGrass(mobile), makeTrees(floor ? { ...kinds, u: 1 } : kinds).map(m => ({ ...m, w: m.name[1] === 'l' ? kinds[m.name.slice(3)] || 0 : 0 }))) : files;   // another track was built meanwhile
      // phones: the natural trees are ~200 triangles each, so there are fewer of them (210 / 150 instead of 380 / 260)
      const hero = m => /^(nt_|gr_|th_)/.test(m.name), cnt = th.treesNear ? (mobile ? (HERO_TREES ? 210 : 380) : 760) : (mobile ? (HERO_TREES ? 150 : 260) : 420), spots = models.map(() => []), tk = th.trees4 || 1, wsum = models.reduce((t, m) => t + (hero(m) ? 0 : m.w), 0), col = new THREE.Color();
      // the Eifel Ring runs through a forest: most trees stand close to the track (within ~95 m), denser near the barrier
      const near = (count, minD, maxD, place) => { let c = 0; for (let t = 0; t < count * 10 && c < count; t++) { const i = Math.floor(rnd() * N), sd = rnd() < 0.5 ? -1 : 1, off = minD + (maxD - minD) * Math.pow(rnd(), 1.7), x = pts[i].x + nors[i].x * sd * off + (rnd() - 0.5) * 6, z = pts[i].z + nors[i].z * sd * off + (rnd() - 0.5) * 6; if (!far(x, z, minD) || inSea(sea, x, z, 12) || keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < kr * kr)) continue; place(c++, x, z); } return c; };
      (th.treesNear ? (cb => near(Math.round(cnt * tk), BARRIER + 8, 95, cb)) : NEW_TREES ? (cb => { near(Math.round(cnt * 0.75 * tk), BARRIER + 9, 90, cb); scatter(Math.round(cnt * 0.6 * tk), 4000, BARRIER + 30, [900, 700], cb); }) : (cb => scatter(cnt, 4000, BARRIER + 8, [900, 700], cb)))((k, x, z) => { let r = rnd() * wsum, i = 0; while (i < models.length - 1 && (r > models[i].w || hero(models[i]))) { if (!hero(models[i])) r -= models[i].w; i++; } spots[i].push([x, z, rnd(), rnd()]); });
      // the detailed natural trees (the Quaternius nt_* models, ~540 triangles each) stand along the first stretch after the start line, close to the car, where they are easy to see
      { const heroIdx = models.map((m, i) => m.name.startsWith('nt_') ? i : -1).filter(i => i >= 0); const want = mobile ? 14 : 30; let put = 0;
        for (let t = 0; t < want * 30 && put < want && heroIdx.length; t++) { const i = ((Math.floor(-10 + rnd() * 70) % N) + N) % N, sd = rnd() < 0.5 ? -1 : 1, off = BARRIER + 5 + rnd() * 26, x = pts[i].x + nors[i].x * sd * off, z = pts[i].z + nors[i].z * sd * off;
          if (!far(x, z, BARRIER + 4) || keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < (kr + 4) ** 2)) continue; spots[heroIdx[put % heroIdx.length]].push([x, z, rnd(), rnd()]); put++; } }
      // grass tufts (Quaternius, CC0, 155 / 326 triangles): all around the lap, on the strip between the kerb and the guard rail and just outside the rail, in loose clumps
      { const gi = models.map((m, i) => m.name.startsWith('gr_') ? i : -1).filter(i => i >= 0); const want = mobile ? 220 : 1700, first = []; let put = 0;   // phones: fewer tufts, and only the short ones
        for (let t = 0; t < want * 8 && put < want && gi.length; t++) { const i = Math.floor(rnd() * N), sd = rnd() < 0.5 ? -1 : 1, off = rnd() < 0.6 ? HALF_W + 3 + rnd() * Math.max(0.5, BARRIER - HALF_W - 4.2) : BARRIER + 1.4 + Math.pow(rnd(), 1.5) * 14, x = pts[i].x + nors[i].x * sd * off + (rnd() - 0.5) * 2, z = pts[i].z + nors[i].z * sd * off + (rnd() - 0.5) * 2;
          if (!far(x, z, HALF_W + 2.6) || keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < (kr + 2) ** 2)) continue;
          for (let c = 0; c < 3 && put < want; c++) { const to = spots[gi[mobile || rnd() < 0.7 ? 0 : gi.length - 1]], sp = [x + (rnd() - 0.5) * 1.6, z + (rnd() - 0.5) * 1.6, rnd(), rnd()]; if (NEW_TREES) first.push([...sp, i]); else to.push(sp); put++; } }

        if (NEW_TREES) {   // (205) blades of our own (trees.js): the clumps above become patches of short grass, and long grass stands where no mower gets: along both sides of the walls
          const short = spots[gi[0]], tall = spots[gi[1]]; let gs = 991 + idx; const gr = () => (gs = (gs * 16807) % 2147483647) / 2147483647;
          const trap = Array.from({ length: N }, (_, i) => { const a = tans[(i - 8 + N) % N], b = tans[(i + 8) % N], t = a.x * b.z - a.z * b.x; return Math.abs(t) < 0.12 ? 0 : t > 0 ? -1 : 1; });   // (the side with gravel, as built above)
          const put1 = (to, i, x, z, r) => { const o = (x - pts[i].x) * nors[i].x + (z - pts[i].z) * nors[i].z, d = Math.abs(o); if (d < HALF_W + 1.75 || (d > BARRIER - 0.1 && d < BARRIER + 0.95) || (d < BARRIER - 0.5 && (trap[i] === Math.sign(o) || trap[(i + 1) % N] === Math.sign(o) || trap[(i + N - 1) % N] === Math.sign(o)))) return;
            if (!far(x, z, Math.min(d - 0.4, BARRIER + 0.8)) || inSea(sea, x, z, 4) || onApron(x, z)) return; to.push([x, z, r, gr()]); };
          const thin = th.sandy ? 0.3 : 1;
          for (const [x, z, r, , i] of first) { if (gr() > thin) continue; put1(short, i, x, z, r); for (let c = mobile ? 1 : 4; c > 0; c--) { const a = gr() * 6.283, d = 0.25 + gr() * 1.1; put1(short, i, x + Math.cos(a) * d, z + Math.sin(a) * d, gr() * 0.9 - 0.2); } }
          const step = (mobile ? 1.6 : 0.36) / track.spacing;
          for (const s of [1, -1]) for (const side of [-1, 1]) for (let u = 0; u < N; u += step) { const i = Math.floor(u), f = u - i, j = (i + 1) % N, m = u * track.spacing, k = 0.62 + 0.26 * Math.sin(m * 0.113 + s * 2 + side) + 0.24 * Math.sin(m * 0.37 + s + side * 3); if (gr() > k * thin * (side < 0 ? 1 : 0.35)) continue;
            const o = s * (side < 0 ? BARRIER - 0.12 - gr() * gr() * 0.7 : BARRIER + 0.98 + gr() * gr() * 1.1), x = (pts[i].x + nors[i].x * o) * (1 - f) + (pts[j].x + nors[j].x * o) * f, z = (pts[i].z + nors[i].z * o) * (1 - f) + (pts[j].z + nors[j].z * o) * f;
            put1(k > 0.45 && gr() < 0.75 ? tall : short, i, x, z, k * 1.2 - 0.6 + gr() * 0.4); }
          grassU.wind = windU; grassU.dry.value = th.dry ? 0.75 : 0; grassU.sand.value = th.sandy ? 1 : 0; const gc = models[gi[0]].parts[0].mat.color; gc.setRGB(1, 1, 1); if (W) gc.setRGB(...(th.sandy ? (W.ground || W.tint) : W.tint.map(v => Math.min(1, v + 0.15))));
        } }
      if (sea && sea.palms) { const pi = models.findIndex(m => m.name === 'tl_p'); if (pi >= 0) for (const [x, z] of sea.palms) spots[pi].push([x, z, rnd() * 0.5, rnd()]); }   // (205) the row of palms along the harbour
      if (NEW_TREES && th.belt) { let bs = 313; const br = () => (bs = (bs * 16807) % 2147483647) / 2147483647, ix = models.map((m, i) => /^tl_[bas]$/.test(m.name) ? i : -1).filter(i => i >= 0);   // (205) a belt of trees between the lawn and the town behind it
        for (let k = 0, c = 0; k < 2000 && c < (mobile ? 90 : 330) && ix.length; k++) { const a = br() * 6.283, d = 490 + br() * 85, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.92; if (!far(x, z, BARRIER + 34)) continue; spots[ix[Math.floor(br() * ix.length)]].push([x, z, br(), br()]); c++; } }
      if (NEW_TREES && !mobile && !ctx.phone && th.woods) {   // (never on a touch screen, not even on High)
          // (205) the edge of a deep forest behind the first trees: rows close together along whole stretches of the road, open meadow in between. From the car only the first rows can be seen, so
        // only those are planted; mostly firs, taller at the back. th.woods: how much of the lap has forest (0..1). Its own dice: the trees above stay where they were
        let ws = 77 + idx; const wr = () => (ws = (ws * 16807) % 2147483647) / 2147483647, L = N * track.spacing, grid = new Map(), GAP = 4.6;
        const fir = models.map((m, i) => /^tl_[de]$/.test(m.name) ? i : -1).filter(i => i >= 0), leaf = models.map((m, i) => /^tl_[abc]$/.test(m.name) ? i : -1).filter(i => i >= 0), cut = 1 - 2 * th.woods;
        const free = (x, z) => { const a = Math.floor(x / GAP), b = Math.floor(z / GAP); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const o = grid.get((a + u) + ',' + (b + v)); if (o && (o[0] - x) ** 2 + (o[1] - z) ** 2 < GAP * GAP * 0.6) return false; } grid.set(a + ',' + b, [x, z]); return true; };
        for (const sd of [1, -1]) for (let row = 0; row < 4; row++) for (let u = 0; u < L; u += GAP * (row < 2 ? 1 : 1.35)) {
          const p = u / L * 6.283, k = Math.sin(p * 5 + sd * 2 + idx) * 0.55 + Math.sin(p * 11 + sd + idx * 2) * 0.35 + Math.sin(p * 23 + sd * 3) * 0.2; if (k < cut + row * 0.05) continue;   // here the forest stands
          const i = Math.floor(u / track.spacing) % N, off = BARRIER + 15 + 7 * Math.sin(p * 17 + sd) + row * 6.5 + wr() * 4.5, x = pts[i].x + nors[i].x * sd * off + tans[i].x * (wr() - 0.5) * 3, z = pts[i].z + nors[i].z * sd * off + tans[i].z * (wr() - 0.5) * 3;
          if (!far(x, z, BARRIER + 7) || inSea(sea, x, z, 14) || keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < (kr + 4) ** 2) || !free(x, z)) continue;
          const from = fir.length && (!leaf.length || wr() < (row ? 0.85 : 0.65)) ? fir : leaf; if (!from.length) break; spots[from[Math.floor(wr() * from.length)]].push([x, z, Math.min(1, wr() * 0.6 + row * 0.13), wr(), row > 1]); } }   // (last: inside the forest, its shadow on the ground is seen by nobody)
      if (NEW_TREES && floor) {   // (205) the forest floor: young firs and ferns at the edge of the forest, needles and moss on the ground under the trees
        let ws = 913 + idx; const wr = () => (ws = (ws * 16807) % 2147483647) / 2147483647, all = []; models.forEach((m, i) => { if (/^tl_[a-e]$/.test(m.name)) for (const [x, z, r1] of spots[i]) all.push([x, z, m.h * (0.85 + 0.4 * r1) * (/[de]$/.test(m.name) ? 0.72 : 0.8)]); });
        if (all.length) { const wood = woodMap(all); ground.material.woodPicture = floor.tex.value = wood.tex; floor.at.value.set(...wood.at);   // (as a property of the material it is freed together with it)
          const edge = (want, near, far2, lo, put) => { for (let k = 0, c = 0; k < want * 12 && c < want; k++) { const i = Math.floor(wr() * N), sd = wr() < 0.5 ? -1 : 1, off = BARRIER + near + (far2 - near) * Math.pow(wr(), 1.3), x = pts[i].x + nors[i].x * sd * off + (wr() - 0.5) * 5, z = pts[i].z + nors[i].z * sd * off + (wr() - 0.5) * 5; if (wood.read(x, z) < lo || !far(x, z, BARRIER + 1.8) || inSea(sea, x, z, 6) || keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < (kr + 1) ** 2)) continue; put(x, z); c++; } };
          const young = models.map((m, i) => /^tl_[de]$/.test(m.name) ? i : -1).filter(i => i >= 0); if (young.length) edge(Math.round(th.woods * 420), 9, 26, 0.12, (x, z) => spots[young[Math.floor(wr() * young.length)]].push([x, z, -1.75 + 0.75 * wr(), wr()]));   // 15 to 45 % of a grown tree
          const bush = models.findIndex(m => m.name === 'tl_u'); if (bush >= 0) edge(Math.round(th.woods * 900), 4, 19, 0.08, (x, z) => spots[bush].push([x, z, -1.15 + 1.1 * wr(), wr()]));   // 1 to 2.2 m: they look over the wall
          const at = []; edge(Math.round(th.woods * 3000), 4, 20, 0.08, (x, z) => { for (let c = 1 + Math.floor(wr() * 4); c > 0; c--) at.push([x + (wr() - 0.5) * 2.6, z + (wr() - 0.5) * 2.6]); });
          if (at.length) { const f = makeFern(), geo = f.geo.clone(), im = new THREE.InstancedMesh(geo, f.mat, at.length); if (!f.mat.userData.sway) swayMaterial(f.mat, 1.0); at.forEach(([x, z], k) => { const s = 1.3 + wr() * 1.3, v = 1.2 + wr() * 0.6; im.setMatrixAt(k, m4.compose(V(x, -0.08, z), q.setFromAxisAngle(up, wr() * 6.283), V(s, s * (0.8 + wr() * 0.4), s))); im.setColorAt(k, col.setRGB(v * 1.05, v * 1.15, v * 0.7)); }); im.name = 'ferns'; group.add(cull(im, 60)); } } }
      if (NEW_TREES && !mobile && ctx.sun) { const L = []; models.forEach((m, i) => { if (m.name.startsWith('tl_')) for (const [x, z, r1, r2, inside] of spots[i]) if (!inside) L.push([x, z, m.h * (0.85 + 0.4 * r1), r2, m.name[3]]); }); const soft = !!(W && W.rain); if (L.length) group.add(farTreeShadows(L, new THREE.Vector3(...sunC[2]), ctx.sun.target.position, soft, soft ? 0.5 : 0.56, scene.fog)); }
      if (NEW_TREES && mobile) { const L = []; models.forEach((m, i) => { if (m.name.startsWith('tl_')) for (const [x, z, r1] of spots[i]) L.push([x, z, m.h * (0.85 + 0.4 * r1)]); }); if (L.length) group.add(treeShadows(L, new THREE.Vector3(...sunC[2]))); }
      models.forEach((m, i) => {
        const all = spots[i]; if (m.name.startsWith('th_') || !all.length) return;
        if (m.name.startsWith('tl_')) { forestTier(m, all, models.find(x => x.name === m.name.replace('tl_', 'th_')), group, mobile); return; }   // (205) the forest: one drawing per kind of tree
        // grass is spread over the whole lap, in 160 m cells: one small instanced mesh per cell, drawn only while the camera is near it
        const cells = new Map(); if (m.name.startsWith('gr_')) { const CS = NEW_TREES ? 70 : 160; for (const sp of all) { const key = Math.floor(sp[0] / CS) + ',' + Math.floor(sp[1] / CS); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(sp); } } else cells.set('all', all);
        [...cells.values()].forEach(list => {
        m.parts.forEach((part, pi) => {
          const mesh = new THREE.InstancedMesh(part.geo, part.mat, list.length); mesh.name = m.name;
          list.forEach(([x, z, r1, r2], k) => {
            const sc = m.h / m.sizeY * (0.85 + 0.4 * r1);
            m4.compose(V(x, -m.minY * sc, z), q.setFromAxisAngle(up, r2 * 6.283), V(sc, sc, sc)); m4.multiply(part.matrix); mesh.setMatrixAt(k, m4);
            mesh.setColorAt(k, col.setScalar(0.88 + 0.24 * ((r1 * 7.3 + r2 * 3.1) % 1)));   // each tree a little lighter / darker
          });
          for (const mt of [].concat(part.mat)) if (!mt.userData.sway) swayMaterial(mt, m.name.startsWith('gr_') ? 9.0 : 1.0);   // trees move in the wind (the higher a leaf, the more it moves); grass tufts sway much more and a little faster
          mesh.castShadow = !mobile && !/^(gr_|tl_)/.test(m.name); mesh.frustumCulled = false; if (/^(gr_|nt_)/.test(m.name)) { mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 4; mesh.frustumCulled = true; }   /* (preview 13) a grass cell behind the camera is not drawn (+4 m for the wind sway) */ group.add(mesh); if (/^(gr_|nt_)/.test(m.name)) { let cx = 0, cz = 0; const e = mesh.instanceMatrix.array; for (let k = 0; k < list.length; k++) { cx += e[k * 16 + 12]; cz += e[k * 16 + 14]; } cx /= list.length; cz /= list.length; let r = 0; for (let k = 0; k < list.length; k++) r = Math.max(r, Math.hypot(e[k * 16 + 12] - cx, e[k * 16 + 14] - cz)); if (NEW_TREES && m.name.startsWith('gr_')) { mesh.receiveShadow = !mobile; nearMeshes.push({ mesh, cx, cz, r: r + GRASS_FAR }); } else nearMeshes.push({ mesh, cx, cz, r: r + 110 }); }   // (grass and the far forest cast no shadows: each shadow is a second draw of every tree)
        });
        });
      });
      lodT = 9;
    }).catch(e => { console.error('trees failed', e); if (group === mine) cones(); });
  } else if (th.deco === 'desert') {
    const cnt = mobile ? 70 : 130, cmat = new THREE.MeshStandardMaterial({ color: 0x3f7d3c, roughness: 0.9 });
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 0.65, 6, 8), cmat, cnt), arm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.4, 2.4, 8), cmat, cnt);
    const c = scatter(cnt, 4000, BARRIER + 7, [900, 700], (k, x, z) => { const s = 0.8 + rnd() * 1.1, a = rnd() * 6.28; m4.compose(V(x, 3 * s, z), q.identity(), V(s, s, s)); trunk.setMatrixAt(k, m4); m4.compose(V(x + Math.cos(a) * 1.2 * s, 3.4 * s, z + Math.sin(a) * 1.2 * s), q.setFromAxisAngle(V(0, 0, 1), 0.5), V(s, s, s)); arm.setMatrixAt(k, m4); });
    trunk.count = arm.count = c; trunk.castShadow = true; group.add(trunk, arm);
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x8b5a3c, roughness: 1, flatShading: true }), mobile ? 60 : 110);
    const rc = scatter(rocks.count, 4000, BARRIER + 5, [900, 700], (k, x, z) => { const s = 1 + rnd() * 4; m4.compose(V(x, s * 0.5, z), q.setFromAxisAngle(up, rnd() * 3), V(s * 1.4, s * 0.8, s)); rocks.setMatrixAt(k, m4); });
    rocks.count = rc; rocks.castShadow = true; group.add(rocks);
  } else { // city at night: lit towers + street lamps
    const wtex = canvasTex(64, 128, (c, w, h) => { c.fillStyle = '#10151e'; c.fillRect(0, 0, w, h); for (let y = 6; y < h - 4; y += 10) for (let x = 6; x < w - 4; x += 10) { if (Math.random() < 0.55) { c.fillStyle = Math.random() < 0.8 ? '#ffd98a' : '#8fd3ff'; c.fillRect(x, y, 5, 6); } } });
    const cnt = mobile ? 45 : 80, bld = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: wtex, emissive: 0xffffff, emissiveMap: wtex, emissiveIntensity: 1.1, roughness: 0.8 }), cnt);
    const c = scatter(cnt, 5000, BARRIER + 28, [900, 760], (k, x, z) => { const w = 16 + rnd() * 18, h = 35 + rnd() * 110, d = 16 + rnd() * 18; m4.compose(V(x, h / 2, z), q.setFromAxisAngle(up, rnd() * 3), V(w, h, d)); bld.setMatrixAt(k, m4); });
    bld.count = c; group.add(bld);
    const lampPos = [], lamps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.2, 8, 6), new THREE.MeshStandardMaterial({ color: 0x3a3f48 }), Math.ceil(N / 14) * 2); let lc = 0;
    for (let i = 0; i < N; i += 14) for (const s of [1, -1]) { const x = pts[i].x + nors[i].x * s * (BARRIER + 2), z = pts[i].z + nors[i].z * s * (BARRIER + 2); m4.compose(V(x, 4, z), q.identity(), V(1, 1, 1)); lamps.setMatrixAt(lc++, m4); lampPos.push(x, 8.2, z); }
    group.add(lamps);
    const glow = canvasTex(64, 64, (c2, w, h) => { const g = c2.createRadialGradient(w/2, h/2, 1, w/2, h/2, w/2); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.3, 'rgba(255,220,150,.5)'); g.addColorStop(1, 'rgba(255,200,100,0)'); c2.fillStyle = g; c2.fillRect(0, 0, w, h); });
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3));
    group.add(new THREE.Points(lg, new THREE.PointsMaterial({ map: glow, size: 14, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2a0 })));
  }

  // --- rain ---
  rain = null;
  if (th.rain || (W && W.rain)) {
    const n = W && W.rain ? (mobile ? 1300 : 3400) : (mobile ? 350 : 800), off = new Float32Array(n * 3), geo = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) { off[i*3] = (Math.random() - 0.5) * 80; off[i*3+1] = Math.random() * 40; off[i*3+2] = (Math.random() - 0.5) * 80; }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xaacbff, transparent: true, opacity: 0.4, depthWrite: false }));
    rain.frustumCulled = false; rain.userData = { off, n }; group.add(rain); if (W) stormOn({ scene, group, hemi, night: !!W.night });
  }
}

function swayMaterial(mt, GK) {
  mt.userData.sway = true;
  mt.onBeforeCompile = sh => { sh.uniforms.uWind = windU;
    if (mt.userData.leaf) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );')   // both sides of a leaf card get the crown's light
      .replace('#include <alphatest_fragment>', `{ vec2 ts = vec2(textureSize(map, 0)), dx = dFdx(vMapUv) * ts, dy = dFdy(vMapUv) * ts; diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + 0.12 * max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))))); }   // far away thin needles and leaves blur into half-transparent: without this the crowns would get thinner with the distance
      #include <alphatest_fragment>`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #if NUM_DIR_LIGHTS > 0
      { float thru = max( dot( normalize( - vViewPosition ), directionalLights[ 0 ].direction ), 0.0 ); totalEmissiveRadiance += diffuseColor.rgb * directionalLights[ 0 ].color * thru * thru * 0.22; }   // sun shining through the leaves
      #endif`);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
    { float sc = length(instanceMatrix[0].xyz); float h = max(0.0, (instanceMatrix * vec4(transformed, 1.0)).y); float ph = instanceMatrix[3].x * 0.05 + instanceMatrix[3].z * 0.07;
      transformed.x += (sin(uWind * 1.3 * ${GK > 1 ? '1.6' : '1.0'} + ph) * 0.040 + sin(uWind * 3.1 + ph * 2.0) * 0.010) * h / sc * ${GK.toFixed(1)}; transformed.z += cos(uWind * 1.1 + ph) * 0.032 * h / sc * ${GK.toFixed(1)}; }`); };
  mt.customProgramCacheKey = () => 'tree-sway' + GK + (mt.userData.leaf ? 'L2' : '');
}
// (205) THE FOREST. Every kind of tree is drawn at most twice per material: the light trees in view, and the full-detail ones near the camera (hiCap at most). Which trees are in view is asked
// per 100 m square right before the picture is drawn (forestView), and the buffers are refilled only when a square comes into view or leaves it, or when a tree changes its detail.
// (before: one mesh per kind, material and 200 m square: 120 to 220 drawings, more than half of all)
const FOREST_CELL = 100;
function forestTier(m, all, hm, group, mobile) {
  const cells = new Map(); for (const sp of all) { const key = Math.floor(sp[0] / FOREST_CELL) + ',' + Math.floor(sp[1] / FOREST_CELL); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(sp); }
  const list = [...cells.values()].flat(), n = list.length, hiCap = !hm ? 0 : TREES_MAX ? n : (mobile ? 8 : 40), base = new Float32Array(n * 16), cols = new Float32Array(n * 3), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  list.forEach(([x, z, r1, r2], k) => { const sc = m.h / m.sizeY * (0.85 + 0.4 * r1); m4.compose(new THREE.Vector3(x, -m.minY * sc, z), q.setFromAxisAngle(up, r2 * 6.283), new THREE.Vector3(sc, sc, sc)).toArray(base, k * 16); const one = v => v - Math.floor(v), v = 0.82 + 0.34 * one(r1 * 7.3 + r2 * 3.1), t = one(r1 * 3.7 + r2 * 11.9) - 0.45; cols.set([v * (1 + 0.28 * t), v, v * (1 - 0.22 * t)], k * 3); });   // each tree a little lighter or darker, yellower or bluer
  let start = 0; const squares = [...cells.values()].map(l => { let cx = 0, cz = 0, r = 0; for (const s of l) { cx += s[0]; cz += s[1]; } cx /= l.length; cz /= l.length; for (const s of l) r = Math.max(r, Math.hypot(s[0] - cx, s[1] - cz)); const c = { start, end: start + l.length, seen: false, sphere: new THREE.Sphere(new THREE.Vector3(cx, m.h * 0.6, cz), r + m.h * 1.3 + 4) }; start = c.end; return c; });
  const tier = (parts, name, cap, shadow) => parts.map(part => {
    const mesh = new THREE.InstancedMesh(part.geo, part.mat, cap); mesh.name = name; mesh.count = 0; mesh.visible = false; mesh.userData.picked = true; mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage); group.add(mesh);
    for (const mt of [].concat(part.mat)) if (!mt.userData.sway) swayMaterial(mt, 1.0);   // trees move in the wind (the higher a leaf, the more it moves)
    let own = base; if (!part.matrix.equals(IDENT)) { own = new Float32Array(n * 16); for (let k = 0; k < n; k++) m4.fromArray(base, k * 16).multiply(part.matrix).toArray(own, k * 16); }
    return { mesh, own };
  });
  const lo = tier(m.parts, m.name, n, false), hi = hiCap ? tier(hm.parts, hm.name, hiCap, !mobile) : [];   // (the far forest casts no shadows: each shadow is a second drawing of every tree)
  lods.push({ name: m.name, list, n, cells: squares, cols, lo, hi, hiCap, d2: new Float32Array(n), on: new Uint8Array(n), was: new Uint8Array(n), dirty: true });
}
const IDENT = new THREE.Matrix4(), _fr = new THREE.Frustum(), _pv = new THREE.Matrix4(), _lodIdx = [];
/** all trees of this track, for tests: name -> [[x, z], ...] */
export const forestSpots = () => Object.fromEntries(lods.map(L => [L.name, L.list.map(s => [s[0], s[1]])]));
// every 0.2 s: the full-detail slots go to the trees NEAREST the camera (inside a forest only when the car is really close: they stand behind others)
function lodUpdate(cam) {
  const R2 = reach('trees') !== Infinity ? -1 : TREES_MAX ? Infinity : (ctx && ctx.mobile ? 45 * 45 : 75 * 75);   // (-1: a weak processor, light trees only)
  for (const L of lods) { if (!L.hiCap) continue;
    let cand = 0;
    for (let k = 0; k < L.n; k++) { const dx = L.list[k][0] - cam.position.x, dz = L.list[k][1] - cam.position.z, d2 = dx * dx + dz * dz; L.d2[k] = d2; L.on[k] = d2 < (L.list[k][4] ? R2 * 0.09 : R2) ? 1 : 0; cand += L.on[k]; }
    if (cand > L.hiCap) {   // more near trees than full-detail slots: keep the nearest
      _lodIdx.length = 0; for (let k = 0; k < L.n; k++) if (L.on[k]) _lodIdx.push(k);
      _lodIdx.sort((a, b) => L.d2[a] - L.d2[b]); for (let j = L.hiCap; j < _lodIdx.length; j++) L.on[_lodIdx[j]] = 0;
    }
    let same = true; for (let k = 0; k < L.n; k++) if (L.on[k] !== L.was[k]) { same = false; break; }
    if (same) continue;
    L.was.set(L.on); L.dirty = true; _lodIdx.length = 0; for (let k = 0; k < L.n; k++) if (L.on[k]) _lodIdx.push(k); _lodIdx.sort((a, b) => L.d2[a] - L.d2[b]); _lodIdx.forEach((k, c) => put(L.hi, c, L, k)); sent(L.hi, _lodIdx.length);   // (nearest first: they hide the others)
  }
}
const put = (tier, at, L, k) => { for (const { mesh, own } of tier) { const a = mesh.instanceMatrix.array, c = mesh.instanceColor.array; for (let j = 0; j < 16; j++) a[at * 16 + j] = own[k * 16 + j]; for (let j = 0; j < 3; j++) c[at * 3 + j] = L.cols[k * 3 + j]; } };
const sent = (tier, c) => { for (const { mesh } of tier) { mesh.count = c; mesh.visible = c > 0; for (const [a, w] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) { a.clearUpdateRanges(); if (c) { a.addUpdateRange(0, c * w); a.needsUpdate = true; } } } };   // only the used part is sent
/** right before each picture, with the camera it is drawn with */
export function forestView(cam) {
  cam.updateMatrixWorld(); _fr.setFromProjectionMatrix(_pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); cullView(_fr, cam); const far = reach('trees'), all = far === Infinity;
  for (const L of lods) {
    for (const C of L.cells) { const s = _fr.intersectsSphere(C.sphere) && (all || Math.hypot(C.sphere.center.x - cam.position.x, C.sphere.center.z - cam.position.z) - C.sphere.radius < (C.seen ? far + 8 : far)); if (s !== C.seen) { C.seen = s; L.dirty = true; } }
    if (!L.dirty) continue; L.dirty = false;
    const seen = L.cells.filter(C => C.seen); for (const C of seen) C.d = (C.sphere.center.x - cam.position.x) ** 2 + (C.sphere.center.z - cam.position.z) ** 2; seen.sort((a, b) => a.d - b.d);   // nearest first: what stands behind them is then skipped by the depth test
    let c = 0; for (const C of seen) for (let k = C.start; k < C.end; k++) if (!L.on[k]) put(L.lo, c++, L, k);
    sent(L.lo, c);
  }
}
// call every frame
export function update(dt, cam, t) {
  if (!sky) return;
  sky.position.copy(cam.position);
  if (cloudGroup) { cloudGroup.position.set(cam.position.x, 0, cam.position.z); cloudGroup.rotation.y += dt * 0.004; }
  tickPlaces(dt); waveT += dt; tickCrowd(waveT, track); windU.value = waveT;
  if ((lodT += dt) >= 0.2 && lods.length) { lodT = 0; lodUpdate(cam); }
  for (const n of nearMeshes) n.mesh.visible = (cam.position.x - n.cx) ** 2 + (cam.position.z - n.cz) ** 2 < n.r * n.r;
  for (const o of ranges) { o.position.x = cam.position.x * rangeK; o.position.z = cam.position.z * rangeK; }
  if (sunSprite) sunSprite.position.copy(cam.position).addScaledVector(sunSprite.userData.dir, 1000);
  if (ringClouds) { ringClouds.rotation.y += dt * (0.016 + 0.007 * Math.sin(waveT * 0.25)); ringClouds.material.map.offset.y = Math.sin(waveT * 0.13) * 0.012; }   // the clouds drift in slow waves (visibly, over a lap)
  if (rain) {
    const { off, n } = rain.userData, p = rain.geometry.attributes.position.array, cx = cam.position.x, cz = cam.position.z;
    for (let i = 0; i < n; i++) {
      off[i*3+1] -= 55 * dt; if (off[i*3+1] < 0) { off[i*3+1] += 40; off[i*3] = (Math.random() - 0.5) * 80; off[i*3+2] = (Math.random() - 0.5) * 80; }
      const x = cx + off[i*3], y = off[i*3+1], z = cz + off[i*3+2];
      p[i*6] = x; p[i*6+1] = y; p[i*6+2] = z; p[i*6+3] = x - 0.15; p[i*6+4] = y + 1.1; p[i*6+5] = z;
    }
    rain.geometry.attributes.position.needsUpdate = true;
  }
}
/** everything of this track, for smooth.js */
export const worldGroup = () => group;

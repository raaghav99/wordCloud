
// ---------- garage: car build + physics spec ----------
const GEAR_TOP = [0, 16, 28, 40, 52, 66, 92];            // speed (units/s) at the redline of gears 1..6
const GEAR_MUL = [0, 1.55, 1.3, 1.12, 1.0, 0.92, 0.85]; // torque multiplier of each gear (short gears pull harder)
const PAINTS = [0xd91414, 0x1e6bff, 0xffc400, 0x22b14c, 0xf2f2f2, 0x9c27b0, 0x111111, 0xff6d00];   // 8 colours = one per online player (server/room.js PAINT_COUNT)
// livery: a second colour on the car. Accent = lower sides / roof / mirrors; stripes = twin racing stripes over the top.
const LIVERIES = [['racing', 'Racing'], ['stripes', 'Stripes'], ['twotone', 'Two-tone'], ['solid', 'Solid']];
const ACCENTS = [0x1e6bff, 0xff6d00, 0xffffff, 0x111111, 0xffc400, 0x22b14c, 0x9c27b0, 0xd91414];
// the cars you can drive. cal = how the paint in that car's texture looks (so the livery shader can recolour it): ref = how strong the red is
// in the paint, sill = strength of the blue sills (0: this car has none), stripe = 0: no white stripes in its texture
const CARS = [
  { id: 'racer', name: 'Racer', blurb: 'the all-rounder', file: 'car.glb', cal: { ref: 0.40, sill: 0.085, blue: 1 },
    look: { main: 0xd91414, acc: 0x1e6bff, str: 0xf4f4f4, dot: 0xd91414 }, tune: { top: 1.0, accel: 1.0, grip: 1.0, turn: 1.0, cl: 1.0, cd: 1.0, slide: 1.0 }, good: 'Does everything well', bad: 'No single strong suit' },
  { id: 'muscle', name: 'Muscle GT', blurb: 'strong launch, loves to slide', file: 'car-muscle.glb', cal: { ref: 0.058, sill: 0.085, blue: 0 },
    look: { main: 0xf26a0f, acc: 0x14181c, str: 0x14181c, dot: 0xf26a0f }, tune: { top: 1.02, accel: 1.35, grip: 0.82, turn: 0.92, cl: 0.75, cd: 1.15, slide: 1.35 }, good: 'Hard launch, easy drifts', bad: 'Washes wide in fast corners' },
  { id: 'aurora', name: 'Aurora GT', blurb: 'highest top speed, lighter grip', file: 'car-koenigsegg.glb', cal: { ref: 0.68, sill: 0.50, blue: 1 }, noLod: true,
    look: { main: 0x74c4e8, acc: 0x1d2b44, str: 0xff6a13, dot: 0x74c4e8 }, tune: { top: 1.16, accel: 0.78, grip: 0.82, turn: 0.9, cl: 0.8, cd: 0.85, slide: 1.05 }, good: 'Highest top speed', bad: 'Little grip: brake early' },
  { id: 'vortex', name: 'Vortex P4', blurb: 'planted in corners', file: 'car-p45.glb', cal: { ref: 0.68, sill: 0.50, blue: 1 }, noLod: true,
    look: { main: 0xece9e2, acc: 0x2b2d33, str: 0xc1121f, dot: 0xece9e2 }, tune: { top: 0.96, accel: 0.88, grip: 1.22, turn: 1.1, cl: 1.25, cd: 1.05, slide: 0.85 }, good: 'Sharp and planted', bad: 'Runs out of speed on straights' },
  { id: 'lemans', name: 'Le Mans 68', blurb: 'endurance grip', file: 'car-fordgt.glb', cal: { ref: 0.60, sill: 0.15, blue: 1 }, noLod: true,
    look: { main: 0x17181d, acc: 0xd4af37, str: 0xf4f4f4, dot: 0xd4af37 }, tune: { top: 1.04, accel: 0.62, grip: 1.18, turn: 1.0, cl: 1.4, cd: 1.15, slide: 0.8 }, good: 'Huge grip at speed', bad: 'Slow to pull away, draggy' },
  { id: 'rosso', name: 'Rosso 40', blurb: 'turbo punch, loose rear', file: 'car-f40.glb', cal: { ref: 0.60, sill: 0.20, blue: 0 }, noLod: true,
    look: { main: 0x0b5c34, acc: 0xd4af37, str: 0xf0e8cd, dot: 0x1f9d55 }, tune: { top: 1.07, accel: 1.5, grip: 0.8, turn: 1.05, cl: 0.7, cd: 0.95, slide: 1.35 }, good: 'Violent turbo launch', bad: 'Rear steps out easily' },
  { id: 'azure', name: 'Azure Vision', blurb: 'most grip, lower top speed', file: 'car-alpine.glb', cal: { ref: 0.60, sill: 0.12, blue: 1 }, noLod: true,
    look: { main: 0xb8ff3d, acc: 0x5b2bb8, str: 0xf4f4f4, dot: 0x7a3ff2 }, tune: { top: 0.9, accel: 0.7, grip: 1.32, turn: 1.22, cl: 1.55, cd: 1.2, slide: 0.7 }, good: 'Takes corners flat out', bad: 'Lowest top speed, high drag' },
  { id: 'proto', name: 'Proto LM', blurb: 'fast and stable, slow off the line', file: 'car-mazda.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0xf2f2f2, acc: 0x111111, str: 0xf4f4f4, dot: 0xf2f2f2 }, tune: { top: 1.1, accel: 0.48, grip: 1.15, turn: 0.95, cl: 1.45, cd: 1.0, slide: 0.75 }, good: 'Fast and very stable', bad: 'Lazy off the line' },
  { id: 'toro', name: 'Toro V12', blurb: 'big top speed', file: 'car-lambo.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0xffac00, acc: 0x111111, str: 0x111111, dot: 0xffac00 }, tune: { top: 1.13, accel: 0.74, grip: 0.88, turn: 0.88, cl: 0.9, cd: 0.95, slide: 1.15 }, good: 'Big speed on long straights', bad: 'Heavy steering' },
  { id: 'ion', name: 'Ion X', blurb: 'fastest off the line, short on top end', file: 'car-future.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0x9aa0a6, acc: 0x111111, str: 0xf4f4f4, dot: 0x9aa0a6 }, tune: { top: 0.92, accel: 1.85, grip: 0.98, turn: 1.18, cl: 0.7, cd: 1.1, slide: 1.15 }, good: 'Quickest off the line', bad: 'Short on top speed' },
  { id: 'apex', name: 'Apex 9', blurb: 'rear engine, sharp turn-in', file: 'car-apex.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0xd5161c, acc: 0x111111, str: 0xf4f4f4, dot: 0xd5161c }, tune: { top: 1.06, accel: 1.2, grip: 1.08, turn: 1.12, cl: 1.0, cd: 0.95, slide: 1.1 }, good: 'Quick and sharp', bad: 'Tail can step out' },
  { id: 'kaze', name: 'Kaze 86', blurb: 'light hatch, born to drift', file: 'car-kaze.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0xe8e8e4, acc: 0x111111, str: 0xf4f4f4, dot: 0xe8e8e4 }, tune: { top: 0.9, accel: 0.95, grip: 0.86, turn: 1.25, cl: 0.75, cd: 1.0, slide: 1.55 }, good: 'Longest, easiest drifts', bad: 'Low top speed' },
  { id: 'raijin', name: 'Raijin R', blurb: 'all-round grip', file: 'car-raijin.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0x2338b8, acc: 0x111111, str: 0xf4f4f4, dot: 0x2338b8 }, tune: { top: 1.05, accel: 1.3, grip: 1.15, turn: 1.0, cl: 1.15, cd: 1.1, slide: 0.9 }, good: 'Grips out of every corner', bad: 'Draggy at speed' },
  { id: 'royale', name: 'Royale W16', blurb: 'heavy and very fast', file: 'car-royale.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0x123a78, acc: 0x111111, str: 0xf4f4f4, dot: 0x123a78 }, tune: { top: 1.18, accel: 1.15, grip: 1.0, turn: 0.8, cl: 1.1, cd: 0.9, slide: 0.9 }, good: 'Enormous top speed', bad: 'Slow to turn' },
  { id: 'ember', name: 'Ember S', blurb: 'light mid-engine', file: 'car-ember.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0xc9ccd0, acc: 0x111111, str: 0xf4f4f4, dot: 0xc9ccd0 }, tune: { top: 1.0, accel: 1.1, grip: 1.12, turn: 1.18, cl: 0.95, cd: 0.9, slide: 1.0 }, good: 'Nimble', bad: 'Nothing extreme' },
  { id: 'stallion', name: 'Stallion GT', blurb: 'big engine, long slides', file: 'car-stallion.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0x17468c, acc: 0x111111, str: 0xf4f4f4, dot: 0x17468c }, tune: { top: 1.04, accel: 1.4, grip: 0.85, turn: 0.9, cl: 0.8, cd: 1.1, slide: 1.4 }, good: 'Strong launch', bad: 'Loose in corners' },
];
const DEFAULT_BUILD = { car: 0, gearbox: 'auto', wing: 0.3, ride: 0.5, gearing: 0.5, tyre: 0.5, diff: 0.3, boost: 0, paint: 0, livery: 0, accent: 0, cp: false, ca: false };   // cp / ca: the player picked a paint / accent of their own
const clamp01 = v => Math.max(0, Math.min(1, v));
const build = Object.assign({}, DEFAULT_BUILD, store.get('build2', {}));
for (const k of ['wing', 'ride', 'gearing', 'tyre', 'diff', 'boost']) build[k] = clamp01(Number.isFinite(+build[k]) ? +build[k] : DEFAULT_BUILD[k]);
if (!['manual', 'auto', 'cvt'].includes(build.gearbox)) build.gearbox = DEFAULT_BUILD.gearbox;
if (!Number.isInteger(build.car) || build.car < 0 || build.car >= CARS.length) build.car = 0;
if (!Number.isInteger(build.paint) || build.paint < 0 || build.paint >= PAINTS.length) build.paint = DEFAULT_BUILD.paint;   // old / corrupt save
if (!Number.isInteger(build.livery) || build.livery < 0 || build.livery >= LIVERIES.length) build.livery = DEFAULT_BUILD.livery;
if (!Number.isInteger(build.accent) || build.accent < 0 || build.accent >= ACCENTS.length) build.accent = DEFAULT_BUILD.accent;
const lookOf = b => b.car * 64 + b.livery * 16 + b.accent;   // car + livery + accent in one small number (sent online)
// your car's colours: its factory look until you pick your own in the garage
const myLook = () => { const f = CARS[build.car].look; return [build.cp ? PAINTS[build.paint] : f.main, build.livery, build.ca ? ACCENTS[build.accent] : f.acc, f.str]; };
const specOf = b => {
  const P = PH.specFor((CARS[b.car] || CARS[0]).id), T = (CARS[b.car] || CARS[0]).tune;   // each car's own handling
  const Cl = (0.15 + 1.6 * b.wing) * (1.15 - 0.45 * b.ride);        // downforce coefficient: wing angle + ground effect (low ride)
  const Cd = 0.9 + 1.7 * b.wing * b.wing + 0.25 * b.ride;          // drag grows with the SQUARE of wing angle, and with ride height
  return {
    Cl: Cl * T.cl, Cd, drag: Cd * T.cd, turn: T.turn,   // drag = what slows the car; Cd alone sets the top speed (T.top scales it)
    top: T.top * Math.pow(1.178 / Cd, 0.4) * (1 - 0.06 * (b.tyre - 0.5)) * (1 + 0.03 * b.boost),   // drag + soft-tyre rolling resistance set the top speed
    gearScale: 0.45 + 1.1 * b.gearing, gearTq: 1.55 - 1.1 * b.gearing,                     // short gearing: pull hard, hit the limiter early; long: the opposite
    grip: T.grip * (5.5 + 4.5 * b.tyre) * (1 - 0.18 * b.diff),                                      // soft tyres grip more; a locked diff understeers a little
    driftK: (1.3 - 0.9 * b.diff) * (1.25 - 0.5 * b.tyre) / T.slide,                                  // locked diff + hard tyres = long, easy slides
    roll: 0.12 * (b.tyre - 0.5), boost: b.boost, lag: 0.6 + 1.4 * b.boost,                 // bigger turbo = more power but more lag and heat
    porp: clamp01((0.2 - b.ride) / 0.2),                                                   // very low ride: scraping + porpoising
    stable: Math.pow(P.m / 1250, 0.15) * Math.pow(P.T / (2 * P.H) / 1.84, 0.3) * Math.pow(T.top, 0.8),   // how hard this body is to lift and tip over
    punch: T.accel,   // the car's own launch and mid-range pull (see punchAt)
    accel: (b.gearbox === 'cvt' ? 0.97 : 1) * (b.gearbox === 'manual' ? 1.04 : 1),
  };
};
// a car's punch works from standstill and fades out near its top speed, so it changes how fast it gets there, not how fast it goes
const punchAt = (S, v, maxV) => (1 + (S.punch - 1) * Math.max(0, 1 - v / (0.9 * maxV))) * (1 + 0.5 * (1 / airOf(S) - 1) * clamp01((v / maxV - 0.45) / 0.35));

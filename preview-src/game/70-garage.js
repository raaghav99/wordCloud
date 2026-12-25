
// ---------- garage UI ----------
const GEARBOXES = [
  ['manual', 'Manual 6-speed', 'You shift (Q / E, or ⬇ ⬆ on phone). Hit the rev limiter and power cuts; shift too early and the engine bogs. Shift down at too high a speed and you money-shift: the rear locks up and the engine is damaged for the rest of the race. +4% punch in skilled hands.'],
  ['auto', 'Automatic', 'Shifts for you, with a short loss of power on every shift. Easy and balanced.'],
  ['cvt', 'CVT', 'No gears: smooth, steady power, engine droning at constant rpm. About 3% less peak acceleration.']];
const SLIDERS = [
  { key: 'wing', title: 'Wing angle', lo: 'flat', hi: 'steep', tip: 'More angle = more downforce (grip in fast corners) — but drag grows with the SQUARE of the angle. Too flat: the car floats and slides. Too steep: you are dragging a parachute and top speed collapses.' },
  { key: 'ride', title: 'Ride height', lo: 'slammed', hi: 'tall', tip: 'Low: ground effect adds downforce and cuts drag, but the floor scrapes on kerbs and grass and, very low, the car porpoises (flutters) at speed. High: safe and stable, but less downforce and more drag.' },
  { key: 'gearing', title: 'Final drive (gearing)', lo: 'short', hi: 'long', tip: 'Short: ferocious acceleration but you hit the rev limiter early and run out of gears. Long: high top speed on paper, but the car barely pulls away from a corner.' },
  { key: 'tyre', title: 'Tyre compound', lo: 'hard', hi: 'soft', tip: 'Soft: lots of grip, but more rolling resistance (lower top speed) and drifts are short. Hard: slides easily and lasts, but slow in corners.' },
  { key: 'diff', title: 'Rear differential', lo: 'open', hi: 'locked', tip: 'Locked: the rear steps out under power, long easy drifts — but the car pushes wide in clean corners. Open: stable and grippy, hard to drift.' },
  { key: 'boost', title: 'Turbo boost', lo: 'off', hi: 'max', tip: 'More boost = up to +45% power once spooled, but more turbo lag, and the engine heats up much faster when you use nitro.' },
];
const $garage = document.getElementById('garage'), $gopts = document.getElementById('gopts'), $gstats = document.getElementById('gstats');
function saveBuild() { store.set('build2', build); document.body.classList.toggle('manual', build.gearbox === 'manual'); applyBuildVisuals(); }
// quick numeric run of the same longitudinal model, so the garage shows honest numbers
function estimate(b) {
  const S = specOf(b), GT = GEAR_TOP.map(x => x * S.gearScale), maxV = MAX_SPEED * S.top;
  let v = 0, t = 0, gear = 1, sh = 0, spool = 0, t100 = null;
  while (t < 25) {
    const dt = 0.02; let r = v / GT[gear];
    if (b.gearbox !== 'cvt' && r > (b.gearbox === 'manual' ? 0.97 : 0.93) && gear < 6) { gear++; sh = b.gearbox === 'manual' ? 0.12 : 0.22; }
    r = v / GT[gear]; sh = Math.max(0, sh - dt);
    const gf = b.gearbox === 'cvt' ? 1.12 : GEAR_MUL[gear] * S.gearTq * torque(r) * (sh > 0 ? 0 : 1);
    spool += (1 - spool) * Math.min(1, dt / S.lag);
    v += 30 * gf * S.accel * punchAt(S, v, maxV) * (1 + 0.45 * S.boost * spool) * Math.max(0, 1 - v / maxV) * dt - v * (0.12 * (S.drag / 1.178) + S.roll) * dt;
    t += dt; if (t100 == null && v * 3.6 >= 100) t100 = t;
  }
  return { t100, top: Math.min(v, GT[6]) * 3.6 };
}
let garageTab = 'cars';
const hex6 = h => '#' + h.toString(16).padStart(6, '0');
function gEl(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function gBtn(cls, text, on, click) { const b = gEl('button', cls + (on ? ' on' : ''), text); b.type = 'button'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.onclick = click; return b; }
let pickWant = null;
function pickCar(step, to) {
  let i = to == null ? (pickWant ?? build.car) : to;
  if (to == null) do i = (i + step + CARS.length) % CARS.length; while (carFailed.has(i));
  pickWant = null; if (i === build.car) return;
  if (!models[i]) {   // still on its way: shown as soon as it is here, unless another one was picked meanwhile
    pickWant = i; document.getElementById('gname').textContent = `Loading ${CARS[i].name}…`;
    getCar(i).then(() => { if (pickWant !== i) return; if (mp.inRace) { pickWant = null; return; } pickCar(0, i); if (mp.on && !document.body.classList.contains('garage')) mpSend({ t: 'paint', paint: build.paint, look: lookOf(build) }); }).catch(() => { if (pickWant === i) { pickWant = null; buildGarageUI(); } }); return;
  }
  build.car = i; build.cp = build.ca = false; build.livery = 0; saveBuild(); applyBuildVisuals(); if (document.body.classList.contains('garage')) buildGarageUI(); beep(520, 0.05);
}
function buildGarageUI() {
  const keep = $gopts.scrollTop, c = CARS[build.car], redo = () => { saveBuild(); applyBuildVisuals(); buildGarageUI(); };
  $gopts.innerHTML = ''; $garage.dataset.tab = garageTab;
  for (const t of $garage.querySelectorAll('[data-tab-btn]')) t.setAttribute('aria-selected', t.dataset.tabBtn === garageTab ? 'true' : 'false');
  document.getElementById('gname').textContent = c.name;
  document.getElementById('gcount').textContent = `${build.car + 1} of ${CARS.length}`;
  const group = (title, cls = 'gbtns') => { const g = gEl('div', 'ggroup'), body = gEl('div', cls); g.append(gEl('h3', null, title), body); $gopts.appendChild(g); return body; };
  if (garageTab === 'cars') {
    const about = gEl('div', 'gabout'); about.append(gEl('p', 'gplus', c.good), gEl('p', 'gminus', c.bad), gEl('p', 'gnote')); about.lastChild.id = 'gflip'; $gopts.appendChild(about);
    const strip = gEl('div', 'gstrip');
    CARS.forEach((car, i) => {
      if (carFailed.has(i)) return;
      const b = gBtn('gcar', car.name, i === build.car, () => pickCar(0, i)); b.style.setProperty('--dot', hex6(car.look.dot)); strip.appendChild(b);
    });
    $gopts.appendChild(strip);
    const on = strip.querySelector('.on'); if (on) strip.scrollLeft = on.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + on.offsetWidth / 2;
  } else if (garageTab === 'paint') {
    if (c.cal.fixed) group('Paint').appendChild(gEl('p', 'gnote', `${c.name} keeps its own colours. Pick another car to repaint.`));
    else {
      const paint = group('Body colour');
      PAINTS.forEach((h, i) => { const b = gBtn('sw', '', build.cp && build.paint === i, () => { build.paint = i; build.cp = true; redo(); }); b.style.background = hex6(h); b.setAttribute('aria-label', 'Body colour ' + (i + 1)); paint.appendChild(b); });
      paint.appendChild(gBtn('opt', 'Factory colours', !build.cp && !build.ca, () => { build.cp = build.ca = false; build.livery = 0; redo(); }));
      const liv = group('Livery');
      LIVERIES.forEach(([, label], i) => liv.appendChild(gBtn('opt', label, build.livery === i, () => { build.livery = i; redo(); })));
      if ((LIVERIES[build.livery] || LIVERIES[0])[0] !== 'solid') {
        const acc = group('Livery colour');
        ACCENTS.forEach((h, i) => { const b = gBtn('sw', '', build.ca && build.accent === i, () => { build.accent = i; build.ca = true; redo(); }); b.style.background = hex6(h); b.setAttribute('aria-label', 'Livery colour ' + (i + 1)); acc.appendChild(b); });
      }
    }
  } else {
    const grid = gEl('div', 'gsetup'); $gopts.appendChild(grid);
    const gb = gEl('div', 'ggroup'), gbw = gEl('div', 'gbtns'); gb.append(gEl('h3', null, 'Gearbox'), gbw);
    for (const [val, label] of GEARBOXES) gbw.appendChild(gBtn('opt', label, build.gearbox === val, () => { build.gearbox = val; player.gear = 1; redo(); }));
    gb.appendChild(gEl('p', 'gnote', GEARBOXES.find(o => o[0] === build.gearbox)[2])); grid.appendChild(gb);
    for (const sl of SLIDERS) {
      const row = gEl('label', 'ggroup'); row.title = sl.tip;
      row.innerHTML = `<h3>${sl.title} <em>${Math.round(build[sl.key] * 100)}%</em></h3><div class="sl"><span>${sl.lo}</span><input type="range" min="0" max="100" value="${Math.round(build[sl.key] * 100)}"><span>${sl.hi}</span></div>${sl.key === 'gearing' ? '<div id="gearwarn" class="gwarn"></div>' : ''}`;
      const inp = row.querySelector('input'), em = row.querySelector('em');
      inp.addEventListener('input', () => { build[sl.key] = inp.value / 100; em.textContent = inp.value + '%'; saveBuild(); renderStats(); });
      grid.appendChild(row);
    }
    grid.appendChild(gBtn('opt', 'Reset setup and paint', false, () => { const car = build.car; Object.assign(build, DEFAULT_BUILD, { car }); redo(); }));
  }
  $gopts.scrollTop = keep;
  renderStats();
}
function carNumbers(b) {
  const S = specOf(b), e = estimate(b);
  return { top: e.top, t100: e.t100 == null ? 25 : e.t100, handling: S.grip * S.turn / 7.33, down: S.Cl * 100, drag: S.drag * 100, gain: flowGain(S, 600) };
}
const STATS = [['top', 'Top speed', v => Math.round(v) + ' km/h', 1], ['t100', '0–100 km/h', v => v >= 25 ? 'never' : v.toFixed(1) + ' s', -1],
  ['handling', 'Handling', v => Math.round(v * 70), 1], ['down', 'Downforce', v => Math.round(v), 1], ['drag', 'Drag', v => Math.round(v), 1], ['gain', 'Build-up', v => '+' + Math.round(v) + ' km/h', 1]];
function renderStats() {
  const mine = carNumbers(build), field = CARS.map((c, i) => carFailed.has(i) ? null : carNumbers({ ...build, car: i })).filter(Boolean);
  const S = specOf(build), cap = GEAR_TOP[6] * S.gearScale * 3.6, warn = cap < NITRO_MAX * S.top * 3.6 - 8;
  $gstats.innerHTML = STATS.filter(x => garageTab === 'setup' || x[0] !== 'drag' && x[0] !== 'gain').map(([k, label, show, dir]) => {
    const all = [...field.map(x => x[k]), mine[k]], lo = Math.min(...all), hi = Math.max(...all), at = v => { const f = hi > lo ? (v - lo) / (hi - lo) : 1; return Math.round(10 + 90 * (dir < 0 ? 1 - f : f)); };
    const avg = field.reduce((a, x) => a + x[k], 0) / field.length;
    return `<div class="gstat${k === 'drag' ? ' neg' : ''}"><span>${label}</span><i><b style="width:${at(mine[k])}%"></b><u style="left:${at(avg)}%"></u></i><em>${show(mine[k])}</em></div>`;
  }).join('') + '<p class="gnote">The white mark is the average car.</p>';
  const fl = document.getElementById('gflip'); if (fl) fl.textContent = !realDrive() ? '' : flipSpeed(S) < Infinity ? `Can lift off in a hard turn above ${Math.round(flipSpeed(S) * 3.6)} km/h` : 'Stays on the road at any speed';
  const gw = document.getElementById('gearwarn'); if (gw) gw.textContent = warn ? `Top speed capped at ${Math.round(cap)} km/h, even with nitro. Move toward long.` : '';
}

function applyBuildVisuals() {
  if (!player.mesh) return;
  if (player.mesh.carIdx !== build.car && models[build.car]) {   // another car picked in the garage
    const old = player.mesh, mesh = makeCar(modelOf(build.car), myLook()[0]);
    mesh.position.copy(old.position); mesh.rotation.copy(old.rotation); scene.remove(old); disposeCar(old); player.mesh = mesh;
  }
  setLook(player.mesh, ...myLook());
  player.mesh.inner.traverse(o => { if (o.name === 'wing' || o.name === 'wing_s1' || o.name === 'wing_s2') o.visible = build.wing > 0.1 && !o.userData.lost; });
}

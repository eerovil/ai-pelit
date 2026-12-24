'use strict';
// The run, the buttons, the menus and the saves.
const $ = id => document.getElementById(id);
const KEY = 'ai-pelit:crossi:', MISS = 5, BACK_AFTER = 1.1, STEPS = 480;
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(KEY + k)); return v === null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { v === null ? localStorage.removeItem(KEY + k) : localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* plays on without saving */ } };
const num = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const clock = t => (t < 60 ? t.toFixed(2) : Math.floor(t / 60) + '.' + (t % 60).toFixed(2).padStart(5, '0')).replace(/\.(\d\d)$/, ',$1') + ' s';

// ---- Saves: 'taso' = courses finished up to the furthest, 'ajat' = per course { t, stars } ----
let done = num(Math.floor(load('taso', 0)), 0, COURSES.length) || 0;
const raw = load('ajat', {}), best = {};
if (raw && typeof raw === 'object') for (const k of Object.keys(raw)) {
  const r = raw[k];
  if (num(+k, 0, COURSES.length - 1) !== null && r && num(r.t, 0, 1e5) !== null) best[k] = { t: r.t, stars: [0, 1, 2].map(i => !!(r.stars && r.stars[i])) };
}
// One more than the next is open too, so a course that is too hard never stops the game.
const isOpen = n => n <= done + 1;

// ---- The run ----
let S = null, mode = 'valikko', left = 0;      // mode: valikko, ajo, tauko, tulos
function place() {
  const c = S.course, at = S.check ? c.checks[S.check - 1] : [0, 0];
  S.bike = makeBike(at[0], at[1] + 0.75); S.down = 0; S.dust = []; S.lean = 0;
  aim(S.bike, true);
}
function start(n, from) {
  const course = buildCourse(n);
  S = { course, check: 0, steps: 0, crashes: 0, got: course.items.map(() => false), dust: [], lean: 0, time: 0, down: 0, started: false };
  if (from) Object.assign(S, from);
  S.kept = S.got.slice();
  place(); show('ajo');
  $('vinkki').textContent = course.hint;
}
// The shared list: the course being ridden, or on the menu the next one. scores.js loads after the
// first screen is up, so index.html calls this once more then.
function chooseList() {
  const n = mode === 'valikko' ? Math.min(done, COURSES.length - 1) : S.course.n;
  if (window.AiPelitScores) AiPelitScores.board('rata-' + (n + 1), COURSES[n].name);
}
function keep() { save('kesken', { n: S.course.n, check: S.check, steps: S.steps, crashes: S.crashes, got: S.got }); }
function again() { S.got = S.kept.slice(); place(); }

// One small step of the game: the clock, the bike, then what the bike met.
function stepRun() {
  const b = S.bike, c = S.course, input = { gas: on.kaasu, brake: on.jarru, lean: (on.eteen ? 1 : 0) - (on.taakse ? 1 : 0) };
  // The clock waits for the first press, then runs through crashes too.
  if (!S.started) { if (!input.gas && !input.brake && !input.lean) return; S.started = true; window.AiPelitTausta?.effect('start'); }
  S.steps++;
  b.hit = 0;
  stepBike(b, b.crashed ? { lean: 0 } : input, c.ground);
  if (!b.crashed) roadSound(b, input);
  if (b.hit > 3.5 && !S.down) { thud(b.hit); puff(b.rear, 5); }
  if (b.crashed) {
    if (!S.down) { S.crashes++; keepCrash(); play(b.wet ? 'litsahdus' : 'kolari', 0.35); puff(b, 14, b.wet); buzz(); }
    S.down += DT;
    if (S.down >= BACK_AFTER) again();
    return;
  }
  const [hx, hy] = onBike(b, BIKE.head);
  c.items.forEach(([x, y], i) => {
    if (S.got[i] || Math.abs(x - b.x) > 2) return;
    if (Math.min(Math.hypot(x - b.x, y - b.y), Math.hypot(x - hx, y - hy)) < 1) { S.got[i] = true; play('nams', 0.4); }
  });
  if (S.check < c.checks.length && b.x >= c.checks[S.check][0]) {
    S.check++; S.kept = S.got.slice(); keep(); play('onnistui', 0.25); window.AiPelitTausta?.effect('check'); say('Välipiste!');
  }
  if (b.x >= c.finish) finish();
}
// A crash is counted at once, so closing the page does not wipe it.
function keepCrash() { if (S.check) save('kesken', { n: S.course.n, check: S.check, steps: S.steps, crashes: S.crashes, got: S.kept }); }

function finish() {
  const n = S.course.n, missed = S.got.filter(v => !v).length, t = Math.round((S.steps / STEPS + missed * MISS) * 100) / 100;
  const stars = [true, !missed, t <= S.course.par], old = best[n];
  S.result = { t, missed, stars, record: !!old && t < old.t };
  best[n] = { t: old ? Math.min(old.t, t) : t, stars: stars.map((s, i) => s || !!(old && old.stars[i])) };
  done = Math.max(done, n + 1);
  save('ajat', best); save('taso', done); save('kesken', null);
  play('onnistui', 0.3);
  if (window.AiPelitScores) AiPelitScores.submit(t);
  show('tulos');
}

// ---- Buttons: each finger holds the pad it is on, and may slide to another ----
const PADS = ['taakse', 'eteen', 'jarru', 'kaasu'], on = {}, fingers = new Map();
function hold() {
  for (const p of PADS) {
    const v = [...fingers.values()].includes(p);
    if (v !== !!on[p]) { on[p] = v; $(p).classList.toggle('on', v); }
  }
}
// The pad nearest to the finger sideways: a thumb a little off still counts.
function padAt(x) {
  let bestPad = null, far = Infinity;
  for (const p of PADS) {
    const r = $(p).getBoundingClientRect(), d = Math.max(r.left - x, x - r.right, 0);
    if (d < far) { far = d; bestPad = p; }
  }
  return far <= 30 ? bestPad : null;
}
function letGo() { fingers.clear(); hold(); }
$('ohjaus').addEventListener('pointerdown', e => {
  e.preventDefault(); fingers.set(e.pointerId, padAt(e.clientX)); hold();
  try { $('ohjaus').setPointerCapture(e.pointerId); } catch (err) { /* the finger is gone already */ }
});
$('ohjaus').addEventListener('pointermove', e => { if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, padAt(e.clientX)); hold(); } });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('ohjaus').addEventListener(type, e => { fingers.delete(e.pointerId); hold(); });
$('ohjaus').addEventListener('contextmenu', e => e.preventDefault());
// After a crash a tap on the picture goes back at once.
canvas.addEventListener('pointerdown', () => { if (mode === 'ajo' && S.down > 0.25) again(); });

// ---- Sound ----
const A = window.AiPelitAanet;
let engine = null;
if (A) A.load(['kartti', 'nams', 'onnistui', 'kolari', 'litsahdus', 'lasku']);
function play(name, vol) { if (A) A.play(name, { vol }); }
function thud(v) {
  const vol = Math.min(1, v / 8);
  if (!window.AiPelitTausta?.effect('spring', {vol})) play('lasku', vol * .32);
}
function roadSound(b, input) {
  const audio = window.AiPelitTausta;
  if (!audio) return;
  for (const w of [b.front, b.rear]) {
    if (!w.wood) continue;
    // A tyre bounces off the same log for a few physics steps as it rolls across.
    if (w.wood !== w.heardWood || S.steps - w.lastWoodStep > STEPS / 10) audio.effect('wood');
    w.heardWood = w.wood;
    w.lastWoodStep = S.steps;
  }
  const moving = Math.abs(b.vx) > 1;
  if (!b.rear.ground && !b.front.ground) {
    b.airSteps = (b.airSteps || 0) + 1;
    if (b.airSteps === 55 && moving) audio.effect('lift');
    return;
  }
  b.airSteps = 0;
  if (input.brake && !b.braking && moving) audio.effect('brake');
  b.braking = input.brake;
  if (moving && b.rear.ground && !b.rear.wood && S.steps >= (b.gritAt || 0)) {
    const speed = Math.min(1, Math.abs(b.vx) / 12);
    audio.effect('dirt', {rate: .85 + .4 * speed, vol: input.gas ? 1 : .6});
    b.gritAt = S.steps + Math.round(STEPS * (.55 - .27 * speed));
  }
}
function buzz() { try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { /* no motor */ } }
function hum() {
  if (!A) return;
  if (mode !== 'ajo' || S.bike.crashed) { if (engine) { engine.stop(); engine = null; } return; }
  if (!engine) engine = A.loop('kartti', { vol: 0.08 });
  const spin = Math.min(1, Math.abs(S.bike.rear.w) / BIKE.topSpin);
  engine.set({ rate: 0.55 + 0.9 * spin + (on.kaasu ? 0.12 : 0), vol: on.kaasu ? 0.14 : 0.075 });
}

function puff(at, n, wet) {
  for (let i = 0; i < n; i++) S.dust.push({ x: at.x, y: at.y - 0.25, vx: (Math.random() - 0.5) * 4, vy: Math.random() * (wet ? 6 : 3), life: 1, wet });
}
let sayT = 0;
function say(text) { $('vinkki').textContent = text; sayT = 1.6; }

// ---- Screens ----
function show(m) {
  mode = m; letGo();
  document.body.classList.toggle('ajo', m === 'ajo');
  $('peli').hidden = m !== 'ajo'; $('valikko').hidden = m !== 'valikko'; $('taukoruutu').hidden = m !== 'tauko'; $('tulos').hidden = m !== 'tulos';
  if (m === 'valikko') menu();
  if (m === 'tauko') $('taukonimi').textContent = S.course.name;
  if (m === 'tulos') result();
  hum(); ask(); chooseList();
}
const starText = s => s.map(v => (v ? '★' : '☆')).join('');
function menu() {
  $('radat').textContent = '';
  COURSES.forEach((c, n) => {
    const el = document.createElement('button'), r = best[n];
    el.type = 'button'; el.disabled = !isOpen(n); el.className = n === done ? 'uusi' : '';
    el.innerHTML = `${n + 1}. ${c.name}<small>${r ? clock(r.t) : isOpen(n) ? 'ei ajettu' : 'lukossa'}</small><small class="tahti">${r ? starText(r.stars) : ''}</small>`;
    el.onclick = () => start(n);
    $('radat').append(el);
  });
}
function result() {
  const r = S.result, c = S.course, last = c.n === COURSES.length - 1;
  $('tulosnimi').textContent = r.record ? 'Uusi ennätys!' : c.name;
  $('tahdet').textContent = starText(r.stars); $('aika').textContent = clock(r.t);
  const rows = ['★ Perillä nuotiolla', (r.stars[1] ? '★' : '☆') + (r.missed ? ` Makkaroita jäi ${r.missed}: +${r.missed * MISS} s` : ' Kaikki makkarat'),
    (r.stars[2] ? '★' : '☆') + ` Aika alle ${clock(c.par)}`, `Kaatumisia: ${S.crashes}`, `Paras aika: ${clock(best[c.n].t)}`];
  $('erittely').innerHTML = rows.map(t => `<li>${t}</li>`).join('');
  $('seuraava').hidden = last;
}
$('tauko').onclick = () => { if (mode === 'ajo') show('tauko'); };
$('jatka').onclick = () => show('ajo');
$('alusta').onclick = $('uudestaan').onclick = () => { save('kesken', null); start(S.course.n); };
$('lopeta').onclick = $('radoille').onclick = () => { save('kesken', null); show('valikko'); };
$('seuraava').onclick = () => start(S.course.n + 1);

// ---- The frame loop: runs only while the bike does ----
let raf = 0, last = 0;
function ask() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
function run(dt) {
  left += dt * STEPS;
  while (left >= 1 && mode === 'ajo') { left--; stepRun(); }
  if (mode !== 'ajo') { left = 0; return; }
  S.time += dt;
  const want = (on.eteen ? 1 : 0) - (on.taakse ? 1 : 0);
  S.lean += (want - S.lean) * Math.min(1, dt * 12);
  if (on.kaasu && S.bike.rear.ground && Math.random() < dt * 25) puff(S.bike.rear, 1);
  for (const d of S.dust) { d.life -= dt * 1.8; d.x += d.vx * dt; d.y += d.vy * dt; d.vy -= 9 * dt; }
  S.dust = S.dust.filter(d => d.life > 0);
  if (sayT > 0) { sayT -= dt; if (sayT <= 0) $('vinkki').textContent = ''; } else if (S.bike.x > 14 && S.check === 0) $('vinkki').textContent = '';
}
let hud = '';
function frame(now) {
  raf = 0;
  if (fit() && S) aim(S.bike, true);
  if (!S) S = { course: buildCourse(0), bike: makeBike(0, 0.72), got: [], check: 0, time: 0, lean: 0, dust: [], down: 0 }, aim(S.bike, true);
  if (mode === 'ajo') {
    // A slow frame plays on at most a tenth of a second, so nothing jumps.
    if (last) { const dt = Math.min(0.1, (now - last) / 1000); run(dt); for (let i = 0; i < Math.max(1, Math.round(dt * 60)); i++) aim(S.bike); }
    last = now;
    if (mode === 'ajo') {
      const text = `🌭 ${S.got.filter(Boolean).length}/${S.got.length}|${(S.steps / STEPS).toFixed(1).replace('.', ',')}`;
      if (text !== hud) { hud = text; const [a, b] = text.split('|'); $('makkarat').textContent = a; $('kello').textContent = b; }
      hum();
    }
  }
  draw(S);
  if (mode === 'ajo' && !raf) raf = requestAnimationFrame(frame);
}
new ResizeObserver(ask).observe(canvas);
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'ajo') show('tauko'); });

// A run left at a checkpoint (the page closed or reloaded) waits behind "Jatka".
(function resume() {
  const k = load('kesken', null);
  if (!k || typeof k !== 'object' || num(k.n, 0, COURSES.length - 1) === null || !Number.isInteger(k.n) || !isOpen(k.n)) return show('valikko');
  const c = buildCourse(k.n);
  if (!Number.isInteger(k.check) || k.check < 1 || k.check > c.checks.length || num(k.steps, 0, 1e8) === null || num(k.crashes, 0, 1e6) === null
    || !Array.isArray(k.got) || k.got.length !== c.items.length) return show('valikko');
  fit(); start(k.n, { check: k.check, steps: k.steps, crashes: k.crashes, got: k.got.map(Boolean), started: true }); show('tauko');
})();

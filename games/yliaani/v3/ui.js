'use strict';
// Yliääni v1: the finger, the screens, the sounds and the clock that drives it all.
const KEY = 'ai-pelit:yliaani:', $ = id => document.getElementById(id), S = window.AiPelitAanet;
let game = newGame(1), mode = 'menu', slow = 0, last = 0, clock = 0, drag = null, engine = null, wind = null, heard = 0;
if (S) S.load(['moottori', 'tuuli', 'rajahdys', 'suhahdus', 'kolari', 'rouske', 'lasi', 'puu', 'metalli', 'lumi', 'tappio', 'voitto', 'nousu']);
const SMASH = { paali: 'rouske', lato: 'puu', torni: 'metalli', auto: 'metalli', lasi: 'lasi', lumiukko: 'lumi', iglu: 'lumi', kaktus: 'rouske' };
const play = (name, o) => S && S.play(name, o);
const record = () => { try { return +localStorage.getItem(KEY + 'ennatys') || 0; } catch (e) { return 0; } };
const nice = n => Math.round(n).toLocaleString('fi-FI');

function set(id, text) { const el = $(id); if (el.textContent !== text) el.textContent = text; }
function flash(id, big) { const el = $(id); el.classList.remove('nyt'); void el.offsetWidth; el.classList.toggle('iso', !!big); el.classList.add('nyt'); }
let said = -9;
function toast(text, big) { said = clock; set('toast', text); flash('toast', big); }
function hush() { if (engine) engine.stop(); if (wind) wind.stop(); engine = wind = null; }
function hum() { if (!S || engine) return; engine = S.loop('moottori', { vol: 0 }); wind = S.loop('tuuli', { vol: 0 }); }

function start() {
  game = newGame((Date.now() % 1e6) + 1); mode = 'play'; slow = 0; drag = null;
  G3D.reset(game); hum(); hud(true);
  $('menu').hidden = $('loppu').hidden = $('tauko').hidden = true; $('hud').hidden = false;
}
function over() {
  mode = 'over'; hush();
  const old = record(), p = game.score, won = p > old;
  try { if (won) localStorage.setItem(KEY + 'ennatys', p); localStorage.setItem(KEY + 'pelit', (+localStorage.getItem(KEY + 'pelit') || 0) + 1); } catch (e) { /* no storage: the round still counts */ }
  if (p > 0 && window.AiPelitScores) AiPelitScores.submit(p);
  play(won ? 'voitto' : 'tappio', { vol: 0.5 });
  set('tulos', nice(p)); set('ennatys', won ? 'Uusi ennätys!' : 'Ennätys: ' + nice(old));
  set('tiedot', `${nice(game.smashed)} rikki · huippu ${nice(game.top * 10)} km/h · ${(game.s / 1000).toFixed(1).replace('.', ',')} km`);
  $('hud').hidden = true; $('loppu').hidden = false; shownAt = performance.now();
}
let shownAt = 0;
function pause() { if (mode !== 'play') return; mode = 'pause'; drag = null; hush(); $('tauko').hidden = false; }
function resume() { mode = 'play'; hum(); $('tauko').hidden = true; }

const barX = v => clamp((v - 40) / (VMAX - 40), 0, 1);
function hud(now) {
  set('aika', game.left < 10 ? game.left.toFixed(1).replace('.', ',') : String(Math.ceil(game.left)));
  $('aika').classList.toggle('vahissa', game.left < 8);
  set('luku', nice(game.score)); set('ketju', multOf(game.combo) > 1 ? '×' + multOf(game.combo) : '');
  $('tayte').style.transform = `scaleX(${barX(game.v).toFixed(3)})`; $('tayte').classList.toggle('yli', game.sonic);
  if (now || clock - heard > 0.1) { heard = clock; set('nopeus', nice(Math.round(game.v) * 10) + ' km/h'); }
}
function events() {
  let smashes = 0;
  for (const e of game.fx) {
    G3D.event(game, e);
    if (e.t === 'smash' && smashes++ < 2) {
      play(SMASH[e.o.k], { vol: 0.26, rate: 0.9 + Math.random() * 0.3 });
      window.AiPelitTausta?.effect('debris', { delay: .055, rate: e.o.k === 'lasi' ? 1.35 : .9 });
    }
    if (e.t === 'near') { if (clock - said > 1.6) toast('Läheltä!'); window.AiPelitTausta?.effect('near', { rate: 1.2 }) || play('suhahdus', { vol: 0.5, rate: 1.2 }); }
    if (e.t === 'boom') { slow = 0.35; toast('PAMAUS!', true); flash('valahdys'); window.AiPelitTausta?.effect() || play('rajahdys', { vol: 0.6, rate: 0.8 }); if (navigator.vibrate) navigator.vibrate(60); }
    if (e.t === 'crash') { toast('Kolahti!'); play('kolari', { vol: 0.5 }); if (navigator.vibrate) navigator.vibrate(120); }
    if (e.t === 'zone') { toast(e.name); play('nousu', { vol: 0.3 }); }
  }
  game.fx.length = 0;
}
// The moment the barrier breaks runs slowly for a blink.
function tick(dt) {
  if (mode === 'play') {
    const d = slow > 0 ? dt * 0.35 : dt; slow = Math.max(0, slow - dt);
    advance(game, d); events(); hud();
    if (engine) { engine.set({ rate: 0.8 + game.v / 130, vol: 0.035 + game.v / 4000 }); wind.set({ rate: 0.8 + game.v / 200, vol: clamp((game.v - 60) / 850, 0, 0.12) }); }
    if (game.phase === 'over') over();
  } else if (mode === 'menu') {
    // Behind the menu the jet flies by itself, on a clock that never runs out.
    autopilot(game, dt); game.left = T0; advance(game, dt);
    for (const e of game.fx) G3D.event(game, e);
    game.fx.length = 0;
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  if (G3D.failed) { mode = 'none'; hush(); for (const id of ['menu', 'hud', 'loppu', 'tauko']) $(id).hidden = true; $('ei').hidden = false; return; }
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (!G3D.ready) return;
  if (window.HOLD) return;                       // a test steps the game itself
  clock += dt; tick(dt); G3D.draw(game, mode === 'play' || mode === 'menu' ? dt : 0, clock);
}

// One thumb: the jet moves as much as the finger does, wherever on the screen it is.
const surface = document.documentElement;
const reachPx = () => 44 / Math.min(300, Math.min(innerWidth, innerHeight) * 0.78);
// A thumb swinging sideways also goes up and down, and that must not lift the jet. Only movement more
// up or down than sideways counts, and a climb starts after SLACK pixels of it.
const SLACK = 28;
function rise(dx, dy) {
  if (Math.abs(dy) <= Math.abs(dx)) { drag.up = Math.max(0, drag.up - Math.abs(dx) / 2); return 0; }
  drag.up = Math.max(0, drag.up + dy);
  if (dy < 0) return dy;
  const over = Math.max(0, drag.up - SLACK); drag.up -= over;
  return over;
}
$('g').addEventListener('pointerdown', e => { if (mode === 'play' && (e.isPrimary || !drag)) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, up: 0 }; });
surface.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id || mode !== 'play') return;
  if (drag.x === null) { drag.x = e.clientX; drag.y = e.clientY; }
  const dx = e.clientX - drag.x, dy = drag.y - e.clientY; drag.x = e.clientX; drag.y = e.clientY;
  steer(game, dx * reachPx(), rise(dx, dy) * reachPx() * 0.85);
});
for (const t of ['pointerup', 'pointercancel']) surface.addEventListener(t, e => { if (drag && e.pointerId === drag.id) drag = null; });
$('aloita').addEventListener('click', () => { if (G3D.ready) start(); });
// A thumb still steering when the clock runs out must not press the button by accident.
$('uudestaan').addEventListener('click', () => { if (performance.now() - shownAt > 400) start(); });
$('tauko').addEventListener('click', resume);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
// The page goes full screen on the first tap, often with the thumb already steering: the thumb keeps
// its hold, measured again from where it is.
for (const t of ['resize', 'orientationchange', 'fullscreenchange']) addEventListener(t, () => { G3D.resize(); if (drag) drag.x = null; });
new ResizeObserver(() => G3D.resize()).observe($('g'));

$('raja').style.left = barX(MACH) * 100 + '%';
if (record()) set('paras', 'Ennätys: ' + nice(record()));
requestAnimationFrame(frame);

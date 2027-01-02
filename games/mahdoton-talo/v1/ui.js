'use strict';
// Mahdoton talo v1: the two thumbs, the screens, the save, the sounds and the main loop.
const c = document.getElementById('c'), $ = id => document.getElementById(id);

// ---- The save (ai-pelit:mahdoton-talo:talo) ----
const KEY = 'ai-pelit:mahdoton-talo:';
function load(k) { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch (e) { return null; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
let game = newGame(load('talo')), mode = 'menu';
const keep = () => save('talo', packGame(game));
const begun = () => Object.keys(game.found).length > 1;
addEventListener('pagehide', () => { if (begun()) keep(); });

// ---- Sounds: only after the first tap, quiet ----
const S = window.AiPelitAanet;
if (S) S.load(['askel', 'askel2', 'naksu', 'valinta', 'onnistui', 'nousu', 'putoaminen', 'tomahdys', 'metalli', 'narina', 'puu', 'voitto']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };
const FX = { shut: ['puu', 0.25, 0.8], open: ['narina', 0.14, 1.3], found: ['naksu', 0.25], crack: ['naksu', 0.3, 0.6], plank: ['naksu', 0.12, 1.4], drop: ['tomahdys', 0.3, 0.8], fell: ['putoaminen', 0.22], land: ['tomahdys', 0.25], lamp: ['nousu', 0.25], solved: ['onnistui', 0.28], won: ['voitto', 0.28] };

// ---- The thumbs: the left half walks, the right half looks, and a second finger looks anywhere ----
const STICK = 50, LOOK = 0.0062;
let stick = null, look = null;
function letGo() { stick = look = null; drawStick(); }
function drawStick() {
  $('tikku').hidden = $('nuppi').hidden = !stick;
  if (!stick) return;
  const [x, y] = push();
  $('tikku').style.transform = `translate(${stick.x0}px,${stick.y0}px)`;
  $('nuppi').style.transform = `translate(${stick.x0 + x * STICK}px,${stick.y0 + y * STICK}px)`;
}
c.addEventListener('pointerdown', e => {
  if (mode !== 'play') return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch (_) {}
  const f = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
  if (!stick && e.clientX < innerWidth / 2) stick = f; else if (!look) look = f;
  drawStick();
});
c.addEventListener('pointermove', e => {
  if (stick && e.pointerId === stick.id) {
    stick.x = e.clientX; stick.y = e.clientY;
    const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy), M = STICK * 1.5;
    if (d > M) { stick.x0 = stick.x - dx / d * M; stick.y0 = stick.y - dy / d * M; }   // a far thumb pulls the ring along
    drawStick();
  } else if (look && e.pointerId === look.id) {
    const dx = e.clientX - look.x, dy = e.clientY - look.y; look.x = e.clientX; look.y = e.clientY;
    game.yaw = wrap(game.yaw - dx * LOOK); game.pitch = clamp(game.pitch - dy * LOOK, -1.4, 1.2);
    if ((looked += Math.abs(dx)) > 120 && hint === 1) nextHint();
  }
});
function lift(e) { if (stick && e.pointerId === stick.id) stick = null; if (look && e.pointerId === look.id) look = null; drawStick(); }
c.addEventListener('pointerup', lift);
c.addEventListener('pointercancel', lift);
function push() {
  if (!stick) return [0, 0];
  const x = (stick.x - stick.x0) / STICK, y = (stick.y - stick.y0) / STICK, m = Math.hypot(x, y);
  return m < 0.12 ? [0, 0] : m > 1 ? [x / m, y / m] : [x, y];
}

// ---- Two hints at the start of a new game: walking, then looking ----
const HINTS = ['Kävele: vedä vasemmalla peukalolla', 'Katso ympärillesi: vedä oikealla peukalolla'];
let hint = 2, walked = 0, looked = 0;
function nextHint() { hint += hint === 0 && looked > 120 ? 2 : 1; showHint(); }   // no telling how to look to one who has looked
function showHint() { const t = HINTS[hint]; $('neuvo').classList.toggle('on', !!t && mode === 'play'); if (t) $('neuvo').firstChild.textContent = t; }
let sayT = 0;
function say(t, secs) { $('huone').firstChild.textContent = t; $('huone').classList.add('on'); sayT = secs || 2.4; }

// ---- Playing ----
let acc = 0, last = null, stride = 0, foot = 0, named = '';
function tick() {
  const g = game, [sx, sy] = push(), cs = Math.cos(g.yaw), sn = Math.sin(g.yaw);
  last = { x: g.x, y: g.y, z: g.z };
  step(g, cs * sx + sn * sy, -sn * sx + cs * sy);
  if (hint === 0 && (walked += g.pace * STEP) > 1.5) nextHint();
  if (g.ground && (stride += g.pace * STEP) > 1.7) { stride = 0; foot = 1 - foot; sfx(foot ? 'askel' : 'askel2', 0.05 + 0.04 * g.pace, g.size < 0.6 ? 1.6 : 1); }
  for (const f of g.fx.splice(0)) {
    if (FX[f]) sfx(...FX[f]);
    if (f === 'port' || f === 'fell') { last = null; if (ROOMS[g.room].name !== named) { named = ROOMS[g.room].name; say(named); } keep(); }
    if (f === 'lamp') { const left = 3 - lit(g); say(left ? 'Valo syttyi! Vielä ' + left + '.' : 'Kaikki valot palavat! Pikkutalo on auki.', 4); keep(); }
    if (f === 'won') { keep(); mode = 'end'; letGo(); $('loppuNote').textContent = g.falls ? 'Putosit ' + g.falls + (g.falls === 1 ? ' kerran.' : ' kertaa.') : 'Et pudonnut kertaakaan!'; show('end'); }
  }
}
function show(id) {
  for (const s of ['menu', 'kartta', 'end']) $(s).hidden = s !== id;
  $('tauko').hidden = !!id; showHint();
  if (id) $('huone').classList.remove('on');
}
function play() { mode = 'play'; last = null; acc = 0; letGo(); show(null); named = ROOMS[game.room].name; say(named); if (begun()) keep(); }
function showMenu() {
  mode = 'menu'; letGo(); asked = false; show('menu');
  $('jatka').textContent = begun() ? 'Jatka' : 'Aloita'; $('alusta').hidden = !begun(); $('alusta').textContent = 'Aloita alusta';
}
function showMap() {
  mode = 'kartta'; letGo(); show('kartta'); keep();
  $('tila').textContent = 'Valoja ' + lit(game) + '/3. Napauta huonetta, niin pääset sinne.';
  const here = mapRoom(game.room), [[hall, ...out], ...wings] = MAP, cell = (id, wing) => {
    const b = document.createElement('button'), known = !!game.found[id];
    b.textContent = known ? (id.startsWith('valo') && game.lamps[wing] ? 'Valo ✓' : ROOMS[id].name) : '?'; b.disabled = !known; b.dataset.v = wing || 'green'; b.dataset.id = id;
    b.className = (wing ? '' : 'koko') + (id === here ? ' on' : '');
    b.addEventListener('click', () => { sfx('valinta', 0.25); goTo(game, id); play(); });
    $('ruudut').appendChild(b);
  };
  $('ruudut').textContent = '';
  cell(hall);
  for (let i = 0; i < 4; i++) wings.forEach((w, k) => cell(w[i], ['blue', 'yellow', 'red'][k]));
  for (const id of out) if (game.found[id]) cell(id);
}
let asked = false;
function fresh() { game = newGame(); hint = 0; walked = looked = 0; save('talo', null); play(); }
const tap = (id, fn) => $(id).addEventListener('click', () => { sfx('valinta', 0.25); fn(); });
tap('jatka', () => { if (begun()) play(); else fresh(); });
tap('alusta', () => { if (!asked) { asked = true; $('alusta').textContent = 'Varmasti? Löydöt häviävät'; } else fresh(); });
tap('tauko', showMap); tap('takaisin', play); tap('valikkoon', showMenu); tap('uudestaan', fresh);
tap('pihalle', play);

// ---- The main loop ----
function onResize() { if (stick || look) letGo(); G3D.resize(); }
addEventListener('resize', onResize);
new ResizeObserver(onResize).observe(c);
document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); if (begun()) keep(); } });
let prevT = 0, menuT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000, dt = clamp(t - prevT, 0, 0.1); prevT = t;
  if (G3D.failed) { $('vika').hidden = false; $('menu').hidden = true; return; }
  if (!G3D.ready || G3D.lost()) return;   // the phone can take the picture away for a moment: nobody walks blind
  if (mode === 'play' && !window.HOLD) { acc += dt; while (acc >= STEP && mode === 'play') { acc -= STEP; tick(); } }
  if (sayT > 0 && (sayT -= dt) <= 0) $('huone').classList.remove('on');
  // Behind a menu the picture stands still: ten times a second is enough to follow a turn of the phone.
  if (mode !== 'play' && t - menuT < 0.1) return;
  menuT = t;
  const g = game, k = last ? clamp(acc / STEP, 0, 1) : 1, o = last || g, mid = (a, b) => a + (b - a) * k;
  G3D.draw(g, { x: mid(o.x, g.x), y: mid(o.y, g.y) + EYE * g.size, z: mid(o.z, g.z), yaw: g.yaw, pitch: g.pitch, size: g.size }, t);
}
showMenu(); onResize();
requestAnimationFrame(frame);

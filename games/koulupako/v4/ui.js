'use strict';
// Koulupako v1: the fingers, the menus, the saves, the sounds, the 2D layer over the 3D picture and
// the main loop.
const c = document.getElementById('c'), cx = c.getContext('2d'), $ = id => document.getElementById(id);
let W = 360, H = 640, DPR = 1, SAFE_T = 0, SAFE_B = 0, SAFE_L = 0, SAFE_R = 0, LAND = false;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const r = c.getBoundingClientRect();
  W = r.width || innerWidth; H = r.height || innerHeight;
  c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  const cs = getComputedStyle($('safe'));
  SAFE_T = parseFloat(cs.paddingTop) || 0; SAFE_B = parseFloat(cs.paddingBottom) || 0;
  SAFE_L = parseFloat(cs.paddingLeft) || 0; SAFE_R = parseFloat(cs.paddingRight) || 0;
  LAND = W > H;
  document.body.classList.toggle('land', LAND);
  G3D.resize();
}
let wasLand = null;
function onResize() { resize(); if (LAND !== wasLand) { wasLand = LAND; letGo(); } }
addEventListener('resize', onResize);
if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
if (window.ResizeObserver) new ResizeObserver(onResize).observe(c);

// ---- Saves (ai-pelit:koulupako:*) ----
const KEY = 'ai-pelit:koulupako:';
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
const num = v => typeof v === 'number' && isFinite(v) && v > 0 ? v : 0;
let bestT = num(load('paras-aika', 0)), reached = clamp(Math.round(num(load('pisimmalla', 0))), 0, PLACES.length - 1), taught = !!load('osattu', false);
let roomBed;
let game = unpackGame(load('pako', null)) || newGame(), mode = 'menu', saveT = 0;
// The place, the time and the pipes go to the save at every new place, every second, and when the
// page is left. A practised place is not saved over the game under way.
function keep() {
  saveT = 0;
  if (game.max > reached) { reached = game.max; save('pisimmalla', reached); }
  if (game.whole && !game.won) save('pako', packGame(game));
}
addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); letGo(); } });

// ---- The outfit: one choice for every 3D game ----
let outfit = null;
if (window.AiPelitAsut3d && window.AiPelitOutfits) outfit = AiPelitAsut3d.setup({ default: 'haalari', button: 'asu', change(o) { outfit = o; } });
else $('asu').hidden = true;

// ---- Sounds (aanet-5): only after the first tap, quiet ----
const S = window.AiPelitAanet;
if (S) S.load(['askel', 'hyppy', 'tomahdys', 'metalli', 'narina', 'naksu', 'virhe', 'onnistui', 'valinta', 'voitto', 'tappio', 'nousu', 'putoaminen', 'suhahdus']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };
let strideL = 0, guardL = 0;

// ---- The fingers: the left half runs, the right half looks; the buttons are on the right. While
// one finger runs, a second one looks wherever it lands, on Hyppy too ----
const STICK = 50, LOOK = 0.0062;
let stick = null, look = null, jumpPtr = null, usePtr = null, useTap = false;
const looking = () => !!look && !look.still;
function letGo() { stick = null; look = null; jumpPtr = null; usePtr = null; }
function jumpBtn() { const r = LAND ? 40 : 44; return { x: W - SAFE_R - r - 20, y: H - SAFE_B - r - (LAND ? 20 : 44), r }; }
// The button that opens things is there only when there is something to open.
function useBtn() { const b = jumpBtn(); return { x: b.x - (LAND ? 104 : 0), y: b.y - (LAND ? 0 : 112), r: 38 }; }
c.addEventListener('pointerdown', e => {
  if (mode !== 'play') return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch (_) {}
  const b = jumpBtn();
  if (jumpPtr === null && Math.hypot(e.clientX - b.x, e.clientY - b.y) < b.r + 12) jumpPtr = e.pointerId;
  else if (usePtr === null && game.near && Math.hypot(e.clientX - useBtn().x, e.clientY - useBtn().y) < 50) { usePtr = e.pointerId; useTap = true; return; }
  else if (!stick && e.clientX < W / 2) { stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; return; }
  // A thumb on a button looks only once it has slid: a plain jump must not stop the view.
  if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY, still: jumpPtr === e.pointerId };
});
c.addEventListener('pointermove', e => {
  if (stick && e.pointerId === stick.id) {
    stick.x = e.clientX; stick.y = e.clientY;
    const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy), M = STICK * 1.5;
    if (d > M) { stick.x0 = stick.x - dx / d * M; stick.y0 = stick.y - dy / d * M; }
  } else if (look && e.pointerId === look.id) {
    const dx = e.clientX - look.x, dy = e.clientY - look.y;
    if (look.still && Math.hypot(dx, dy) < 14) return;
    look.still = false;
    look.x = e.clientX; look.y = e.clientY;
    if (mode !== 'play') return;
    game.yaw = wrap(game.yaw - dx * LOOK); game.pitch = clamp(game.pitch - dy * LOOK * 0.8, -1.2, 0.8);
  }
});
function lift(e) {
  if (stick && e.pointerId === stick.id) stick = null;
  if (look && e.pointerId === look.id) look = null;
  if (e.pointerId === jumpPtr) jumpPtr = null;
  if (e.pointerId === usePtr) usePtr = null;
}
c.addEventListener('pointerup', lift);
c.addEventListener('pointercancel', lift);
function stickInput() {
  if (!stick) return [0, 0];
  const dx = (stick.x - stick.x0) / STICK, dy = (stick.y - stick.y0) / STICK, m = Math.hypot(dx, dy);
  return m < 0.15 ? [0, 0] : m > 1 ? [dx / m, dy / m] : [dx, dy];
}

// ---- The escape ----
let acc = 0, last = null, note = null, rested = 9, away = 0;
const clockOf = t => { t = Math.floor(t); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const tell = (big, small, t) => { note = { big, small: small || '', t: t || 2.6 }; };
function play(g) {
  roomBed = window.AiPelitTausta?.loop('room');
  guardL = 0;
  game = g; g.fx.length = 0; mode = 'play'; last = null; acc = 0; letGo(); hideAll(); keep();
  tell(PLACES[g.place], P.goal, 3.2);
}
// With the right thumb up the view comes round behind the way one runs. Someone who only steps
// back a little keeps the view where it is.
function turnView(g) {
  if (looking()) { rested = 0; return; }
  rested += STEP;
  const wait = stick ? 0.2 : 1.5;
  if (rested < wait || Math.hypot(g.vx, g.vz) < 2) { away = 0; return; }
  const off = wrap(Math.atan2(-g.vx, -g.vz) - g.yaw), k = Math.min(1, (rested - wait) * 3);
  away = Math.abs(off) > 2 ? away + STEP : 0;
  if (away > 0 && away < 0.5) return;
  const d = clamp(off * 3, -2.5, 2.5) * k * STEP;
  g.yaw = wrap(g.yaw + d); if (stick) drift = wrap(drift - d);
  g.pitch += (-0.15 - g.pitch) * Math.min(1, 2 * STEP) * k;
}
// The view turns by itself, the runner never does: a thumb held still keeps its way over the ground.
// `drift` is how far the thumb's "up" is from the view's; moving the thumb (past `thumb`, the angle
// it was held at) or lifting it brings the two together again.
let drift = 0, thumb = null;
function steer(sx, sy) {
  if (!sx && !sy) { drift = 0; thumb = null; return; }
  const a = Math.atan2(sx, -sy), d = thumb === null ? 0 : wrap(a - thumb), over = Math.abs(d) - 0.14;
  if (thumb === null) thumb = a;
  if (over > 0) { thumb = wrap(a - Math.sign(d) * 0.14); drift -= drift * Math.min(1, over * 2.5); }
}
const WHY = { caught: ['Vartija nappasi!', 'tappio'], burn: ['Putosit laavaan!', 'suhahdus'], pit: ['Putosit kuoppaan!', 'putoaminen'] };
const FX = { jump: ['hyppy', 0.22], climb: ['askel', 0.35, 0.8], land: ['askel', 0.4, 0.75], door: ['narina', 0.3], locked: ['virhe', 0.2], key: ['nousu', 0.3], gate: ['metalli', 0.35, 0.7], seen: ['virhe', 0.3, 1.4] };
function tick() {
  const g = game, was = g.place, wasDead = g.dead, [sx, sy] = stickInput(); steer(sx, sy);
  const up = g.yaw + drift, cy = Math.cos(up), sn = Math.sin(up), act = usePtr !== null || useTap; useTap = false;
  const oldZ = g.z;
  step(g, cy * sx + sn * sy, -sn * sx + cy * sy, jumpPtr !== null, act, STEP);
  // A new place, or the same one again: the view starts straight and the thumb starts afresh.
  if (g.place !== was || (wasDead && !g.dead)) { last = null; drift = 0; thumb = null; if (g.place !== was) keep(); else tell(PLACES[g.place], 'Uusi yritys!', 1.6); }
  else turnView(g);
  if (was === g.place && !wasDead && P.forks?.some(f => oldZ >= f.zw && g.z < f.zw)) {
    window.AiPelitTausta?.effect('pipe', { rate: .7 });
  }
  for (const f of g.fx.splice(0)) {
    if (typeof f === 'object') { if (f.big) tell(f.big, f.small); else tell('”' + f.clue + '”', game.fork ? 'Lukee seinässä' : P.goal, 3.4); continue; }
    if (f === 'gate') window.AiPelitTausta?.effect('grate');
    if (FX[f] && !(f === 'jump' && window.AiPelitTausta?.effect())) sfx(...FX[f]);
    if (f === 'next') { sfx('onnistui', 0.3); tell(g.place + 1 + '. ' + PLACES[g.place], P.goal, 3.2); }
    if (f === 'seen') tell('Vartija näki sinut!', 'Juokse ja piiloudu!', 1.8);
    if (f === 'lost') tell('Pääsit pakoon!', '', 1.6);
    if (f === 'gate') tell('Väärä putki!', '', 1.2);
    if (WHY[f]) { tell(WHY[f][0], 'Takaisin paikan alkuun: ' + PLACES[g.place], CAUGHT_T); sfx(WHY[f][1], 0.3); keep(); }
    if (f === 'won') win();
  }
  if (g.ground) { strideL += Math.hypot(g.vx, g.vz) * STEP; if (strideL > 2.1) { strideL = 0; sfx('askel', 0.16, 0.95 + Math.random() * 0.15); } }
  const w = g.guard;   // his steps, louder when he is near
  if (w && !g.dead && !(w.wait > 0)) {
    guardL += w.v * STEP;
    if (guardL > 1.7) {
      guardL = 0;
      const vol = clamp(1 - Math.hypot(w.x - g.x, w.z - g.z) / 14, 0, 1);
      if (w.mode === 'walk' || !window.AiPelitTausta?.effect('pursuit', {vol, rate: .8})) {
        sfx('tomahdys', .22 * vol, 1.3);
      }
    }
  } else guardL = 0;
}
function win() {
  const g = game, rec = g.whole && (!bestT || g.t < bestT);
  if (rec) { bestT = g.t; save('paras-aika', Math.round(g.t * 100) / 100); }
  keep(); if (g.whole) save('pako', null);
  roomBed?.stop(); roomBed = null;
  mode = 'end'; letGo(); hideAll(); $('end').hidden = false;
  $('endNote').textContent = g.whole ? 'Aika ' + clockOf(g.t) + (rec ? ' – uusi ennätys!' : ' · paras ' + clockOf(bestT)) : 'Harjoitus tehty. Aika lasketaan vain koko pelistä.';
  $('endCaught').textContent = g.caught ? 'Yritit uudelleen ' + g.caught + (g.caught === 1 ? ' kerran.' : ' kertaa.') : 'Yhtään kertaa et jäänyt kiinni. Mestaripakenija!';
  sfx('voitto', 0.3);
}

// ---- Menus ----
function hideAll() {
  $('menu').hidden = $('end').hidden = true;
  if (window.AiPelitOutfits && AiPelitOutfits.isOpen && AiPelitOutfits.isOpen()) AiPelitOutfits.close();
}
let asked = false;
const started = () => game.whole && !game.won && (game.t > 1 || game.place > 0);
function showMenu() {
  if (mode === 'play') keep();
  // After a win or some practice the menu goes back to the game under way.
  if (game.won || !game.whole) game = unpackGame(load('pako', null)) || newGame();
  roomBed?.stop(); roomBed = null;
  mode = 'menu'; asked = false; note = null; last = null; letGo(); hideAll(); $('menu').hidden = false;
  $('jatka').hidden = !started(); $('jatka').textContent = 'Jatka: ' + PLACES[game.place];
  $('alusta').textContent = started() ? 'Aloita alusta' : 'Aloita pako'; $('alusta').classList.toggle('big', !started());
  $('best').textContent = bestT ? 'Paras aika ' + clockOf(bestT) : '';
  $('pLabel').hidden = $('paikat').hidden = !reached;
  [...$('paikat').children].forEach((b, i) => { b.disabled = i > reached; b.textContent = i > reached ? '🔒' : PLACES[i]; });
}
PLACES.forEach((name, i) => { const b = document.createElement('button'); b.addEventListener('click', () => { sfx('valinta', 0.3); const g = newGame(); g.whole = false; play(enter(g, i)); }); $('paikat').appendChild(b); });
$('jatka').addEventListener('click', () => { sfx('valinta', 0.3); play(game); });
$('alusta').addEventListener('click', () => {
  sfx('valinta', 0.3);
  if (started() && !asked) { asked = true; $('alusta').textContent = 'Varmasti? Keskeneräinen pako häviää'; return; }
  play(newGame());
});
$('uudestaan').addEventListener('click', () => { sfx('valinta', 0.3); play(newGame()); });
$('valikkoon').addEventListener('click', () => { sfx('valinta', 0.3); showMenu(); });
$('tauko').addEventListener('click', () => { sfx('valinta', 0.3); showMenu(); });

// ---- The 2D layer ----
function text(t, x, y, size, col, align) {
  cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = align || 'center'; cx.textBaseline = 'middle';
  cx.lineWidth = Math.max(2.5, size / 7); cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(16,28,60,.65)'; cx.strokeText(t, x, y);
  cx.fillStyle = col || '#fff'; cx.fillText(t, x, y);
}
const pill = (x, y, w, h, fill, r) => { cx.beginPath(); cx.roundRect(x, y, w, h, r === undefined ? h / 2 : r); cx.fillStyle = fill; cx.fill(); };
const disc = (x, y, r, fill) => { cx.beginPath(); cx.arc(x, y, r, 0, TAU); if (fill) { cx.fillStyle = fill; cx.fill(); } else cx.stroke(); };
// Words made smaller until they fit the width.
function fit(t, x, y, size, col, wide) { cx.font = '800 ' + size + 'px system-ui,sans-serif'; const w = cx.measureText(t).width; text(t, x, y, w > wide ? size * wide / w : size, col); }
function drawHUD(g) {
  const mid = W / 2, top = SAFE_T + 8;
  const pipes = LAND && P.forks;
  const timer = pipes ? SAFE_L + 76 : mid;
  const timerTop = pipes ? top + 38 : top;
  pill(timer - 62, timerTop, 124, 46, 'rgba(12,24,44,.5)', 14);
  text(clockOf(g.t), timer, timerTop + 16, 20);
  for (let i = 0; i < PLACES.length; i++) disc(timer - 40 + i * 20, timerTop + 35, i === g.place ? 6 : 4, i < g.place ? '#7fe0a0' : i === g.place ? '#ffd23f' : 'rgba(255,255,255,.35)');
  if (g.key) text('🔑', mid + 82, top + 23, 26);
  const clueY = top + (pipes ? Math.max(64, H * .18) : 64);
  if (!note) fit(P.forks && g.fork >= 0 ? '”' + P.forks[g.fork].clue.t + '”' : P.goal, mid, clueY, 15, '#fff2c0', W - 40);
  if (g.dead) { cx.fillStyle = 'rgba(8,10,20,' + clamp((CAUGHT_T - g.dead.t) * 0.9 - 0.6, 0, 1) + ')'; cx.fillRect(0, 0, W, H); }
  if (note && pipes) {
    const width = W - 2 * Math.max(SAFE_L + 90, SAFE_R + 66);
    cx.globalAlpha = clamp(note.t * 2, 0, 1);
    fit(note.big, mid, clueY, 24, '#ffe14a', width);
    if (note.small) fit(note.small, mid, clueY + 25, 15, '#fff', width);
    cx.globalAlpha = 1;
  } else if (note) { cx.globalAlpha = clamp(note.t * 2, 0, 1); const ny = Math.max(top + 78, H * 0.25); fit(note.big, mid, ny, 34, '#ffe14a', W - 36); if (note.small) fit(note.small, mid, ny + 32, 17, '#fff', W - 36); cx.globalAlpha = 1; }
  // The guard behind in the last run: how close he is.
  if (g.guard && g.guard.mode === 'chase' && !g.dead && !note) { const d = g.guard.z - g.z; fit('Vartija ' + Math.max(0, Math.round(d)) + ' m', mid, top + 86, 16, d < 4 ? '#ff7a5c' : '#ffffff', W - 40); }
  const b = jumpBtn(), on = jumpPtr !== null;
  const button = (q, fill) => { disc(q.x, q.y + 4, q.r, 'rgba(12,24,44,.4)'); disc(q.x, q.y, q.r, fill); cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 3; disc(q.x, q.y, q.r); };
  button(b, on ? '#ffd23f' : 'rgba(47,111,181,.9)');
  cx.lineWidth = 6; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.strokeStyle = '#fff'; cx.beginPath(); cx.moveTo(b.x - 13, b.y - 6); cx.lineTo(b.x, b.y - 19); cx.lineTo(b.x + 13, b.y - 6); cx.stroke(); cx.lineCap = 'butt';
  text('Hyppy', b.x, b.y + 14, 14);
  if (g.near && !g.dead) { const u = useBtn(), words = g.near.label.split(' '); button(u, usePtr !== null ? '#ffd23f' : 'rgba(232,140,40,.95)'); words.forEach((w, i) => fit(w, u.x, u.y + (i - (words.length - 1) / 2) * 17, 15, '#fff', 66)); }
  if (stick) { const [ix, iy] = stickInput(); cx.strokeStyle = 'rgba(255,255,255,.45)'; cx.lineWidth = 3; disc(stick.x0, stick.y0, STICK); disc(stick.x0 + ix * STICK, stick.y0 + iy * STICK, 20, 'rgba(255,255,255,.55)'); }
  if (!taught) {
    if (!stick) { text('Juokse', W * 0.24, H * 0.72, 18); text('vedä täältä', W * 0.24, H * 0.72 + 21, 13); }
    text('Katso', W * 0.76, H * 0.5, 18); text('vedä täältä', W * 0.76, H * 0.5 + 21, 13);
    if (g.place > 0) { taught = true; save('osattu', true); }
  }
}

// ---- The main loop ----
let prevT = 0;
const lerp = (a, b, k) => a + (b - a) * k;
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000, dt = clamp(t - prevT, 0, 0.1); prevT = t;
  if (G3D.failed) $('vika').hidden = false;
  if (mode === 'play' && G3D.ready && !window.HOLD) {
    acc += dt; saveT += dt;
    while (acc >= STEP && mode === 'play') { acc -= STEP; last = { x: game.x, y: game.y, z: game.z, yaw: game.yaw }; tick(); }
    if (note && (note.t -= dt) <= 0) note = null;
    if (saveT > 1 && mode === 'play') keep();
  }
  $('tauko').hidden = mode !== 'play';
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  // The picture is drawn between the two latest steps, so it is smooth on any screen.
  const g = game, k = last && mode === 'play' && g.climbT < CLIMB_T - STEP * 1.5 ? clamp(acc / STEP, 0, 1) : 1, o = last || g;
  const v = { x: lerp(o.x, g.x, k), y: lerp(o.y, g.y, k), z: lerp(o.z, g.z, k), yaw: looking() ? g.yaw : o.yaw + wrap(g.yaw - o.yaw) * k, pitch: g.pitch };
  G3D.draw(g, v, t, mode === 'menu', outfit);
  if (mode === 'play') drawHUD(g);
}
onResize(); showMenu();
requestAnimationFrame(frame);

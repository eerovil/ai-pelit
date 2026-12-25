'use strict';
// Vain ylös v2: the fingers, the menus, the saves, the sounds, the 2D layer over the 3D picture and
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

// ---- Saves (ai-pelit:vain-ylos:*) ----
const KEY = 'ai-pelit:vain-ylos:';
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
const num = v => typeof v === 'number' && isFinite(v) && v > 0 ? v : 0;
let bestH = num(load('paras-korkeus', 0)), bestT = num(load('paras-aika', 0));
let taught = !!load('osattu', false);
let game = unpackGame(load('kiipeily', null)), mode = 'menu', saveT = 0;
// The climb goes to the save every second, at once when a fall begins, and when the page is left.
function keep() {
  if (!game || AiPelitRooms.watching || climbRoom.active()) return;
  save('kiipeily', packGame(game)); saveT = 0;
  if (game.best > bestH + 0.05) { bestH = game.best; save('paras-korkeus', Math.round(bestH * 100) / 100); }
}
addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); letGo(); } });

// ---- The outfit: one choice for every 3D game ----
let outfit = null;
if (window.AiPelitAsut3d && window.AiPelitOutfits) outfit = AiPelitAsut3d.setup({ default: 'haalari', button: 'asu', change(o) { outfit = o; } });
else $('asu').hidden = true;

// ---- Sounds (aanet-5): only after the first tap, quiet ----
const S = window.AiPelitAanet;
if (S) S.load(['askel', 'hyppy', 'tomahdys', 'boing', 'putoaminen', 'onnistui', 'valinta', 'voitto', 'tuuli']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };
let wind = null, strideL = 0;
function hush() { if (wind) { wind.stop(); wind = null; } }
function windOf(g) {
  const active = g && mode === 'play' && !g.won;
  const height = active ? clamp(g.y / TOP, 0, 1) : 0;
  const fall = active && !g.ground ? clamp((-g.vy - 12) / 28, 0, 1) : 0;
  const k = Math.max(0.32 * height, fall);
  if (k > 0 && !wind && S) wind = S.loop('tuuli', { vol: 0 });
  if (wind) { if (k > 0) wind.set({ vol: 0.24 * k, rate: 0.75 + 0.25 * height + 0.5 * fall }); else hush(); }
}

// ---- The fingers: the left half runs, the right half looks; Hyppy is on the right. While one
// finger runs, a second one looks wherever it lands, on Hyppy too ----
const STICK = 50, LOOK = 0.0062;
let stick = null, look = null, jumpPtr = null;
const looking = () => !!look && !look.still;
function letGo() { stick = null; look = null; jumpPtr = null; }
function jumpBtn() { const r = LAND ? 40 : 44; return { x: W - SAFE_R - r - 20, y: H - SAFE_B - r - (LAND ? 20 : 44), r }; }
c.addEventListener('pointerdown', e => {
  if (mode !== 'play') return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch (_) {}
  const b = jumpBtn();
  if (jumpPtr === null && Math.hypot(e.clientX - b.x, e.clientY - b.y) < b.r + 12) jumpPtr = e.pointerId;
  else if (!stick && e.clientX < W / 2) { stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; return; }
  // A thumb on Hyppy looks only once it has slid: a plain jump must not stop the view.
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
}
c.addEventListener('pointerup', lift);
c.addEventListener('pointercancel', lift);
function stickInput() {
  if (!stick) return [0, 0];
  const dx = (stick.x - stick.x0) / STICK, dy = (stick.y - stick.y0) / STICK, m = Math.hypot(dx, dy);
  return m < 0.15 ? [0, 0] : m > 1 ? [dx / m, dy / m] : [dx, dy];
}

// ---- The climb ----
const QUIPS = ['Hups!', 'No niin.', 'Painovoima toimii.', 'Maisemat vaihtui.', 'Ei se mitään!', 'Uusiksi vaan.', 'Alas on helppo tulla.', 'Pehmeä lasku.', 'Sattuuhan näitä.', 'Tuttu paikka!'];
let acc = 0, last = null, note = null, asked = false, falling = false, away = 0, rested = 9;
const metres = v => Math.round(v) + ' m';
const clockOf = t => { t = Math.floor(t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = String(t % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + s : m + ':' + s; };
// The stretch a height belongs to.
const stretchAt = y => { let i = 0; while (i < WORLD.rests.length - 1 && y > WORLD.rests[i + 1].y - 0.5) i++; return i; };
function play(fresh) {
  if (!climbRoom.active() && !AiPelitRooms.soloSession && !fresh) AiPelitRooms.beginSolo();
  if (fresh || !game) game = newGame();
  mode = 'play'; last = null; acc = 0; note = null; falling = false;
  letGo(); hideAll(); keep();
}
// With the right thumb up the view comes round behind the way one runs, in the air too, and for no
// other reason: never towards the next thing (the owner's word), and not while one stands.
// Someone who only steps back a little keeps the view where it is.
function turnView(g) {
  if (looking()) { rested = 0; return; }
  rested += STEP;
  const wait = stick ? 0.2 : 1.5;
  if (rested < wait || Math.hypot(g.vx, g.vz) < 2 || (!g.ground && g.from - g.y > 3)) { away = 0; return; }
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
function footSound(g, vol, rate) {
  const kind = WORLD.things[g.on]?.kind;
  const surface = !kind || /heina|paali|sieni|pilvi/.test(kind) ? 'ground' :
    /halot|laituri|penkki|vene|huussi|aita|lato|kanto|tukki|tukit|kanootti/.test(kind) ? 'wood' : 'hard';
  window.AiPelitTausta?.effect(surface, { vol: vol * 2.4, rate }) || sfx('askel', vol, rate);
}
function jumpSound() { window.AiPelitTausta?.effect('default') || sfx('hyppy', 0.22); }
function tick() {
  if (climbRoom.active() && game.won) {
    game.t += STEP;
    game.climbT = Math.max(0, game.climbT - STEP);
    game.vx = game.vz = 0;
    return;
  }
  const g = game, [sx, sy] = stickInput(); steer(sx, sy);
  const up = g.yaw + drift, cy = Math.cos(up), sn = Math.sin(up), was = stretchAt(g.best);
  step(g, cy * sx + sn * sy, -sn * sx + cy * sy, jumpPtr !== null, STEP);
  turnView(g);
  for (const f of g.fx) {
    if (f === 'jump') jumpSound();
    if (f === 'climb') footSound(g, 0.35, 0.8);
    if (f === 'land') footSound(g, 0.4, 0.75);
    if (f === 'bounce') sfx('boing', 0.3);
    if (f === 'fall') { sfx('tomahdys', 0.35); note = { big: '−' + metres(g.lost), small: QUIPS[Math.floor(Math.random() * QUIPS.length)], t: 2.6 }; keep(); }
  }
  g.fx.length = 0;
  if (g.ground) { strideL += Math.hypot(g.vx, g.vz) * STEP; if (strideL > 2.1) { strideL = 0; footSound(g, 0.16, 0.95 + Math.random() * 0.15); } }
  const now = stretchAt(g.best);
  if (now > was && !g.won) { note = { big: WORLD.rests[now].name, small: 'Lepopaikka ' + metres(WORLD.rests[now].y), t: 3 }; sfx('onnistui', 0.3); keep(); }
  // A long drop is saved as soon as it begins, so leaving does not undo it.
  const f = !g.ground && g.from - g.y > 3;
  if (f && !falling) { if (g.from - floorUnder(g) > 12) sfx('putoaminen', 0.2); keep(); }
  falling = f;
  if (g.won && !g.told && !climbRoom.active()) { g.told = true; win(); }
}
function win() {
  const t = game.won, rec = !bestT || t < bestT;
  if (rec) { bestT = t; save('paras-aika', Math.round(t * 100) / 100); }
  game.vx = game.vz = 0; keep(); mode = 'end'; letGo(); hush(); hideAll(); $('end').hidden = false;
  $('endNote').textContent = 'Aika ' + clockOf(t) + (rec ? ' – uusi ennätys!' : ' · paras ' + clockOf(bestT));
  $('endFalls').textContent = game.falls ? 'Putosit ' + game.falls + (game.falls === 1 ? ' kerran' : ' kertaa') + ', pisimmillään ' + metres(game.worst) + '.' : 'Et pudonnut kertaakaan. Uskomatonta!';
  sfx('voitto', 0.3);
}

// ---- Menus ----
function hideAll() {
  $('menu').hidden = $('end').hidden = true;
  if (window.AiPelitOutfits && AiPelitOutfits.isOpen && AiPelitOutfits.isOpen()) AiPelitOutfits.close();
}
const started = () => !!game && (game.t > 1 || game.best > 0);
function showMenu(persist = true) {
  if (persist && game) keep();
  mode = 'menu'; asked = false; letGo(); hush(); hideAll(); $('menu').hidden = false;
  $('jatka').hidden = !started();
  if (started()) $('jatka').textContent = 'Jatka (' + metres(game.y) + ')';
  $('alusta').textContent = started() ? 'Aloita alusta' : 'Aloita kiipeäminen';
  $('alusta').classList.toggle('big', !started());
  $('best').textContent = [bestH >= 0.5 ? 'Korkeimmillaan ' + metres(bestH) + ' / ' + metres(TOP) : '', bestT ? 'Paras aika ' + clockOf(bestT) : ''].filter(Boolean).join(' · ');
}
$('jatka').addEventListener('click', () => { sfx('valinta', 0.3); play(false); });
$('alusta').addEventListener('click', () => {
  sfx('valinta', 0.3);
  if (started() && !asked) { asked = true; $('alusta').textContent = 'Varmasti? Paikkasi (' + metres(game.y) + ') häviää'; return; }
  play(true); AiPelitRooms.beginSolo();
});
$('uudestaan').addEventListener('click', () => { sfx('valinta', 0.3); climbView.replay(); });
$('jaa').addEventListener('click', () => { sfx('valinta', 0.3); play(false); });
$('tauko').addEventListener('click', () => { sfx('valinta', 0.3); showMenu(); climbView.flush(); });

// ---- The 2D layer ----
function text(t, x, y, size, col, align) {
  cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = align || 'center'; cx.textBaseline = 'middle';
  cx.lineWidth = Math.max(2.5, size / 7); cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(16,28,60,.65)'; cx.strokeText(t, x, y);
  cx.fillStyle = col || '#fff'; cx.fillText(t, x, y);
}
const pill = (x, y, w, h, fill, r) => { cx.beginPath(); cx.roundRect(x, y, w, h, r === undefined ? h / 2 : r); cx.fillStyle = fill; cx.fill(); };
const disc = (x, y, r, fill) => { cx.beginPath(); cx.arc(x, y, r, 0, TAU); if (fill) { cx.fillStyle = fill; cx.fill(); } else cx.stroke(); };
function drawHUD(g, record = bestH) {
  const mid = W / 2, top = SAFE_T + 8;
  pill(mid - 58, top, 116, 46, 'rgba(16,28,60,.45)', 14);
  text(metres(g.y), mid, top + 17, 24); text(clockOf(g.won || g.t), mid, top + 36, 13, '#cfe6ff');
  // The whole climb on the left edge: the resting places, the best height and the player.
  const x = SAFE_L + 14, y0 = SAFE_T + (LAND ? 64 : 92), h = LAND ? H - SAFE_T - SAFE_B - 84 : Math.min(300, H * 0.4), at = v => y0 + h * (1 - clamp(v / TOP, 0, 1));
  pill(x - 4, y0, 8, h, 'rgba(16,28,60,.45)'); pill(x - 4, at(g.y), 8, y0 + h - at(g.y), '#ffd23f');
  for (const q of WORLD.rests) if (q.y) { pill(x - 8, at(q.y) - 1.5, 16, 3, '#ffffff'); }
  if (!climbRoom.active() && record > 1) { cx.fillStyle = '#ff7a5c'; cx.beginPath(); const b = at(Math.max(record, g.best)); cx.moveTo(x + 7, b); cx.lineTo(x + 16, b - 5); cx.lineTo(x + 16, b + 5); cx.fill(); }
  cx.strokeStyle = '#fff'; cx.lineWidth = 2; disc(x, at(g.y), 6, '#e8483f'); disc(x, at(g.y), 6);
  if (note && !climbRoom.celebrating()) { const a = clamp(note.t * 2, 0, 1); cx.globalAlpha = a; text(note.big, mid, H * 0.25, note.big.length > 10 ? 32 : 38, '#ffe14a'); text(note.small, mid, H * 0.25 + 32, 17); cx.globalAlpha = 1; }
  // The next thing is out of the picture: a mark on that edge says which way to turn.
  const next = WORLD.route[g.step + 1];
  if (next && G3D.ready) {
    const [ax, ay, az] = aimOf(next), q = G3D.project(ax, ay + 1, az);
    if (!q || q[0] < 0 || q[0] > W) {
      const s = wrap(Math.atan2(g.x - ax, g.z - az) - g.yaw) > 0 ? -1 : 1, ex = s < 0 ? SAFE_L + 34 : W - SAFE_R - 12, ey = H * 0.42;
      cx.beginPath(); cx.moveTo(ex + s * 4, ey); cx.lineTo(ex - s * 16, ey - 15); cx.lineTo(ex - s * 16, ey + 15); cx.closePath();
      cx.lineWidth = 4; cx.strokeStyle = 'rgba(16,28,60,.65)'; cx.stroke(); cx.fillStyle = '#ffd23f'; cx.fill();
    }
  }
  if (mode === 'watch') return;
  const b = jumpBtn(), on = jumpPtr !== null;
  disc(b.x, b.y + 4, b.r, 'rgba(16,28,60,.4)'); disc(b.x, b.y, b.r, on ? '#ffd23f' : 'rgba(232,72,63,.9)'); cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 3; disc(b.x, b.y, b.r);
  cx.lineWidth = 6; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.strokeStyle = '#fff'; cx.beginPath(); cx.moveTo(b.x - 13, b.y - 6); cx.lineTo(b.x, b.y - 19); cx.lineTo(b.x + 13, b.y - 6); cx.stroke(); cx.lineCap = 'butt';
  text('Hyppy', b.x, b.y + 14, 14);
  if (stick) { const [ix, iy] = stickInput(); cx.strokeStyle = 'rgba(255,255,255,.45)'; cx.lineWidth = 3; disc(stick.x0, stick.y0, STICK); disc(stick.x0 + ix * STICK, stick.y0 + iy * STICK, 20, 'rgba(255,255,255,.55)'); }
  if (!taught) {
    if (!stick) { text('Juokse', W * 0.24, H * 0.72, 18); text('vedä täältä', W * 0.24, H * 0.72 + 21, 13); }
    text('Katso', W * 0.76, H * 0.55, 18); text('vedä täältä', W * 0.76, H * 0.55 + 21, 13);
    if (!note && !climbRoom.celebrating()) { text('Kiipeä keltaisen nuolen luo', mid, H * 0.2, 16, '#ffe14a'); }
    if (g.best > 2.5) { taught = true; if (!climbRoom.active()) save('osattu', true); }
  }
}

// ---- The main loop ----
let prevT = 0;
const lerp = (a, b, k) => a + (b - a) * k;
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000, dt = clamp(t - prevT, 0, 0.1); prevT = t;
  if (G3D.failed) $('vika').hidden = false;
  if (climbView.frame()) return;
  if (mode === 'play' && G3D.ready && !window.HOLD) {
    const delta = climbRoom.advance(dt);
    acc += delta; if (!climbRoom.active()) saveT += delta;
    while (acc >= STEP && mode === 'play') { acc -= STEP; last = { x: game.x, y: game.y, z: game.z, t: game.t, yaw: game.yaw }; tick(); }
    if (note && (note.t -= delta) <= 0) note = null;
    if (saveT > 1) keep();
    climbRoom.send();
  }
  windOf(game);
  $('tauko').hidden = climbRoom.active() || mode !== 'play';
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  const g = game, menu = mode === 'menu' || !g;
  let v = null;
  // The picture is drawn between the two latest steps, so it is smooth on any screen.
  if (!menu) { const k = last ? clamp(acc / STEP, 0, 1) : 1, o = last || g; v = { x: lerp(o.x, g.x, k), y: lerp(o.y, g.y, k), z: lerp(o.z, g.z, k), t: lerp(o.t, g.t, k), yaw: looking() ? g.yaw : o.yaw + wrap(g.yaw - o.yaw) * k, pitch: g.pitch }; if (g.climbT > CLIMB_T - STEP * 1.5) { v.x = g.x; v.y = g.y; v.z = g.z; } }
  G3D.draw(g, v, t, menu, outfit);
  if (mode === 'play') { drawHUD(g); climbRoom.hud(g); }
}
onResize(); showMenu();

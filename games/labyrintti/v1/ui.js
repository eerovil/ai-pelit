'use strict';
// Labyrintti v1: the fingers, the menus, the saves, the sounds, the 2D layer (map, keys, notes)
// over the 3D picture and the main loop.
const c = document.getElementById('c'), cx = c.getContext('2d'), $ = id => document.getElementById(id);
let W = 360, H = 640, DPR = 1, SAFE_T = 0, SAFE_B = 0, SAFE_L = 0, SAFE_R = 0, LAND = false, wasLand = null;
function onResize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const r = c.getBoundingClientRect(), cs = getComputedStyle($('safe'));
  W = r.width || innerWidth; H = r.height || innerHeight;
  c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  SAFE_T = parseFloat(cs.paddingTop) || 0; SAFE_B = parseFloat(cs.paddingBottom) || 0;
  SAFE_L = parseFloat(cs.paddingLeft) || 0; SAFE_R = parseFloat(cs.paddingRight) || 0;
  LAND = W > H; document.body.classList.toggle('land', LAND);
  G3D.resize();
  if (LAND !== wasLand) { wasLand = LAND; letGo(); }
}
addEventListener('resize', onResize);
if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
if (window.ResizeObserver) new ResizeObserver(onResize).observe(c);

// ---- Saves (ai-pelit:labyrintti:*): the highest level open, the most apples of each level, the
// round under way and whether the controls are known ----
const KEY = 'ai-pelit:labyrintti:';
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
let top_ = Math.max(1, Math.floor(+load('taso', 1)) || 1), level = top_, taught = !!load('osattu', false);
const isMap = v => v && typeof v === 'object' && !Array.isArray(v);
let apples = load('omenat', {}); if (!isMap(apples)) apples = {};
let game = unpackGame(load('kierros', null)), mode = 'menu', saveT = 0;
if (game) level = Math.min(game.level, top_);
function keep() { if (game && !game.won) save('kierros', packGame(game)); saveT = 0; }
addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); letGo(); } });

// ---- Sounds (aanet-5): only after the first tap, quiet ----
const S = window.AiPelitAanet;
if (S) S.load(['ruoho', 'valinta', 'onnistui', 'voitto', 'narina', 'naksu', 'puu', 'rouske', 'torvi', 'osuma', 'kupla']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };

// ---- The fingers: the left half walks, the right half looks. A second finger looks wherever it
// lands. With no looking thumb, the walking thumb pulled to a side also turns the view, so the
// game plays with one thumb too ----
const STICK = 50, LOOK = 0.0062;
let stick = null, eye = null, big = false;
function letGo() { stick = null; eye = null; }
c.addEventListener('pointerdown', e => {
  if (mode !== 'play') return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch (_) {}
  if (big) { big = false; return; }
  const p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, far: 0 };
  if (!stick && e.clientX < W / 2) stick = p; else if (!eye) eye = p;
});
c.addEventListener('pointermove', e => {
  if (stick && e.pointerId === stick.id) {
    stick.x = e.clientX; stick.y = e.clientY;
    const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy), M = STICK * 1.5;
    if (d > M) { stick.x0 = stick.x - dx / d * M; stick.y0 = stick.y - dy / d * M; }
  } else if (eye && e.pointerId === eye.id) {
    const dx = e.clientX - eye.x, dy = e.clientY - eye.y;
    eye.far = Math.max(eye.far, Math.hypot(e.clientX - eye.x0, e.clientY - eye.y0)); eye.x = e.clientX; eye.y = e.clientY;
    if (mode !== 'play') return;
    game.yaw = wrap(game.yaw - dx * LOOK); game.pitch = clamp(game.pitch - dy * LOOK * 0.8, -1, 1);
  }
});
function lift(e) {
  if (stick && e.pointerId === stick.id) stick = null;
  if (eye && e.pointerId === eye.id) {
    const b = mapBox(); // a tap on the small map opens the big one
    if (e.type === 'pointerup' && eye.far < 10 && eye.x > b.x - 8 && eye.x < b.x + b.s + 8 && eye.y > b.y - 8 && eye.y < b.y + b.s + 8) big = true;
    eye = null;
  }
}
c.addEventListener('pointerup', lift);
c.addEventListener('pointercancel', lift);
function stickInput() {
  if (!stick) return [0, 0];
  const dx = (stick.x - stick.x0) / STICK, dy = (stick.y - stick.y0) / STICK, m = Math.hypot(dx, dy);
  return m < 0.15 ? [0, 0] : m > 1 ? [dx / m, dy / m] : [dx, dy];
}

// ---- The round ----
const NAMES = ['Punainen', 'Sininen', 'Keltainen'], COLOURS = ['#e8483f', '#3f86f0', '#ffcc2e', '#a35be0'];
const NEWS = { 1: 'Etsi avain, avaa portti ja mene lipulle.', 2: 'Kaksi porttia ja kaksi avainta.', 3: 'Uutta: äkäinen hanhi!', 4: 'Uutta: vipu avaa portin hetkeksi.', 6: 'Uutta: pensaat, jotka nousevat ja laskevat.', 10: 'Uutta: kaksi hanhea!' };
let acc = 0, last = null, note = null, stride = 0, tickT = 0;
const tell = (text, small, t) => { note = { big: text, small: small || '', t: t || 2.6 }; };
function play(fresh) {
  if (fresh || !game || game.won) { game = newGame(level, Math.floor(Math.random() * 4294967296)); if (NEWS[level]) tell('Taso ' + level, NEWS[level], 4); else tell('Taso ' + level, '', 2); } else note = null;
  mode = 'play'; last = null; acc = 0; big = false; letGo(); hideAll(); keep();
}
function tick() {
  const g = game, [sx, sy] = stickInput();
  if (stick && !eye) g.yaw = wrap(g.yaw - Math.sign(sx) * Math.max(0, Math.abs(sx) - 0.12) * 2.3 * STEP);
  if (!eye) g.pitch += -g.pitch * Math.min(1, (stick ? 1.5 : 0) * STEP);   // eyes back to the level while walking
  const side = eye ? sx : sx * 0.45, cy = Math.cos(g.yaw), sn = Math.sin(g.yaw);
  step(g, cy * side + sn * sy, -sn * side + cy * sy);
  for (const [f, a] of g.fx) {
    if (f === 'key') { tell(NAMES[g.m.keys[a].colour] + ' avain!', 'Etsi samanvärinen portti'); sfx('onnistui', 0.3); }
    if (f === 'apple') { tell('Omena ' + g.apples.filter(Boolean).length + ' / 3', '', 1.6); sfx('rouske', 0.3); }
    if (f === 'open') { tell('Portti aukeaa', '', 1.6); sfx('narina', 0.35); }
    if (f === 'locked') { tell('Lukossa', 'Tarvitset avaimen: ' + NAMES[a.colour].toLowerCase()); sfx('puu', 0.25); }
    if (f === 'lever') { tell('Portti auki ' + a.time + ' s!', 'Etsi violetti portti'); sfx('narina', 0.35, 1.2); }
    if (f === 'shut') { tell('Portti sulkeutui', 'Vedä vivusta uudestaan'); sfx('puu', 0.3, 0.8); }
    if (f === 'honk') { tell('TÖÖT!', 'Hanhi näki sinut, juokse!', 1.8); sfx('torvi', 0.22, 1.7); }
    if (f === 'lost') { tell('Karkasit hanhelta!', '', 1.8); sfx('onnistui', 0.2, 1.2); }
    if (f === 'nab') { if (a === undefined) tell('Hanhi tönäisi!', 'Onneksi sillä ei ollut muuta asiaa'); else tell('Hanhi nappasi avaimen!', 'Se vei sen takaisin paikalleen'); sfx('osuma', 0.3); sfx('torvi', 0.15, 2); }
    if (f !== 'honk' && f !== 'lost') keep();
  }
  g.fx.length = 0;
  stride += Math.hypot(g.vx, g.vz) * STEP; if (stride > 1.7) { stride = 0; sfx('ruoho', 0.14, 0.95 + Math.random() * 0.15); }
  // The open lever gate ticks, faster near the end.
  const left = shutsIn(g); tickT -= STEP;
  if (left > 0 && tickT <= 0) { sfx('naksu', 0.18, left < 4 ? 1.3 : 1); tickT = left < 4 ? 0.4 : 1; }
  if (g.won) win();
}
const shutsIn = g => Math.max(0, ...g.doors.map(d => d.done ? 0 : d.left));
function win() {
  const g = game, n = g.apples.filter(Boolean).length;
  if (g.level + 1 > top_) { top_ = g.level + 1; save('taso', top_); }
  if (n > (apples[g.level] || 0)) { apples[g.level] = n; save('omenat', apples); }
  save('kierros', null); level = Math.min(g.level + 1, top_);
  mode = 'end'; big = false; note = null; letGo(); hideAll(); $('end').hidden = false;
  $('endNote').textContent = 'Taso ' + g.level + ' läpäisty.';
  $('endApples').textContent = 'Omenat ' + n + ' / 3' + (n === 3 ? ' – kaikki!' : '');
  $('endGoose').textContent = !g.geese.length ? '' : g.nabs ? 'Hanhi sai sinut kiinni ' + (g.nabs === 1 ? 'kerran.' : g.nabs + ' kertaa.') : 'Hanhi ei saanut sinua kiinni!';
  $('seuraava').textContent = 'Taso ' + level;
  sfx('voitto', 0.3);
}

// ---- Menus ----
function hideAll() { $('menu').hidden = $('end').hidden = true; }
function showMenu() {
  keep(); mode = 'menu'; big = false; letGo(); hideAll(); $('menu').hidden = false;
  const on = game && !game.won;
  $('jatka').hidden = !on; if (on) $('jatka').textContent = 'Jatka (taso ' + game.level + ')';
  $('taso').textContent = 'Taso ' + level;
  $('pois').disabled = level <= 1; $('lisaa').disabled = level >= top_;
  $('aloita').textContent = on ? 'Aloita uusi labyrintti' : 'Aloita'; $('aloita').classList.toggle('big', !on);
  $('uutta').textContent = apples[level] ? 'Omenat ' + apples[level] + ' / 3' : NEWS[level] || '';
}
const tap = (id, f) => $(id).addEventListener('click', () => { sfx('valinta', 0.3); f(); });
tap('jatka', () => play(false)); tap('aloita', () => play(true)); tap('tauko', showMenu);
tap('pois', () => { level = Math.max(1, level - 1); showMenu(); }); tap('lisaa', () => { level = Math.min(top_, level + 1); showMenu(); });
tap('seuraava', () => play(true)); tap('uudestaan', () => { level = game.level; play(true); }); tap('valikko', showMenu);

// ---- The 2D layer ----
function text(t, x, y, size, col) {
  cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.lineWidth = Math.max(2.5, size / 7); cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(10,40,24,.7)'; cx.strokeText(t, x, y);
  cx.fillStyle = col || '#fff'; cx.fillText(t, x, y);
}
const box = (x, y, w, h, fill, r) => { cx.beginPath(); cx.roundRect(x, y, w, h, r); cx.fillStyle = fill; cx.fill(); };
const disc = (x, y, r, fill) => { cx.beginPath(); cx.arc(x, y, r, 0, TAU); if (fill) { cx.fillStyle = fill; cx.fill(); } else cx.stroke(); };
function drawKey(x, y, s, col, faint) {
  cx.globalAlpha = faint ? 0.35 : 1; cx.lineCap = 'round';
  for (const [w, k] of [[s * 0.42, 'rgba(10,30,20,.8)'], [s * 0.24, col]]) {
    cx.strokeStyle = k; cx.lineWidth = w; disc(x - s * 0.5, y, s * 0.36);
    cx.beginPath(); cx.moveTo(x - s * 0.1, y); cx.lineTo(x + s * 0.85, y); cx.moveTo(x + s * 0.8, y); cx.lineTo(x + s * 0.8, y + s * 0.34); cx.moveTo(x + s * 0.45, y); cx.lineTo(x + s * 0.45, y + s * 0.28); cx.stroke();
  }
  cx.lineCap = 'butt'; cx.globalAlpha = 1;
}
function mapBox() { const s = LAND ? 96 : 104; return { x: W - SAFE_R - s - 10, y: SAFE_T + 62, s }; }
// The map shows only what has been seen.
function drawMap(g, x, y, s) {
  const m = g.m, n = m.n, k = s / n, at = v => (v - HEDGE / 2) / PITCH * k, px = q => x + (q % n + 0.5) * k, py = q => y + (Math.floor(q / n) + 0.5) * k;
  box(x - 5, y - 5, s + 10, s + 10, 'rgba(14,40,28,.72)', 10);
  cx.fillStyle = '#e9d9ae'; for (let q = 0; q < n * n; q++) if (g.seen[q]) cx.fillRect(x + q % n * k, y + Math.floor(q / n) * k, k + 0.4, k + 0.4);
  cx.strokeStyle = '#2f7d3c'; cx.lineWidth = Math.max(1.5, k * 0.2); cx.lineCap = 'square'; cx.beginPath();
  for (let q = 0; q < n * n; q++) if (g.seen[q]) for (const [dx, dz] of DIRS) if (m.wall[tile(m, 2 * (q % n) + 1 + dx, 2 * Math.floor(q / n) + 1 + dz)]) { cx.moveTo(px(q) + (dx - dz) * k / 2, py(q) + (dz - dx) * k / 2); cx.lineTo(px(q) + (dx + dz) * k / 2, py(q) + (dz + dx) * k / 2); }
  cx.stroke(); cx.lineCap = 'butt';
  m.doors.forEach((d, i) => {
    if (d.kind === 'riser' || g.doors[i].open > 0.5 || !(g.seen[d.a] || g.seen[d.b])) return;
    const up = d.i % 2 === 0, l = k * 0.42; cx.strokeStyle = COLOURS[d.colour]; cx.lineWidth = Math.max(3, k * 0.32); cx.beginPath();
    const dx = x + at(d.x), dy = y + at(d.z); cx.moveTo(dx - (up ? 0 : l), dy - (up ? l : 0)); cx.lineTo(dx + (up ? 0 : l), dy + (up ? l : 0)); cx.stroke();
  });
  const dot = Math.max(2.4, k * 0.24);
  m.doors.forEach(d => { if (d.lever && g.seen[d.lever.c]) { cx.fillStyle = COLOURS[3]; cx.fillRect(px(d.lever.c) - dot, py(d.lever.c) - dot, dot * 2, dot * 2); } });
  m.keys.forEach((q, i) => { if (!g.keys[i] && g.seen[q.c]) disc(px(q.c), py(q.c), dot * 1.2, COLOURS[q.colour]); });
  m.apples.forEach((q, i) => { if (!g.apples[i] && g.seen[q]) disc(px(q), py(q), dot * 0.8, '#d9403a'); });
  if (g.seen[m.exit]) { const ex = px(m.exit), ey = py(m.exit); cx.fillStyle = '#fff'; cx.fillRect(ex - k * 0.2, ey - k * 0.4, Math.max(1, k * 0.1), k * 0.8); cx.fillStyle = '#e8483f'; cx.fillRect(ex - k * 0.1, ey - k * 0.4, k * 0.5, k * 0.38); }
  const r = Math.max(4.5, k * 0.36);
  cx.save(); cx.translate(x + at(g.x), y + at(g.z)); cx.rotate(-g.yaw); cx.beginPath(); cx.moveTo(0, -r * 1.25); cx.lineTo(r * 0.85, r * 0.8); cx.lineTo(0, r * 0.35); cx.lineTo(-r * 0.85, r * 0.8); cx.closePath();
  cx.lineWidth = 2; cx.strokeStyle = '#fff'; cx.stroke(); cx.fillStyle = '#1b5fd0'; cx.fill(); cx.restore();
}
function drawHUD(g) {
  const mid = W / 2, y = SAFE_T + 8, wide = 100;
  box(mid - wide / 2, y, wide, 46, 'rgba(14,40,28,.55)', 14);
  text('Taso ' + g.level, mid, y + 14, 16);
  for (let i = 0; i < 3; i++) { const ax = mid - 24 + i * 24; cx.globalAlpha = g.apples[i] ? 1 : 0.3; disc(ax, y + 34, 6.5, g.apples[i] ? '#ff5a4e' : '#fff'); cx.fillStyle = '#5fc04f'; cx.fillRect(ax - 1, y + 24, 3, 5); cx.globalAlpha = 1; }
  // The keys: faint until picked, gone once used.
  g.m.keys.forEach((q, i) => { if (g.keys[i] < 2) drawKey(SAFE_L + 28, SAFE_T + 78 + i * 30, 17, COLOURS[q.colour], !g.keys[i]); });
  const b = mapBox(); if (!big) drawMap(g, b.x, b.y, b.s);
  const left = shutsIn(g); if (left > 0) text('Portti sulkeutuu: ' + Math.ceil(left), mid, y + 66, 17, left < 4 ? '#ff9d7a' : '#e3c4ff');
  if (g.geese.some(o => o.mode === 'chase' || o.mode === 'alert')) { cx.strokeStyle = 'rgba(255,170,50,.8)'; cx.lineWidth = 8; cx.strokeRect(4, 4, W - 8, H - 8); }
  if (note) { cx.globalAlpha = clamp(note.t * 2, 0, 1); const ny = H * (LAND ? 0.36 : 0.32); text(note.big, mid, ny, note.big.length > 14 ? 24 : 32, '#ffe14a'); text(note.small, mid, ny + 28, 16); cx.globalAlpha = 1; }
  if (stick) { const [ix, iy] = stickInput(); cx.strokeStyle = 'rgba(255,255,255,.45)'; cx.lineWidth = 3; disc(stick.x0, stick.y0, STICK); disc(stick.x0 + ix * STICK, stick.y0 + iy * STICK, 20, 'rgba(255,255,255,.55)'); }
  if (!taught) {
    if (!stick) { text('Kävele', W * 0.24, H * 0.76, 18); text('vedä täältä', W * 0.24, H * 0.76 + 21, 13); }
    if (!eye) { text('Katso', W * 0.76, H * 0.76, 18); text('vedä täältä', W * 0.76, H * 0.76 + 21, 13); }
    if (g.t > 1 && g.m.start !== cellOf(g.m, g.x, g.z)) { taught = true; save('osattu', true); }
  }
  if (big) { const s = Math.min(W - SAFE_L - SAFE_R - 40, H - SAFE_T - SAFE_B - 110); drawMap(g, mid - s / 2, (H - s) / 2 + 12, s); text('Napauta, niin kartta sulkeutuu', mid, (H + s) / 2 + 34, 14); }
}

// ---- The main loop ----
let prevT = 0, demo = null;   // demo: the maze behind the first menu
const lerp = (a, b, k) => a + (b - a) * k;
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000, dt = clamp(t - prevT, 0, 0.1); prevT = t;
  if (G3D.failed) $('vika').hidden = false;
  if (mode === 'play' && G3D.ready && !window.HOLD) {
    acc += dt; saveT += dt;
    while (acc >= STEP && mode === 'play') { acc -= STEP; last = { x: game.x, z: game.z, yaw: game.yaw }; tick(); }
    if (note && (note.t -= dt) <= 0) note = null;
    if (saveT > 1) keep();
  }
  $('tauko').hidden = mode !== 'play';
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  // The picture is drawn between the two latest steps, so it is smooth on any screen.
  const g = game || demo || (demo = newGame(4, 7)), k = last ? clamp(acc / STEP, 0, 1) : 1, o = last || g;
  G3D.draw(g, { x: lerp(o.x, g.x, k), z: lerp(o.z, g.z, k), yaw: eye ? g.yaw : o.yaw + wrap(g.yaw - o.yaw) * k, pitch: g.pitch }, t, mode !== 'play');
  if (mode === 'play') drawHUD(g);
}
onResize(); showMenu();
requestAnimationFrame(frame);
